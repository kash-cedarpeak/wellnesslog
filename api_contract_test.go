package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os/exec"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Exercise the actual HTTP boundary, including authentication and account selection.
func TestJournalAPIContract(t *testing.T) {
	a, _, alice := fixture(t)
	_, _, bob := fixture(t)
	h := a.handler()
	request := func(token, key, method, path, body string, status int, out any) {
		t.Helper()
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		r.Header.Set("X-Account", key)
		r.Header.Set("Origin", a.origin)
		r.Header.Set("Content-Type", "application/json")
		r.AddCookie(&http.Cookie{Name: "__Host-session", Value: token})
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != status || !strings.Contains(w.Header().Get("Cache-Control"), "no-store") {
			t.Fatalf("%s %s: want %d and no-store, got %d and %q", method, path, status, w.Code, w.Header().Get("Cache-Control"))
		}
		if out != nil && (w.Header().Get("Content-Type") != "application/json" || json.Unmarshal(w.Body.Bytes(), out) != nil) {
			t.Fatalf("%s: invalid JSON contract", path)
		}
	}
	var key, other string
	request(alice, "", "GET", "/api/me", "", 200, &key)
	request(bob, "", "GET", "/api/me", "", 200, &other)
	if key == "" || other == "" || key == other {
		t.Fatal("distinct account keys required")
	}
	request("", key, "POST", "/api/nutrition/recipe", "{}", 401, nil)
	request("", key, "POST", "/api/nutrition/menu", "{}", 401, nil)
	request(alice, other, "POST", "/api/nutrition/recipe", "{}", 403, nil)
	request(alice, other, "POST", "/api/nutrition/menu", "{}", 403, nil)
	request(alice, key, "POST", "/api/nutrition/recipe", "{}", 400, nil)
	request(alice, key, "POST", "/api/nutrition/menu", "{}", 400, nil)
	const note = `{"kind":"wellness","id":"same","body":{"id":"same","type":"Journal","date":"2026-01-01","text":"sample"}}`
	const export = "/api/list?kind=export"
	for _, bad := range []string{"[", "[]", `[{"kind":"wellness","unknown":true}]`} {
		request(alice, key, "POST", "/api/save", bad, 400, nil)
	}
	request(alice, other, "POST", "/api/save", "["+note+"]", 403, nil)
	var saved []struct {
		Version int
		Updated time.Time
	}
	request(alice, key, "POST", "/api/save", "["+note+"]", 200, &saved)
	if len(saved) != 1 || saved[0].Version != 1 || saved[0].Updated.IsZero() {
		t.Fatal("save must return version and timestamp")
	}
	// The second operation conflicts. The first must roll back too.
	fresh := strings.ReplaceAll(note, "same", "different")
	request(alice, key, "POST", "/api/save", "["+fresh+","+note+"]", 409, nil)
	var rows []struct {
		Kind, ID string
		Version  int
		Body     struct{ Text string }
	}
	request(alice, key, "GET", export, "", 200, &rows)
	if len(rows) != 1 || rows[0].Kind != "wellness" || rows[0].ID != "same" || rows[0].Body.Text != "sample" || rows[0].Version != 1 {
		t.Fatal("export changed after a rejected batch")
	}
	request(bob, key, "GET", export, "", 403, nil)
	request(bob, other, "GET", export, "", 200, &rows)
	if rows == nil || len(rows) != 0 {
		t.Fatal("another account must see an empty array")
	}
	var usage struct{ Current, History int64 }
	request(alice, key, "GET", "/api/usage", "", 200, &usage)
	if usage.Current <= 0 || usage.History <= 0 {
		t.Fatal("missing usage for saved entry")
	}
	request(alice, key, "GET", "/api/stats?today=invalid", "", 400, nil)
	var stats struct {
		Days          []json.RawMessage
		Lifts         map[string]float64
		Total, Streak *int
	}
	request(alice, key, "GET", "/api/stats?today=2026-01-01", "", 200, &stats)
	if stats.Days == nil || stats.Lifts == nil || stats.Total == nil || stats.Streak == nil {
		t.Fatal("incomplete stats response")
	}
	const check = "/api/list?kind=week&from=2026-01-01&to=2026-01-01"
	const habits = "/api/list?kind=habits&from=2026-01-01&to=2026-01-01"
	const answer = `[{"kind":"checkin","id":"2026-01-01","body":{"id":"2026-01-01","date":"2026-01-01","morning":"Rested","evening":"Stressful","context":"Work"}}]`
	request(alice, key, "GET", "/api/list?kind=habits&from=2025-01-01&to=2026-01-01", "", 400, nil)
	for _, wrong := range []string{
		strings.Replace(answer, "Stressful", "Good", 1),
		strings.Replace(answer, "Rested", "unknown", 1),
		strings.Replace(answer, "2026-01-01", "2026-01-02", 1),
		strings.Replace(answer, `"Work"`, `"Work","text":"notes"`, 1),
	} {
		request(alice, key, "POST", "/api/save", wrong, 400, nil)
	}
	request(alice, key, "POST", "/api/save", answer, 200, nil)
	request(alice, key, "POST", "/api/save", answer, 409, nil)
	var responses []mutation
	readCheckIn := func() []mutation {
		t.Helper()
		var week []mutation
		request(alice, key, "GET", check, "", 200, &week)
		for _, r := range week {
			if r.Kind == "checkin" {
				return []mutation{r}
			}
		}
		return nil
	}
	responses = readCheckIn()
	if len(responses) != 1 || responses[0].Version != 1 || responses[0].Body["morning"] != "Rested" {
		t.Fatal("check-in missing")
	}
	request(bob, other, "GET", check, "", 200, &responses)
	if len(responses) != 0 {
		t.Fatal("check-in crossed owners")
	}
	request(alice, key, "POST", "/api/save", `[{"kind":"wellness","id":"dose","body":{"id":"dose","type":"Supplement","date":"2026-01-01","text":"private","items":[{"name":"sensitive","done":true}]}}]`, 200, nil)
	var facts json.RawMessage
	request(alice, key, "GET", habits, "", 200, &facts)
	for _, text := range []string{"sample", "private", "sensitive", "Rested", "Stressful", "Work"} {
		if strings.Contains(string(facts), text) {
			t.Fatal("unexpected content in habit summary")
		}
	}
	if !strings.Contains(string(facts), `"done":true`) && !strings.Contains(string(facts), `"done": true`) {
		t.Fatal("missing dose status")
	}
	request(alice, key, "POST", "/api/save", `[{"kind":"checkin","id":"2026-01-01","version":1,"delete":true}]`, 200, nil)
	responses = readCheckIn()
	if len(responses) != 1 || responses[0].Version != 2 || responses[0].Body != nil {
		t.Fatal("missing cleared version")
	}
	request(alice, key, "POST", "/api/save", strings.Replace(answer, `"kind"`, `"version":2,"kind"`, 1), 200, nil)
	request(alice, key, "GET", export, "", 200, &rows)
	if len(rows) != 3 {
		t.Fatal("check-in must round trip in export")
	}
	request(alice, key, "POST", "/api/logout", "{}", 200, nil)
	request(alice, key, "GET", export, "", 401, nil)
	request(bob, other, "GET", export, "", 200, &rows)
}

