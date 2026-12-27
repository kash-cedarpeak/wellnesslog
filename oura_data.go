package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"sync"
	"time"
)

// Static routes and field lists keep both credential use and data collection
// bounded. Never return provider JSON, IDs, tag text or comments.
type ouraCollection struct {
	route, fields string
}

var ouraSleepScores = ouraCollection{"daily_sleep", "day,score"}
var ouraSleepPeriods = ouraCollection{"sleep", "day,id,type,total_sleep_duration,deep_sleep_duration,rem_sleep_duration,light_sleep_duration,awake_time,efficiency"}

var ouraChecks = []struct {
	scope       string
	collections []ouraCollection
}{
	{"daily", []ouraCollection{
		ouraSleepScores, ouraSleepPeriods,
		{"daily_activity", "day,steps"},
		{"daily_readiness", "day,score"},
	}},
	{"heartrate", []ouraCollection{{"heartrate", "timestamp,bpm"}}},
	{"workout", []ouraCollection{{"workout", "day"}}},
	{"tag", []ouraCollection{{"enhanced_tag", "start_day"}, {"tag", "day"}}},
	{"session", []ouraCollection{{"session", "day"}}},
	{"spo2", []ouraCollection{{"daily_spo2", "day,spo2_percentage"}}},
	{"stress", []ouraCollection{{"daily_stress", "day,stress_high,recovery_high"}}},
	{"heart_health", []ouraCollection{{"daily_cardiovascular_age", "day,vascular_age"}, {"vO2_max", "day,vo2_max"}}},
}

func ouraScopes() []string {
	names := make([]string, len(ouraChecks))
	for i, c := range ouraChecks {
		names[i] = c.scope
	}
	return names
}

type ouraCheck struct {
	Scope   string       `json:"scope"`
	Results []ouraResult `json:"results"`
}

type ouraResult struct {
	Route  string    `json:"route"`
	Status string    `json:"status"`
	Count  int       `json:"count"`
	Days   []ouraDay `json:"days,omitempty"`
}

// Text labels and timestamps are projected only for saved metrics.
type ouraDay struct {
	Day    string             `json:"day"`
	Period string             `json:"period,omitempty"`
	Labels map[string]string  `json:"labels,omitempty"`
	Values map[string]float64 `json:"values,omitempty"`
}

// Oura can return namespaced grants even when the authorization request
// uses bare names. Normalize only known response spellings, never the request.
func ouraGrantedScopes(grant string) []string {
	scopes := strings.Fields(strings.ReplaceAll(grant, ",", " "))
	for i, name := range scopes {
		name = strings.TrimPrefix(name, "extapi:")
		if name == "spo2Daily" {
			name = "spo2"
		}
		scopes[i] = name
	}
	return scopes
}

func (p *ouraPilot) preview(ctx context.Context, token, grant string, now time.Time) obj {
	start := now.AddDate(0, 0, -6).Format(time.DateOnly)
	end := now.Format(time.DateOnly)
	scopes := ouraGrantedScopes(grant)
	checks := make([]ouraCheck, len(ouraChecks))
	var wg sync.WaitGroup
	slots := make(chan struct{}, 3)
	for i, check := range ouraChecks {
		checks[i].Scope = check.scope
		if grant != "" && !slices.Contains(scopes, check.scope) {
			continue
		}
		wg.Add(1)
		go func() {
			defer wg.Done()
			slots <- struct{}{}
			defer func() { <-slots }()
			for _, collection := range check.collections {
				result := p.collection(ctx, token, collection, start, end)
				checks[i].Results = append(checks[i].Results, result)
			}
		}()
	}
	wg.Wait()
	return obj{"start": start, "end": end, "checks": checks}
}

func (p *ouraPilot) collection(ctx context.Context, token string, c ouraCollection, start, end string) ouraResult {
	return p.readCollection(ctx, token, c, start, end, false)
}

