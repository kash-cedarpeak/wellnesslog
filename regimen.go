package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/url"
	"reflect"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// Keep the schedule separate from both the rolling undo log and the profile
// sent at login. Never copy journal notes, template text or intake into it.
type planItem struct {
	Name   string `json:"name"`
	Amount string `json:"amount"`
}
type planWindow struct {
	Title string     `json:"title"`
	Time  string     `json:"time"`
	Items []planItem `json:"items"`
}
type dailyPlan struct {
	Start  string       `json:"start"`
	End    string       `json:"end"`
	Repeat string       `json:"repeat"`
	Groups []planWindow `json:"groups"`
}
type planRevision struct {
	Saved *time.Time `json:"saved"`
	Plan  dailyPlan  `json:"plan"`
}

func planValue(raw []byte) dailyPlan {
	var p dailyPlan
	if json.Unmarshal(raw, &p) != nil {
		return dailyPlan{}
	}
	groups := []planWindow{}
	for _, g := range p.Groups {
		if len(g.Items) > 0 {
			groups = append(groups, g)
		}
	}
	if len(groups) == 0 {
		return dailyPlan{}
	}
	p.Groups = groups
	if p.Repeat != "Daily" {
		p.End = ""
	}
	return p
}

func appendPlan(history []planRevision, saved *time.Time, plan dailyPlan) []planRevision {
	if len(history) == 0 {
		if len(plan.Groups) == 0 {
			return history
		}
	} else if reflect.DeepEqual(history[len(history)-1].Plan, plan) {
		return history
	}
	return append(history, planRevision{saved, plan})
}

// The before-image of version N describes N-1. Its timestamp is the
// preceding save, not the timestamp of the edit which replaced it. The
// oldest available snapshot can have an unknown save date.
func regimenHistory(ctx context.Context, tx pgx.Tx, owner string) ([]planRevision, bool, error) {
	var history []planRevision
	err := tx.QueryRow(ctx, `SELECT body->'plans' FROM entries WHERE owner=$1 AND kind='regimen' AND id='daily'`, owner).Scan(&history)
	if !errors.Is(err, pgx.ErrNoRows) {
		return history, true, err
	}
	rows, err := tx.Query(ctx, `SELECT saved, daily FROM (
 SELECT version-1 AS rev, lag(saved) OVER (ORDER BY version) AS saved, undo->'body'->'daily' AS daily
 FROM changes WHERE owner=$1 AND kind='profile' AND id='me'
 UNION ALL SELECT version,updated,body->'daily' FROM entries WHERE owner=$1 AND kind='profile' AND id='me'
 ) revisions ORDER BY rev`, owner)
	if err != nil {
		return nil, false, err
	}
	defer rows.Close()
	for rows.Next() {
		var saved *time.Time
		var raw []byte
		if err = rows.Scan(&saved, &raw); err != nil {
			return nil, false, err
		}
		history = appendPlan(history, saved, planValue(raw))
	}
	return history, false, rows.Err()
}

func restorePlans(raw any) ([]planRevision, error) {
	data, err := json.Marshal(raw)
	if err != nil || len(data) > 12<<20 {
		return nil, invalid
	}
	var history []planRevision
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.DisallowUnknownFields()
	if dec.Decode(&history) != nil || len(history) == 0 {
		return nil, invalid
	}
	for i, r := range history {
		p := r.Plan
		if i > 0 && r.Saved == nil {
			return nil, invalid
		}
		if len(p.Groups) == 0 {
			if i == 0 || p.Start != "" || p.End != "" || p.Repeat != "" {
				return nil, invalid
			}
			continue
		}
		if !date(p.Start) || (p.End != "" && (!date(p.End) || p.End < p.Start)) || (p.Repeat != "Daily" && p.Repeat != "Once" && p.Repeat != "Paused") {
			return nil, invalid
		}
		for _, g := range p.Groups {
			if len(g.Items) == 0 {
				return nil, invalid
			}
			for _, item := range g.Items {
				if strings.TrimSpace(item.Name) == "" {
					return nil, invalid
				}
			}
		}
	}
	return history, nil
}

// Called with the profile locked, before writing the next version. History
// and schedule succeed or roll back together under the owner's journal quota.
func saveRegimen(ctx context.Context, tx pgx.Tx, owner string, body obj) error {
	history, stored, err := regimenHistory(ctx, tx, owner)
	if err != nil {
		return err
	}
	previous := len(history)
	if raw, ok := body["regimenHistory"]; ok {
		if previous > 0 {
			return conflict
		}
		history, err = restorePlans(raw)
		if err != nil {
			return err
		}
		delete(body, "regimenHistory")
	}
	raw, err := json.Marshal(body["daily"])
	if err != nil {
		return invalid
	}
	var now time.Time
	if err = tx.QueryRow(ctx, "SELECT now()").Scan(&now); err != nil {
		return err
	}
	history = appendPlan(history, &now, planValue(raw))
	if len(history) == 0 || stored && len(history) == previous {
		return nil
	}
	_, err = tx.Exec(ctx, `INSERT INTO entries(owner,kind,id,day,version,body,summary)
 VALUES($1,'regimen','daily','',1,$2,'{}')
 ON CONFLICT(owner,kind,id) DO UPDATE SET body=excluded.body,version=entries.version+1,updated=now()`, owner, obj{"plans": history})
	return err
}

// Read only saved records, never virtual occurrences of the current plan.
// The history and export use the same snapshot, including before first edit.
func (a *app) supplementRows(ctx context.Context, owner string, q url.Values) (json.RawMessage, error) {
	tx, err := a.db.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	history, _, err := regimenHistory(ctx, tx, owner)
	if err != nil {
		return nil, err
	}
	var rows json.RawMessage
	export := q.Get("kind") == "export"
	if err = tx.QueryRow(ctx, `SELECT coalesce(jsonb_agg(x),'[]') FROM
  (SELECT kind,id,version,updated,body FROM entries WHERE owner=$1 AND body IS NOT NULL AND kind<>'regimen'
   AND ($2 OR (kind='wellness' AND body->>'type'='Supplement'))
   ORDER BY day DESC,CASE WHEN kind='wellness' THEN body->>'time' END DESC,id DESC)x`, owner, export).Scan(&rows); err != nil {
		return nil, err
	}
	if len(history) > 0 {
		row, err := json.Marshal(obj{"kind": "regimen", "id": "daily", "body": obj{"plans": history}})
		if err != nil {
			return nil, err
		}
		// Preserve exported bodies without decoding or re-encoding unrelated journal data.
		rows = rows[:len(rows)-1]
		if len(rows) > 1 {
			rows = append(rows, ',')
		}
		rows = append(rows, row...)
		rows = append(rows, ']')
	}
	return rows, nil
}
