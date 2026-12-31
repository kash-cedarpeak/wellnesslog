package main

import (
	"context"
	"encoding/json"
	"errors"
	"github.com/jackc/pgx/v5"
	"net/url"
	"strconv"
	"strings"
	"time"
)

type obj = map[string]any
type edit struct {
	Path  []string `json:"p"`
	Value any      `json:"v"`
}
type mutation struct {
	Kind    string `json:"kind"`
	ID      string `json:"id"`
	Version int64  `json:"version"`
	Body    obj    `json:"body,omitempty"`
	Patch   []edit `json:"patch,omitempty"`
	Delete  bool   `json:"delete,omitempty"`
	Undo    bool   `json:"undo,omitempty"`
}

var invalid = errors.New("invalid")
var conflict = errors.New("conflict")

func str(x any) string   { v, _ := x.(string); return v }
func num(x any) float64  { v, _ := x.(float64); return v }
func date(s string) bool { _, e := time.Parse("2006-01-02", s); return e == nil }

// Planned times are local wall times. Grouped templates and historical sequences retain their original shape.
func validPlan(b obj) bool {
	if raw, present := b["time"]; present && raw != "" {
		s := str(raw)
		if _, err := time.Parse("15:04", s); err != nil || len(s) != 5 {
			return false
		}
	}
	raw, present := b["recovery"]
	if !present {
		return true
	}
	rows, ok := raw.([]any)
	if !ok || b["kind"] != "Recovery" || len(rows) == 0 || len(rows) > 24 {
		return false
	}
	total := 0
	for _, row := range rows {
		session, _ := row.(obj)
		switch str(session["option"]) {
		case "Normatec Legs", "Normatec Hips", "Venom Back", "Cervical Neck Stretcher", "Sauna", "Steam Room", "Thai Massage":
		default:
			return false
		}
		n := num(session["minutes"])
		if n < 1 || n > 1440 || n != float64(int(n)) {
			return false
		}
		total += int(n)
	}
	return total <= 1440 && num(b["minutes"]) == float64(total)
}

// Sleep describes a completed observation. It never contributes training minutes.
func validSleep(b obj) bool {
	// Older manual entries omit source. Only the importer can write Oura sleep.
	if source, exists := b["source"]; exists && source != "manual" {
		return false
	}
	minutes := num(b["minutes"])
	states, ok := b["states"].([]any)
	if !ok || len(states) < 1 || len(states) > 3 || b["status"] != "done" ||
		minutes < 1 || minutes > 1440 || minutes != float64(int(minutes)) {
		return false
	}
	var seen [3]bool
	for _, state := range states {
		var group int
		switch str(state) {
		case "Restful", "Average", "Restless":
			group = 0
		case "Light", "Moderate", "Deep":
			group = 1
		case "Uninterrupted", "Interrupted":
			group = 2
		default:
			return false
		}
		if seen[group] {
			return false
		}
		seen[group] = true
	}
	return true
}

func validCategoryRest(raw any) bool {
	groups, ok := raw.(obj)
	if !ok {
		return false
	}
	for name, value := range groups {
		dates, ok := value.([]any)
		if !ok || (name != "Strength" && name != "Cardio") {
			return false
		}
		seen := make(map[string]bool, len(dates))
		for _, value := range dates {
			day := str(value)
			if !date(day) || seen[day] {
				return false
			}
			seen[day] = true
		}
	}
	return true
}

