package main

import (
	"context"
	"encoding/json"
	"math"
	"slices"
	"time"
)

// Only fixed choices belong here. Check-ins are independent of activity totals,
// exercise history, provider imports and the profile's unit conversions.
func validCheckIn(b obj) bool {
	for k, v := range b {
		switch k {
		case "id", "date":
			continue
		case "morning":
			if !slices.Contains([]string{"Exhausted", "Okay", "Rested", "Energized"}, str(v)) {
				return false
			}
		case "evening":
			if !slices.Contains([]string{"Relaxed", "Good", "Demanding", "Stressful"}, str(v)) {
				return false
			}
		case "context":
			if b["evening"] != "Stressful" || !slices.Contains([]string{"Work", "Personal", "Physical", "Travel", "Other"}, str(v)) {
				return false
			}
		default:
			return false
		}
	}
	return b["morning"] != nil || b["evening"] != nil
}

func validHabitGoals(raw any) bool {
	goals, ok := raw.(obj)
	for name, v := range goals {
		n := num(v)
		if name == "sleepHours" {
			if !(n >= 1 && n <= 24 && n*4 == math.Trunc(n*4)) {
				return false
			}
		} else if !slices.Contains(weeklyGoalCategories, name) || n < 1 || n > 28 || math.Trunc(n) != n {
			return false
		}
	}
	return ok
}

var weeklyGoalCategories = []string{"Strength", "Cardio", "Mobility"}

func (a *app) insightRows(ctx context.Context, owner, kind, from, to string) (json.RawMessage, error) {
	start, err := time.Parse(time.DateOnly, from)
	if err != nil || !date(to) || from > to || to > start.AddDate(0, 0, 90).Format(time.DateOnly) {
		return nil, invalid
	}
	var data json.RawMessage
	if kind == "week" {
		if to > start.AddDate(0, 0, 6).Format(time.DateOnly) {
			return nil, invalid
		}
		// Return the version even after clearing the day's last answer. This
		// lets the next save use the normal optimistic concurrency contract.
		err = a.db.QueryRow(ctx, `SELECT coalesce(json_agg(x),'[]') FROM
		 (SELECT kind,id,version,body,updated FROM entries WHERE owner=$1 AND
           ((kind IN ('activity','wellness') AND day BETWEEN $2 AND $3 AND body IS NOT NULL)
             OR (kind='checkin' AND id BETWEEN $2 AND $3))
          ORDER BY day DESC, CASE WHEN kind='wellness' THEN body->>'time' END DESC,id DESC)x`,
			owner, from, to).Scan(&data)
		return data, err
	}
	// The report needs completion facts, never journal prose, exercise sets
	// or product names. Include slot titles for recurring schedule matching.
	err = a.db.QueryRow(ctx, `SELECT coalesce(json_agg(x),'[]') FROM
	 (SELECT id,kind,jsonb_strip_nulls(jsonb_build_object(
	   'date',day,'kind',body->>'kind','type',body->>'type','status',body->>'status',
	   'minutes',CASE WHEN body->>'type'='Sleep' THEN body->'minutes' END,
	   'skipped',body->'skipped',
	   'title',CASE WHEN body->>'type'='Supplement' THEN body->>'title' END,
	   'items',CASE WHEN body->>'type'='Supplement' AND jsonb_typeof(body->'items')='array'
	    THEN (SELECT jsonb_agg(jsonb_build_object('done',item->'done'='true'::jsonb)) FROM jsonb_array_elements(body->'items') item) END
	  )) AS body FROM entries WHERE owner=$1 AND kind IN ('activity','wellness')
	  AND body IS NOT NULL AND day BETWEEN $2 AND $3)x`, owner, from, to).Scan(&data)
	return data, err
}
