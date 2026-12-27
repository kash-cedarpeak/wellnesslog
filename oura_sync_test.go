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
	if dailyGrant("extapi:daily extapi:workout") || dailyGrant("notdaily") || !dailyGrant("extapi:daily") {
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
	api("POST", "/api/oura/disconnect", 200)
	api("POST", "/api/oura/disconnect", 200)
	var left int
	if err := a.db.QueryRow(ctx, "SELECT count(*) FROM oura_sleep WHERE account=$1", p.account).Scan(&left); err != nil || left != 0 {
		t.Fatal("sleep remained")
	}
	if data, err := a.list(ctx, owner, url.Values{"kind": {"export"}}); err != nil || !bytes.Contains(data, []byte("Restful")) || bytes.Contains(data, []byte("fixture-")) {
		t.Fatal("manual data or export")
	}
}