func (p *ouraPilot) readCollection(ctx context.Context, token string, c ouraCollection, start, end string, metric bool) ouraResult {
	result := ouraResult{Route: c.route, Status: "unavailable"}
	seen := make(map[string]bool)
	// Oura uses a date interval for daily documents, and a timestamp interval
	// for heart rate. The one-time preview reads only the latest sample.
	last, _ := time.Parse(time.DateOnly, end)
	q := url.Values{"fields": {c.fields}, "start_date": {start}, "end_date": {last.AddDate(0, 0, 1).Format(time.DateOnly)}}
	pages := 5
	if c.route == "heartrate" {
		q = url.Values{"fields": {c.fields}, "latest": {"true"}}
		if metric {
			pages = 32
			q = url.Values{"fields": {c.fields}, "start_datetime": {start + "T00:00:00Z"}, "end_datetime": {last.AddDate(0, 0, 1).Format(time.RFC3339)}}
		}
	}
	for page := 0; page < pages; page++ {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, ouraAPI+"/v2/usercollection/"+c.route+"?"+q.Encode(), nil)
		if err != nil {
			return result
		}
		req.Header.Set("Authorization", "Bearer "+token)
		resp, err := p.client.Do(req)
		if err != nil {
			return result
		}
		if resp.StatusCode != http.StatusOK {
			resp.Body.Close()
			switch resp.StatusCode {
			case http.StatusUnauthorized:
				result.Status = "unauthorized"
			case http.StatusForbidden:
				result.Status = "forbidden"
			case http.StatusTooManyRequests:
				result.Status = "limited"
			case http.StatusNotFound, http.StatusUnprocessableEntity, http.StatusBadRequest:
				result.Status = "unsupported"
			}
			return result
		}
		var chunk struct {
			Data []obj  `json:"data"`
			Next string `json:"next_token"`
		}
		const maxBytes = 1 << 20
		payload, err := io.ReadAll(io.LimitReader(resp.Body, maxBytes+1))
		resp.Body.Close()
		if err != nil || len(payload) > maxBytes || json.Unmarshal(payload, &chunk) != nil || chunk.Data == nil {
			return result
		}
		for _, row := range chunk.Data {
			if c.route == "sleep" {
				switch str(row["type"]) {
				case "deleted", "rest":
					continue
				case "sleep", "late_nap", "long_sleep":
				default:
					return result
				}
				id := str(row["id"])
				if id == "" {
					return result
				}
				if seen[id] {
					continue
				}
				seen[id] = true
			}
			d := str(row["day"])
			if c.route == "enhanced_tag" {
				d = str(row["start_day"])
			}
			if c.route == "heartrate" {
				when, err := time.Parse(time.RFC3339, str(row["timestamp"]))
				if err != nil {
					return result
				}
				d = when.UTC().Format(time.DateOnly)
				if metric {
					id := when.UTC().Format(time.RFC3339Nano) + "|" + str(row["source"])
					if seen[id] {
						continue
					}
					seen[id] = true
					if num(row["bpm"]) <= 0 {
						return result
					}
				}
			}
			if !date(d) {
				return result
			}
			if d < start || d > end {
				continue
			}
			summary := ouraDay{Day: d, Values: map[string]float64{}}
			if c.route == "sleep" {
				summary.Period = str(row["type"])
				if seconds := num(row["total_sleep_duration"]); seconds <= 0 || seconds > 86400 {
					return result
				}
			}
			for _, field := range strings.Split(c.fields, ",")[1:] {
				value := row[field]
				if field == "spo2_percentage" {
					pct, _ := value.(obj)
					value = pct["average"]
				}
				if n, ok := value.(float64); ok && field != "id" && field != "type" {
					summary.Values[field] = n
				}
			}
			if metric {
				summary.Labels = metricLabels(row, c.fields)
				if id := str(row["id"]); id != "" {
					if seen[id] {
						continue
					}
					seen[id] = true
				}
			}
			result.Count++
			// Each confirmed period keeps its Oura day. Never send IDs or tag text.
			if metric || len(summary.Values) > 0 {
				result.Days = append(result.Days, summary)
			}
		}
		if chunk.Next == "" {
			result.Status = "ok"
			if result.Count == 0 {
				result.Status = "empty"
			}
			return result
		}
		if q.Get("next_token") == chunk.Next || len(chunk.Next) > 4096 {
			break
		}
		q.Set("next_token", chunk.Next)
	}
	result.Status = "partial"
	return result
}