func summary(kind, id string, b obj) (string, obj, error) {
	day := str(b["date"])
	bad := func() (string, obj, error) { return "", nil, invalid }
	if kind == "profile" {
		if raw, present := b["plannedSupplements"]; present {
			names, ok := raw.([]any)
			if !ok || len(names) > 500 {
				return bad()
			}
			seen := make(map[string]bool, len(names))
			for _, value := range names {
				name := str(value)
				if name == "" || !healthText(name, 120) || seen[name] {
					return bad()
				}
				seen[name] = true
			}
		}
		if raw, present := b["nutrition"]; present && !validNutrition(raw) {
			return bad()
		}
		if raw, present := b["photoMatches"]; present && !validPhotoMatches(raw) {
			return bad()
		}
		if raw, present := b["recipes"]; present && !validRecipes(raw) {
			return bad()
		}
		if raw, present := b["savedFoods"]; present && !validSavedFoods(raw) {
			return bad()
		}
		if raw, present := b["health"]; present && !validHealth(raw) {
			return bad()
		}
		if raw, present := b["habitGoals"]; present && !validHabitGoals(raw) {
			return bad()
		}
		if raw, present := b["restByCategory"]; present && !validCategoryRest(raw) {
			return bad()
		}
		if id != "me" || str(b["name"]) == "" || num(b["goal"]) < 1 || num(b["goal"]) > 28 || (b["unit"] != "lb" && b["unit"] != "kg") {
			return bad()
		}
		for _, k := range []string{"rest", "custom"} {
			if _, ok := b[k].([]any); !ok {
				return bad()
			}
		}
		return "", obj{}, nil
	}
	if b["id"] != id || kind != "template" && !date(day) {
		return bad()
	}
	if kind == "food" {
		if id != day || !validFoodLog(b) {
			return bad()
		}
		return day, obj{}, nil
	}
	if kind == "checkin" {
		if id != day || !validCheckIn(b) {
			return bad()
		}
		return day, obj{}, nil
	}
	if kind == "wellness" {
		switch b["type"] {
		case "Sleep":
			if !validSleep(b) {
				return bad()
			}
		case "Supplement":
			items, _ := b["items"].([]any)
			for _, v := range items {
				item, _ := v.(obj)
				if raw, ok := item["skipped"]; ok {
					skipped, valid := raw.(bool)
					if !valid || skipped && (item["done"] == true || b["status"] == "done") {
						return bad()
					}
				}
			}
		case "Meditation", "Journal":
		default:
			return bad()
		}
		if strings.TrimSpace(str(b["text"])) == "" || len(str(b["text"])) > 16000 {
			return bad()
		}
		return day, obj{}, nil
	}
	if kind == "activity" && b["status"] != "done" && b["status"] != "planned" && b["status"] != "active" {
		return bad()
	}
	if len(str(b["notes"])) > 16000 || !validPlan(b) {
		return bad()
	}
	if str(b["title"]) == "" || len(str(b["title"])) > 480 || num(b["minutes"]) < 1 || num(b["minutes"]) > 1440 || str(b["kind"]) == "" {
		return bad()
	}
	exercises, ok := b["exercises"].([]any)
	if !ok || len(exercises) > 100 {
		return bad()
	}
	lifts := map[string]float64{}
	for _, v := range exercises {
		x, _ := v.(obj)
		sets, _ := x["sets"].([]any)
		name := str(x["name"])
		if len(str(x["note"])) > 4000 || name == "" || len(sets) == 0 || len(sets) > 60 {
			return bad()
		}
		for _, s := range sets {
			t, _ := s.(obj)
			weight := num(t["weight"])
			if _, ok := t["weight"].(float64); !ok && t["weight"] != "" {
				return bad()
			}
			if _, ok := t["done"].(bool); !ok || num(t["qty"]) < 1 || num(t["qty"]) > 9999 || weight < 0 || weight > 250000 {
				return bad()
			}
			if t["done"] == true && weight > lifts[name] {
				lifts[name] = weight
			}
		}
	}
	return day, obj{"minutes": b["minutes"], "done": b["status"] == "done", "lifts": lifts}, nil
}