// Use the real JS client with a disposable session and a loopback-only server.
func TestPreviousExportWithClient(t *testing.T) {
	a, _, token := fixture(t)
	server := httptest.NewUnstartedServer(a.handler())
	a.origin = "http://" + server.Listener.Addr().String()
	server.Start()
	defer server.Close()

	ctx, cancel := context.WithTimeout(t.Context(), 20*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, "node", "tests/import-export.mjs", server.URL)
	cmd.Stdin = strings.NewReader(token)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("client import and export: %v\n%s", err, out)
	}
}

func TestBackendReadiness(t *testing.T) {
	a, _, token := fixture(t)
	h := a.handler()
	check := func(path string, want int) {
		t.Helper()
		r := httptest.NewRequest("GET", path, nil)
		r.AddCookie(&http.Cookie{Name: "__Host-session", Value: token})
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != want || w.Body.Len() != 0 || !strings.Contains(w.Header().Get("Cache-Control"), "no-store") {
			t.Fatalf("%s: want empty, uncached %d, got %d", path, want, w.Code)
		}
	}
	check("/healthz", 204)
	// Use a separate pool with no application tables. A simple SELECT 1 would still pass.
	config := a.db.Config()
	config.ConnConfig.RuntimeParams["search_path"] = "pg_catalog"
	missing, err := pgxpool.NewWithConfig(t.Context(), config)
	if err != nil {
		t.Fatal(err)
	}
	defer missing.Close()
	good := a.db
	a.db = missing
	if err := missing.Ping(t.Context()); err != nil {
		t.Fatal(err)
	}
	check("/healthz", 503)
	missing.Close()
	check("/healthz", 503)
	check("/api/me", 503)
	a.db = good
	check("/healthz", 204)
	// Cancel while all four connections are busy.
	for range 4 {
		conn, err := good.Acquire(t.Context())
		if err != nil {
			t.Fatal(err)
		}
		defer conn.Release()
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequestWithContext(ctx, "GET", "/healthz", nil))
	if w.Code != 503 {
		t.Fatalf("cancelled probe returned %d", w.Code)
	}
}
