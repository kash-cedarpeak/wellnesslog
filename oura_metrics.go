package main

import (
	"context"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
)

// Project only the fields used for daily reporting. Never persist a provider
// document, user-entered label, comment, custom tag name or provider ID.
var metricFields = map[string]string{
	"daily_activity":           "day,score,steps,active_calories,total_calories,high_activity_time,medium_activity_time,low_activity_time,sedentary_time,resting_time,equivalent_walking_distance",
	"daily_readiness":          "day,score,temperature_deviation,temperature_trend_deviation",
	"heartrate":                "timestamp,bpm,source",
	"workout":                  "day,activity,calories,distance,intensity,start_datetime,end_datetime,source",
	"enhanced_tag":             "start_day,tag_type_code,start_time,end_time",
	"tag":                      "day,timestamp",
	"session":                  "day,type,mood,start_datetime,end_datetime",
	"daily_spo2":               "day,spo2_percentage,breathing_disturbance_index",
	"daily_stress":             "day,stress_high,recovery_high,day_summary",
	"daily_cardiovascular_age": "day,vascular_age,pulse_wave_velocity",
	"vO2_max":                  "day,vo2_max",
}

type ouraMetric struct {
	scope  string
	result ouraResult
}

var ouraCode = regexp.MustCompile(`^[a-zA-Z0-9_.:-]{1,80}$`)

func metricLabels(row obj, fields string) map[string]string {
	labels := make(map[string]string)
	for _, key := range strings.Split(fields, ",") {
		value := str(row[key])
		switch key {
		case "start_datetime", "end_datetime", "timestamp", "start_time", "end_time":
			if t, err := time.Parse(time.RFC3339Nano, value); err == nil {
				labels[key] = t.Format(time.RFC3339Nano)
			}
		case "source", "type", "activity", "intensity", "day_summary", "mood", "tag_type_code":
			if ouraCode.MatchString(value) {
				labels[key] = value
			}
		}
	}
	return labels
}

// A slow optional endpoint must leave time for the sleep transaction.
func (p *ouraPilot) metrics(parent context.Context, token string, scopes []string, start, end string) []ouraMetric {
	deadline, _ := parent.Deadline()
	ctx, cancel := context.WithDeadline(parent, deadline.Add(-5*time.Second))
	defer cancel()
	var metrics []ouraMetric
	for _, check := range ouraChecks {
		if !slices.Contains(scopes, check.scope) {
			continue
		}
		for _, c := range check.collections {
			if _, ok := metricFields[c.route]; ok {
				metrics = append(metrics, ouraMetric{check.scope, ouraResult{Route: c.route}})
			}
		}
	}
	var wg sync.WaitGroup
	slots := make(chan struct{}, 3)
	for i := range metrics {
		wg.Add(1)
		go func() {
			defer wg.Done()
			slots <- struct{}{}
			defer func() { <-slots }()
			route := metrics[i].result.Route
			metrics[i].result = p.readCollection(ctx, token, ouraCollection{route, metricFields[route]}, start, end, true)
		}()
	}
	wg.Wait()
	return metrics
}

// A complete empty result clears a previously populated window. A failed or
// truncated collection preserves its last good rows, independently of others.
func saveMetrics(ctx context.Context, tx pgx.Tx, account, start, end string, metrics []ouraMetric, sleepCount int) (map[string]string, error) {
	coverage := map[string]string{"daily": "empty"}
	if sleepCount > 0 {
		coverage["daily"] = "ok"
	}
	for _, metric := range metrics {
		scope, r := metric.scope, metric.result
		if r.Status != "ok" && r.Status != "empty" {
			coverage[scope] = "incomplete"
			continue
		}
		if coverage[scope] == "" || coverage[scope] == "empty" {
			coverage[scope] = r.Status
		}
		if _, err := tx.Exec(ctx, "DELETE FROM oura_metrics WHERE account=$1 AND collection=$2 AND day BETWEEN $3 AND $4", account, r.Route, start, end); err != nil {
			return nil, err
		}
		byDay := map[string][]ouraDay{}
		for _, sample := range r.Days {
			byDay[sample.Day] = append(byDay[sample.Day], sample)
		}
		for day, samples := range byDay {
			if _, err := tx.Exec(ctx, "INSERT INTO oura_metrics(account,day,scope,collection,samples) VALUES($1,$2,$3,$4,$5)", account, day, scope, r.Route, samples); err != nil {
				return nil, err
			}
		}
	}
	return coverage, nil
}