// A field edit addresses an existing object within one versioned activity.
// Structural edits (adding or moving sets) replace that activity only.
func modify(body obj, ops []edit) ([]edit, error) {
	inverse := make([]edit, len(ops))
	for i, op := range ops {
		if len(op.Path) < 1 || len(op.Path) > 5 {
			return nil, invalid
		}
		var cursor any = body
		for _, k := range op.Path[:len(op.Path)-1] {
			switch n := cursor.(type) {
			case obj:
				cursor = n[k]
			case []any:
				j, e := strconv.Atoi(k)
				if e != nil || j < 0 || j >= len(n) {
					return nil, invalid
				}
				cursor = n[j]
			default:
				return nil, invalid
			}
		}
		dest, ok := cursor.(obj)
		key := op.Path[len(op.Path)-1]
		if !ok || dest == nil {
			return nil, invalid
		}
		switch key {
		case "notes", "note", "status":
			if _, ok := op.Value.(string); !ok {
				return nil, invalid
			}
		case "qty", "weight", "done", "logSave", "repDone", "loads", "elapsed", "started", "durationOverride":
		default:
			return nil, invalid
		}
		inverse[len(ops)-1-i] = edit{op.Path, dest[key]}
		if op.Value == nil {
			delete(dest, key)
		} else {
			dest[key] = op.Value
		}
	}
	return inverse, nil
}
func (a *app) save(ctx context.Context, owner string, list []mutation) ([]obj, error) {
	tx, e := a.db.Begin(ctx)
	if e != nil {
		return nil, e
	}
	defer tx.Rollback(ctx)
	results := []obj{}
	for _, m := range list {
		if m.ID == "" || len(m.ID) > 480 || m.Version < 0 || len(m.Patch) > 30000 {
			return nil, invalid
		}
		switch m.Kind {
		case "profile", "template", "activity", "wellness", "checkin", "food":
		default:
			return nil, invalid
		}
		var old obj
		var version int64
		args := []any{owner, m.Kind, m.ID}
		e = tx.QueryRow(ctx, "SELECT body,version FROM entries WHERE owner=$1 AND kind=$2 AND id=$3 FOR UPDATE", args...).Scan(&old, &version)
		if e != nil && !errors.Is(e, pgx.ErrNoRows) {
			return nil, e
		}
		if m.Version != version {
			return nil, conflict
		}
		if m.Undo {
			if m.Kind == "profile" {
				return nil, invalid
			}
			var undo mutation
			e = tx.QueryRow(ctx, "SELECT undo FROM changes JOIN journal_usage USING(owner) WHERE owner=$1 AND kind=$2 AND id=$3 AND version=$4 AND (unit_change is null OR kind IN ('wellness','checkin') OR saved>unit_change)", owner, m.Kind, m.ID, version).Scan(&undo)
			if e != nil {
				return nil, invalid
			}
			m.Body, m.Delete, m.Patch = undo.Body, undo.Delete, undo.Patch
		}
		undo := mutation{Body: old, Delete: old == nil}
		var day string
		sum := obj{}
		body := m.Body
		if m.Delete {
			if old == nil || m.Kind == "profile" {
				return nil, invalid
			}
			body = nil
		} else {
			if len(m.Patch) > 0 {
				if old == nil || m.Kind != "activity" {
					return nil, invalid
				}
				reverse, err := modify(old, m.Patch)
				if err != nil {
					return nil, err
				}
				undo = mutation{Patch: reverse}
				body = old
			}
			if m.Kind == "profile" {
				if e = saveRegimen(ctx, tx, owner, body); e != nil {
					return nil, e
				}
			}
			day, sum, e = summary(m.Kind, m.ID, body)
			if e != nil {
				return nil, e
			}
			raw, err := json.Marshal(body)
			if err != nil || len(raw) > 2<<20 {
				return nil, invalid
			}
		}
		var stored, checkpoint any
		if body != nil {
			stored = body
			if version%20 == 19 {
				checkpoint = body
			}
		}
		// Profile undo is disabled. Keep sensitive history out of journal change records.
		if m.Kind == "profile" {
			delete(undo.Body, "health")
			delete(undo.Body, "nutrition")
			if checkpoint != nil {
				checkpoint = profileCheckpoint(body)
			}
		}
		var stamp time.Time
		e = tx.QueryRow(ctx, `INSERT INTO entries(owner,kind,id,day,version,body,summary) VALUES($1,$2,$3,$4,$5+1::bigint,$6,$7)
 ON CONFLICT(owner,kind,id) DO UPDATE SET day=excluded.day,version=excluded.version,updated=now(),body=excluded.body,summary=excluded.summary
 WHERE entries.version=$5 RETURNING updated`, owner, m.Kind, m.ID, day, version, stored, sum).Scan(&stamp)
		if errors.Is(e, pgx.ErrNoRows) {
			return nil, conflict
		}
		if e != nil {
			return nil, e
		}
		_, e = tx.Exec(ctx, `WITH added AS (INSERT INTO changes(owner,kind,id,version,undo,checkpoint) VALUES($1,$2,$3,$4,$5,$6))
 DELETE FROM changes WHERE owner=$1 AND kind=$2 AND id=$3 AND version <= $4::bigint-30`, owner, m.Kind, m.ID, version+1, undo, checkpoint)
		if e != nil {
			return nil, e
		}
		results = append(results, obj{"version": version + 1, "updated": stamp})
	}
	return results, tx.Commit(ctx)
}
func (a *app) list(ctx context.Context, owner string, q url.Values) (json.RawMessage, error) {
	var data json.RawMessage
	if kind := q.Get("kind"); kind == "week" || kind == "habits" {
		return a.insightRows(ctx, owner, kind, q.Get("from"), q.Get("to"))
	}
	if q.Get("kind") == "changes" {
		e := a.db.QueryRow(ctx, `SELECT coalesce(jsonb_agg(x),'[]') FROM (SELECT c.kind,c.id,c.version,c.saved,coalesce(e.body->>'title',e.body->>'type',CASE WHEN e.kind='food' THEN 'Food · '||e.id WHEN e.kind='checkin' THEN 'Check-in · '||e.id ELSE e.kind END) AS title,e.body is null as deleted FROM changes c JOIN entries e USING(owner,kind,id,version) JOIN journal_usage u ON c.owner=u.owner WHERE c.owner=$1 AND c.kind<>'profile' AND (u.unit_change is null OR c.kind IN ('wellness','checkin') OR c.saved>u.unit_change) ORDER BY saved DESC LIMIT 30)x`, owner).Scan(&data)
		return data, e
	}
	kind := q.Get("kind")
	offset, _ := strconv.Atoi(q.Get("offset"))
	limit := 25
	switch kind {
	case "activity", "wellness", "food":
	case "base":
		limit = 15000
	case "export":
		if offset == 0 && q.Get("from") == "" && q.Get("to") == "" && q.Get("q") == "" {
			return a.supplementRows(ctx, owner, q)
		}
		limit = 2147483647
	case "supplements":
		if offset != 0 || q.Get("from") != "" || q.Get("to") != "" || q.Get("q") != "" {
			return nil, invalid
		}
		return a.supplementRows(ctx, owner, q)
	default:
		return nil, invalid
	}
	from, to := q.Get("from"), q.Get("to")
	if from != "" || to != "" {
		if !date(from) || !date(to) {
			return nil, invalid
		}
		limit = 15000
	}
	if offset < 0 {
		return nil, invalid
	}
	e := a.db.QueryRow(ctx, `SELECT coalesce(jsonb_agg(x),'[]') FROM
 (SELECT kind,id,version,updated,body FROM entries WHERE owner=$1 AND body IS NOT NULL
 AND (kind=$2 OR ($2='base' AND kind in ('template','profile')) OR ($2='export' AND kind<>'regimen'))
 AND ($3='' OR day BETWEEN $3 AND $4) AND ($5='' OR body->>'title' ILIKE '%'||$5||'%' OR body->>'text' ILIKE '%'||$5||'%' OR body->>'notes' ILIKE '%'||$5||'%' OR EXISTS(SELECT 1 FROM jsonb_array_elements(body->'exercises') x WHERE x->>'name' ILIKE '%'||$5||'%'))
 ORDER BY day DESC,CASE WHEN kind='wellness' THEN body->>'time' END DESC,id DESC LIMIT $6 OFFSET $7)x`, owner, kind, from, to, q.Get("q"), limit, offset).Scan(&data)
	return data, e
}
func (a *app) stats(ctx context.Context, owner, week string) (json.RawMessage, error) {
	if !date(week) {
		return nil, invalid
	}
	var data json.RawMessage
	// Read the activity kind from existing bodies only within the chart window.
	// Lifetime totals, streaks and records still use all completed summaries.
	e := a.db.QueryRow(ctx, `WITH done AS (
   SELECT day,summary,
     CASE WHEN day::date >= date_trunc('week',$2::text::date)::date-77
          THEN coalesce(body->>'kind','') END AS activity_kind
   FROM entries WHERE owner=$1 AND kind='activity' AND body IS NOT NULL
     AND summary->>'done'='true' AND day <= $2::text
 ),
 active_days AS (SELECT DISTINCT day::date AS d FROM done WHERE day::date <= $2::text::date),
 islands AS (SELECT d,d+(row_number() over(order by d desc))::int AS grp FROM active_days),
 streak AS (SELECT count(*) AS n FROM islands WHERE grp=(SELECT max(d)+1 FROM active_days) HAVING max(d)>=$2::text::date-1),
 by_kind AS (
   SELECT day,activity_kind,count(*) AS count,sum((summary->>'minutes')::numeric) AS minutes
   FROM done WHERE activity_kind IS NOT NULL GROUP BY day,activity_kind
 ),
 days AS (
   SELECT day,sum(count) AS count,sum(minutes) AS minutes,
     jsonb_object_agg(activity_kind,jsonb_build_object('count',count,'minutes',minutes)) AS "byKind"
   FROM by_kind GROUP BY day
 ),
 records AS (SELECT key,max(value::numeric) AS weight FROM done CROSS JOIN LATERAL jsonb_each_text(summary->'lifts') GROUP BY key)
 SELECT jsonb_build_object('streak',coalesce((select n from streak),0),'total',(select count(*) from done),'days',coalesce((select jsonb_agg(days) from days),'[]'),'lifts',coalesce((select jsonb_object_agg(key,weight) from records),'{}'))`, owner, week).Scan(&data)
	return data, e
}
