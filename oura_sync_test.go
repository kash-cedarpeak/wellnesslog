package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestOuraSyncGate(t *testing.T) {
	t.Setenv("OURA_SYNC_KEY_FILE", "")
	if s, err := newOuraSync(nil); err != nil || s != nil {
		t.Fatal("enabled without a key")
	}
	file := filepath.Join(t.TempDir(), "key")
	t.Setenv("OURA_SYNC_KEY_FILE", file)
	if err := os.WriteFile(file, []byte("short"), 0600); err != nil {
		t.Fatal(err)
	}
	if s, err := newOuraSync(nil); err == nil || s != nil {
		t.Fatal("accepted short key")
	}
	daily := []string{"daily"}
	if syncScopes("extapi:daily extapi:workout", daily) != nil || syncScopes("notdaily", daily) != nil || syncScopes("extapi:daily", daily) == nil {
		t.Fatal("wrong permission set")
	}
	if validSleep(obj{"source": "oura", "minutes": 10.0, "status": "done", "states": []any{"Restful"}}) {
		t.Fatal("client supplied Oura source")
	}
}

func TestOuraSleepSync(t *testing.T) {
	a, owner, session := fixture(t)
	ctx := t.Context()
	file := filepath.Join(t.TempDir(), "key")
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(file, key, 0600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("OURA_SYNC_KEY_FILE", file)
	dir := t.TempDir()
	if err := os.Chmod(dir, 0700); err != nil {
		t.Fatal(err)
	}
	t.Setenv("OURA_RECOVERY_KEY_DIR", dir)
	s, err := newOuraSync(a.db)
	if err != nil {
		t.Fatal(err)
	}
	p := newOuraPilot(a.origin, pilotKey(owner), "client", "secret")
	p.syncer = s
	a.oura = p
	defer a.db.Exec(context.Background(), "DELETE FROM oura_connections WHERE account=$1", p.account)
	h := a.handler()
	day := time.Now().UTC().Format(time.DateOnly)
	api := func(method, path string, status int) string {
		t.Helper()
		r := httptest.NewRequest(method, path, nil)
		r.Header.Set("Origin", a.origin)
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Account", pilotKey(owner))
		r.AddCookie(&http.Cookie{Name: "__Host-session", Value: session})
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != status || strings.Contains(w.Body.String(), "fixture-") {
			t.Fatalf("response status %d or leaked credentials", w.Code)
		}
		return w.Body.String()
	}
	const link = "/api/oura/link"
	const syncNow = "/api/oura/sync"
	read := "/api/oura/sleep?from=" + day + "&to=" + day
	account := p.account
	p.account = pilotKey("other")
	api("POST", link, 404)
	api("POST", "/api/oura/pause", 404)
	api("POST", "/api/oura/disconnect", 404)
	api("GET", read, 404)
	p.account = account
	if !strings.Contains(api("GET", read, 200), `"connected":false`) {
		t.Fatal("initial status")
	}
	manual := obj{"id": "test", "date": day, "title": "Sleep", "type": "Sleep", "status": "done", "text": "Restful", "states": []any{"Restful"}, "minutes": 445.0}
	if _, err := a.save(ctx, owner, []mutation{{Kind: "wellness", ID: "test", Body: manual}}); err != nil {
		t.Fatal(err)
	}
	mode := "link"
	count := 0
	p.client.Transport = ouraTransport{fakeOura(func(r *http.Request) (int, string) {
		switch r.URL.Path {
		case "/oauth/token":
			if r.FormValue("grant_type") == "refresh_token" {
				if r.FormValue("refresh_token") != "fixture-old" {
					t.Fatal("wrong refresh")
				}
				return 200, `{"token_type":"bearer","access_token":"fixture-next","refresh_token":"fixture-rotated","expires_in":3600,"scope":"extapi:daily"}`
			}
			return 200, `{"token_type":"bearer","access_token":"fixture-first","refresh_token":"fixture-old","expires_in":3600,"scope":"extapi:daily"}`
		case "/v2/usercollection/sleep":
			count++
			if mode == "offline" {
				return 429, ""
			}
			if mode == "rotate" && r.Header.Get("Authorization") == "Bearer fixture-first" {
				return 401, ""
			}
			if mode == "partial" && r.URL.Query().Get("next_token") != "" {
				return 503, ""
			}
			if mode == "removed" {
				return 200, fmt.Sprintf(`{"data":[{"id":"id1","type":"long_sleep","day":%q,"total_sleep_duration":24000}]}`, day)
			}
			if r.URL.Query().Get("next_token") != "" {
				return 200, fmt.Sprintf(`{"data":[{"id":"id1","type":"long_sleep","day":%[1]q,"total_sleep_duration":25200},{"id":"id2","type":"sleep","day":%[1]q,"total_sleep_duration":1800},{"id":"id3","type":"late_nap","day":%[1]q,"total_sleep_duration":900},{"type":"rest"},{"type":"deleted"}]}`, day)
			}
			return 200, fmt.Sprintf(`{"data":[{"id":"id1","type":"long_sleep","day":%q,"total_sleep_duration":25200,"private":"omit"}],"next_token":"more"}`, day)
		case "/v2/usercollection/daily_sleep":
			return 200, fmt.Sprintf(`{"data":[{"day":%q,"score":81}]}`, day)
		default:
			t.Fatal("non-sleep request", r.URL.Path)
			return 500, ""
		}
	})}
	var auth struct{ URL string }
	if json.Unmarshal([]byte(api("POST", link, 200)), &auth) != nil {
		t.Fatal("start")
	}
	u, err := url.Parse(auth.URL)
	if err != nil || u.Query().Get("scope") != "daily" {
		t.Fatal("overbroad authorization")
	}
	api("GET", "/auth/oura/callback?code=abc&state="+url.QueryEscape(u.Query().Get("state")), 303)
	if !strings.Contains(api("POST", "/api/oura/preview", 200), `"linked":true`) {
		t.Fatal("link failed")
	}
	assertDay := func(n, seconds int) {
		t.Helper()
		var status struct {
			Connected bool
			Days      []struct {
				Source  string
				Periods []ouraDay
				Score   int
			}
		}
		raw := api("GET", read, 200)
		if strings.Contains(raw, "omit") || strings.Contains(raw, "id1") || json.Unmarshal([]byte(raw), &status) != nil || !status.Connected || len(status.Days) != 1 {
			t.Fatal("missing or unsafe result")
		}
		d := status.Days[0]
		sum := 0
		for _, period := range d.Periods {
			sum += int(period.Values["total_sleep_duration"])
		}
		if d.Source != "oura" || d.Score != 81 || len(d.Periods) != n || sum != seconds {
			t.Fatal("wrong source, periods or total", len(d.Periods), sum)
		}
	}
	assertDay(3, 27900)
	if !strings.Contains(api("POST", syncNow, 200), "wait") || count != 2 {
		t.Fatal("manual throttle")
	}
	for _, tc := range []struct{ mode, want string }{{"offline", "limited"}, {"partial", "unavailable"}, {"rotate", ""}, {"repeat", ""}, {"removed", ""}} {
		mode = tc.mode
		if _, err := a.db.Exec(ctx, "UPDATE oura_connections SET attempted=now()-interval '31 minutes' WHERE account=$1", p.account); err != nil {
			t.Fatal(err)
		}
		if reason := s.update(ctx, p, false); reason != tc.want {
			t.Fatal(mode, reason)
		}
		if mode != "removed" {
			assertDay(3, 27900)
		} else {
			assertDay(1, 24000)
		}
	}
	var ciphertext []byte
	if err = a.db.QueryRow(ctx, "SELECT credentials FROM oura_connections WHERE account=$1", p.account).Scan(&ciphertext); err != nil || bytes.Contains(ciphertext, []byte("fixture-")) {
		t.Fatal("unsealed credentials")
	}
	tok, err := s.open(p, ciphertext)
	if err != nil || tok.RefreshToken != "fixture-rotated" {
		t.Fatal("rotation lost")
	}
	ciphertext[len(ciphertext)-1] ^= 1
	if _, err = s.open(p, ciphertext); err == nil {
		t.Fatal("tampered credentials")
	}
	// Exercise an in-place upgrade from a sleep-only connection. A cancelled
	// or insufficient grant must not replace the working connection.
	const all = "/api/oura/connect"
	p.account = pilotKey("other")
	api("POST", all, 404)
	api("GET", read+"&metrics=1", 404)
	p.account = account
	grant := "extapi:heartrate"
	mode = "full"
	p.client.Transport = ouraTransport{fakeOura(func(r *http.Request) (int, string) {
		if r.URL.Path == "/oauth/token" {
			return 200, fmt.Sprintf(`{"token_type":"Bearer","access_token":"fixture-all","refresh_token":"fixture-rotate","expires_in":3600,"scope":%q}`, grant)
		}
		route := strings.TrimPrefix(r.URL.Path, "/v2/usercollection/")
		if r.Header.Get("Authorization") != "Bearer fixture-all" {
			t.Error("wrong credential")
		}
		if mode == "limited" && route != "sleep" && route != "daily_sleep" && route != "daily_activity" && route != "daily_readiness" {
			t.Error("ungranted collection", route)
		}
		row := obj{"day": day, "id": "fixture-id", "comment": "fixture-text", "custom_name": "fixture-name", "label": "fixture-label", "text": "fixture-text", "tags": []string{"fixture-freeform"}}
		switch route {
		case "sleep":
			row["type"] = "long_sleep"
			row["total_sleep_duration"] = 24000
		case "daily_sleep", "daily_readiness":
			row["score"] = 81
		case "daily_activity":
			row["steps"] = 7500
		case "heartrate":
			if r.URL.Query().Get("start_datetime") == "" || r.URL.Query().Has("latest") {
				t.Error("missing heart rate range")
			}
			row["timestamp"] = day + "T10:00:00Z"
			row["bpm"] = 62
			row["source"] = "awake"
		case "workout":
			if mode == "failed" {
				return 429, ""
			}
			if mode == "empty" {
				return 200, `{"data":[]}`
			}
			row["activity"] = "running"
			row["distance"] = 5000
		case "tag":
			row["timestamp"] = day + "T11:00:00Z"
		case "enhanced_tag":
			row["start_day"] = day
			row["tag_type_code"] = "tag_walking"
		case "session":
			row["type"] = "meditation"
			row["start_datetime"] = day + "T10:00:00Z"
			row["end_datetime"] = day + "T10:10:00Z"
		case "daily_spo2":
			row["spo2_percentage"] = obj{"average": 97.3}
		case "daily_stress":
			row["stress_high"] = 600
		case "daily_cardiovascular_age":
			row["vascular_age"] = 45
		case "vO2_max":
			row["vo2_max"] = 42
		default:
			t.Error("unexpected request", route)
		}
		raw, _ := json.Marshal(obj{"data": []obj{row}})
		return 200, string(raw)
	})}
	authorize := func() string {
		t.Helper()
		if err := json.Unmarshal([]byte(api("POST", all, 200)), &auth); err != nil {
			t.Fatal(err)
		}
		u, err := url.Parse(auth.URL)
		if err != nil || u.Query().Get("scope") != strings.Join(ouraScopes(), " ") {
			t.Fatal("wrong permissions")
		}
		api("GET", "/auth/oura/callback?code=simulated&state="+url.QueryEscape(u.Query().Get("state")), 303)
		return api("POST", "/api/oura/preview", 200)
	}
	if !strings.Contains(authorize(), "permission") {
		t.Fatal("accepted grant without Daily")
	}
	assertDay(1, 24000)
	prior := time.Now().UTC().AddDate(0, 0, -14).Format(time.DateOnly)
	if _, err = a.db.Exec(ctx, "INSERT INTO oura_sleep(account,day,periods) VALUES($1,$2,'[]')", account, prior); err != nil {
		t.Fatal(err)
	}
	grant = "extapi:" + strings.Join(ouraScopes(), " extapi:")
	if !strings.Contains(authorize(), `"linked":true`) {
		t.Fatal("upgrade failed")
	}
	if strings.Contains(api("GET", read, 200), "running") {
		t.Fatal("home included optional measurements")
	}
	validate := func(n int, workout string) {
		t.Helper()
		var data struct {
			Scopes   []string
			Coverage map[string]string
			Metrics  []struct {
				Collection string
				Samples    []ouraDay
			}
		}
		raw := api("GET", read+"&metrics=1", 200)
		if json.Unmarshal([]byte(raw), &data) != nil || len(data.Metrics) != n || len(data.Scopes) != 8 || len(data.Coverage) != 8 || data.Coverage["workout"] != workout {
			t.Fatal("incorrect coverage or count", data.Coverage, len(data.Metrics))
		}
		for _, m := range data.Metrics {
			if len(m.Samples) != 1 {
				t.Fatal("duplicate import")
			}
		}
		for _, want := range []string{"tag_walking", "meditation", "97.3", "7500", "awake", "stress_high", "vascular_age", "vo2_max"} {
			if !strings.Contains(raw, want) {
				t.Fatal("missing metric", want)
			}
		}
		if (workout != "empty") != strings.Contains(raw, "running") {
			t.Fatal("wrong workout snapshot")
		}
	}
	validate(11, "ok")
	baseline := api("GET", read+"&metrics=baseline", 200)
	if !strings.Contains(baseline, "stress_high") || strings.Contains(baseline, "tag_walking") || strings.Contains(baseline, "bpm") {
		t.Fatal("baseline must exclude unrelated metrics")
	}
	for _, tc := range []struct {
		mode, want, status string
		n                  int
	}{{"repeat", "", "ok", 11}, {"failed", "metrics", "incomplete", 11}, {"empty", "", "empty", 10}} {
		mode = tc.mode
		if _, err = a.db.Exec(ctx, "UPDATE oura_connections SET attempted=NULL WHERE account=$1", account); err != nil {
			t.Fatal(err)
		}
		if got := s.update(ctx, p, false); got != tc.want {
			t.Fatal("sync result", got)
		}
		validate(tc.n, tc.status)
		assertDay(1, 24000)
	}
	mode = "limited"
	grant = "extapi:daily"
	if !strings.Contains(authorize(), `"linked":true`) {
		t.Fatal("narrower grant failed")
	}
	if !strings.Contains(api("GET", "/api/oura/sleep?from="+prior+"&to="+prior, 200), prior) {
		t.Fatal("previous sleep disappeared during upgrade")
	}
	api("POST", "/api/oura/pause", 200)
	var paused struct {
		Retained, Connected bool
		Days                []json.RawMessage
	}
	if json.Unmarshal([]byte(api("GET", read+"&metrics=1", 200)), &paused) != nil || !paused.Retained || paused.Connected || len(paused.Days) != 1 {
		t.Fatal("paused history missing")
	}
	var oldKey string
	if err := a.db.QueryRow(ctx, "SELECT recovery_id FROM oura_connections WHERE account=$1 AND credentials IS NULL", account).Scan(&oldKey); err != nil {
		t.Fatal("credentials retained")
	}
	if _, err = a.db.Exec(ctx, "UPDATE oura_connections SET attempted=NULL WHERE account=$1", account); err != nil {
		t.Fatal(err)
	}
	if reason := s.update(ctx, p, false); reason != "wait" {
		t.Fatal("sync after pause")
	}
	if !strings.Contains(authorize(), `"linked":true`) {
		t.Fatal("reconnect")
	}
	assertDay(1, 24000)
	s.keys = nil
	if !strings.Contains(api("POST", "/api/oura/disconnect", 200), "erasing") {
		t.Fatal("erasure reported success without key removal")
	}
	if !strings.Contains(authorize(), "erasing") {
		t.Fatal("relinked while deleting")
	}
	if raw := api("GET", read+"&metrics=1", 200); strings.Contains(raw, "24000") || !strings.Contains(raw, "erasing") {
		t.Fatal("pending deletion")
	}
	s.keys = recoveryDirectory(dir)
	if err := s.maintain(ctx, account); err != nil {
		t.Fatal(err)
	}
	if _, err := s.keys.get(ctx, oldKey); err != errErased {
		t.Fatal("retired backup key survived")
	}
	if !strings.Contains(authorize(), `"linked":true`) {
		t.Fatal("fresh consent failed")
	}
	var different bool
	if err := a.db.QueryRow(ctx, "SELECT recovery_id<>$2 FROM oura_connections WHERE account=$1", account, oldKey).Scan(&different); err != nil || !different {
		t.Fatal("key reused")
	}
	api("POST", "/api/oura/disconnect", 200)
	api("POST", "/api/oura/disconnect", 200)
	var left int
	if err := a.db.QueryRow(ctx, "SELECT count(*) FROM oura_metrics WHERE account=$1", p.account).Scan(&left); err != nil || left != 0 {
		t.Fatal("metrics remained")
	}
	if err := a.db.QueryRow(ctx, "SELECT count(*) FROM oura_sleep WHERE account=$1", p.account).Scan(&left); err != nil || left != 0 {
		t.Fatal("sleep remained")
	}
	if data, err := a.list(ctx, owner, url.Values{"kind": {"export"}}); err != nil || !bytes.Contains(data, []byte("Restful")) || bytes.Contains(data, []byte("fixture-")) {
		t.Fatal("manual data or export")
	}
}
