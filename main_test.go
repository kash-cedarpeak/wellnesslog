package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"
)

func fixture(t *testing.T) (*app, string, string) {
	t.Helper()
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("use disposable TEST_DATABASE_URL")
	}
	ctx := context.Background()
	db, e := pool(ctx, dsn)
	if e != nil {
		t.Fatal(e)
	}
	sql, _ := files.ReadFile("schema.sql")
	if _, e = db.Exec(ctx, string(sql)); e != nil {
		t.Fatal(e)
	}
	owner, token := random(), random()
	if _, e = db.Exec(ctx, "insert into login_sessions values($1,$2,now()+interval '10 minutes')", digest(token), owner); e != nil {
		t.Fatal(e)
	}
	t.Cleanup(func() {
		for _, table := range []string{"changes", "entries", "journal_usage", "login_sessions"} {
			db.Exec(ctx, "delete from "+table+" where owner=$1", owner)
		}
		db.Close()
	})
	return &app{origin: "http://127.0.0.1:8799", db: db}, owner, token
}
func TestJournal(t *testing.T) {
	a, owner, _ := fixture(t)
	ctx := context.Background()
	var body obj
	json.Unmarshal([]byte(`{"id":"a","kind":"Strength","date":"2026-01-01","title":"Lift","minutes":50,"status":"done","exercises":[{"name":"Curl","sets":[{"qty":10,"done":true,"weight":25}]}]}`), &body)
	r := mutation{Kind: "activity", ID: "a", Body: body}
	if _, e := a.save(ctx, owner, []mutation{r}); e != nil {
		t.Fatal(e)
	}
	r.Body = nil
	r.Version = 1
	r.Patch = []edit{{[]string{"exercises", "0", "sets", "0", "weight"}, float64(30)}}
	if _, e := a.save(ctx, owner, []mutation{r}); e != nil {
		t.Fatal(e)
	}
	if _, e := a.save(ctx, owner, []mutation{r}); e != conflict {
		t.Fatal("stale", e)
	}
	if _, e := a.save(ctx, random(), []mutation{r}); e != conflict {
		t.Fatal("foreign", e)
	}
	if data, e := a.list(ctx, random(), url.Values{"kind": {"export"}}); e != nil || string(data) != "[]" {
		t.Fatal("leak", e)
	}
	for _, want := range []string{"30", "25"} {
		data, e := a.stats(ctx, owner, "2026-01-01")
		if e != nil || !strings.Contains(string(data), want) {
			t.Fatal(string(data), e)
		}
		r.Version++
		r.Patch = nil
		r.Undo = true
		if _, e := a.save(ctx, owner, []mutation{r}); e != nil {
			t.Fatal(e)
		}
	}
	for n := 0; n < 32; n++ {
		r.Version++
		r.Undo = false
		r.Patch = []edit{{[]string{"notes"}, fmt.Sprint(n)}}
		if _, e := a.save(ctx, owner, []mutation{r}); e != nil {
			t.Fatal(e)
		}
	}
	var count int
	a.db.QueryRow(ctx, "select count(*) from changes where owner=$1", owner).Scan(&count)
	if count != 30 {
		t.Fatal(count)
	}
	r.Version++
	r.Delete = true
	r.Patch = nil
	if _, e := a.save(ctx, owner, []mutation{r, r}); e != conflict {
		t.Fatal(e)
	}
	if _, e := a.save(ctx, owner, []mutation{r}); e != nil {
		t.Fatal(e)
	}
	r.Version++
	r.Delete = false
	r.Undo = true
	if _, e := a.save(ctx, owner, []mutation{r}); e != nil {
		t.Fatal(e)
	}
}
func TestGoogleAllowlist(t *testing.T) {
	for _, bad := range []string{"", "  ", "owner", "Owner <owner@example.org>", "a@example.org,", "a@example.org,,b@example.org"} {
		if _, err := googleAllowlist(bad); err == nil {
			t.Errorf("accepted invalid list %q", bad)
		}
	}
	list, err := googleAllowlist("Owner@gmail.com, member@example.org")
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name    string
		allowed map[string]bool
		claims  googleClaims
		want    bool
	}{
		{"unset preserves verified login", nil, googleClaims{"other@example.org", true, ""}, true},
		{"unset still checks verification", nil, googleClaims{"other@example.org", false, ""}, false},
		{"gmail case", list, googleClaims{"OWNER@gmail.com", true, ""}, true},
		{"workspace", list, googleClaims{"member@example.org", true, "example.org"}, true},
		{"third party mailbox", list, googleClaims{"member@example.org", true, ""}, false},
		{"other workspace member", list, googleClaims{"other@example.org", true, "example.org"}, false},
		{"unverified", list, googleClaims{"owner@gmail.com", false, ""}, false},
		{"missing email", list, googleClaims{"", true, "example.org"}, false},
		{"alias", list, googleClaims{"owner+other@gmail.com", true, ""}, false},
		{"similar suffix", list, googleClaims{"notowner@gmail.com", true, ""}, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			a := &app{allowedEmails: tc.allowed}
			if got := a.permitsGoogleLogin(tc.claims); got != tc.want {
				t.Fatalf("permitsGoogleLogin = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestSecurity(t *testing.T) {
	a, _, token := fixture(t)
	h := a.handler()
	for _, test := range []struct {
		path, method, origin, session string
		code                          int
	}{
		{"/api/list", "GET", "", "", 401}, {"/api/list", "GET", "", token, 403}, {"/api/save", "POST", "https://other.test", token, 403}, {"/auth/callback", "GET", "", "", 303}, {"/.env", "GET", "", "", 403}, {"/healthz", "GET", "", "", 204}} {
		r := httptest.NewRequest(test.method, test.path, nil)
		r.Header.Set("Origin", test.origin)
		if test.session != "" {
			r.AddCookie(&http.Cookie{Name: "__Host-session", Value: test.session})
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != test.code {
			t.Fatal(test.path, w.Code)
		}
	}
	for _, path := range []string{"/demos/0.mp4", "/thumbs/0.webp", "/exercises.webp"} {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		csp := w.Header().Get("Content-Security-Policy")
		if w.Code != http.StatusNotFound ||
			!strings.Contains(csp, "img-src 'self' data: https://i.ytimg.com/vi/;") ||
			!strings.Contains(csp, "media-src 'none'") || !strings.Contains(csp, "frame-src https://www.youtube-nocookie.com https://player.vimeo.com") {
			t.Fatal(path, w.Code, csp)
		}
	}
}
func TestLocalUI(t *testing.T) {
	if os.Getenv("TEST_UI") != "yes" {
		t.Skip()
	}
	a, _, token := fixture(t)
	h := a.handler()
	static := http.FileServer(http.Dir("dist"))
	s := http.Server{Addr: "127.0.0.1:8799", Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/__stop" {
			go sShutdown()
			return
		}
		if strings.HasPrefix(r.URL.Path, "/api/") {
			r.AddCookie(&http.Cookie{Name: "__Host-session", Value: token})
			h.ServeHTTP(w, r)
			return
		}
		static.ServeHTTP(w, r)
	})}
	log.Print("test server")
	go func() { <-quit; time.Sleep(time.Second); s.Shutdown(context.Background()) }()
	s.ListenAndServe()
}

var quit = make(chan bool)

func sShutdown() {
	select {
	case quit <- true:
	default:
	}
}
func TestBench(t *testing.T) {
	if os.Getenv("TEST_BENCH") == "" {
		t.Skip()
	}
	a, owner, _ := fixture(t)
	ctx := context.Background()
	var rows []mutation
	raw, _ := os.ReadFile(os.Getenv("TEST_BENCH"))
	if e := json.Unmarshal(raw, &rows); e != nil {
		t.Fatal(e)
	}
	if _, e := a.save(ctx, owner, rows); e != nil {
		t.Fatal(e)
	}
	r := mutation{Kind: "activity", ID: rows[0].ID, Version: 1}
	start := time.Now()
	for i := 0; i < 100; i++ {
		r.Patch = []edit{{[]string{"notes"}, fmt.Sprint(i)}}
		if _, e := a.save(ctx, owner, []mutation{r}); e != nil {
			t.Fatal(e)
		}
		r.Version++
	}
	t.Log("100 individual note writes", time.Since(start))
}

func TestProgressWindow(t *testing.T) {
	a, owner, _ := fixture(t)
	ctx := context.Background()
	for _, d := range []string{"2026-09-01", "2026-10-01", "2026-12-20"} {
		body := obj{"id": d, "date": d, "title": "Run", "kind": "Running", "minutes": float64(20), "status": "done", "exercises": []any{}}
		if _, err := a.save(ctx, owner, []mutation{{ID: d, Kind: "activity", Body: body}}); err != nil {
			t.Fatal(err)
		}
	}
	for i, kind := range []string{"Running", "Yoga", "Strength", "Walking"} {
		id := fmt.Sprintf("mixed-%d", i)
		status := "done"
		if kind == "Walking" {
			status = "planned"
		}
		body := obj{"id": id, "date": "2026-10-01", "title": kind, "kind": kind, "minutes": float64(15), "status": status, "exercises": []any{}}
		if _, err := a.save(ctx, owner, []mutation{{ID: id, Kind: "activity", Body: body}}); err != nil {
			t.Fatal(err)
		}
	}
	data, err := a.stats(ctx, owner, "2026-12-15")
	type totals struct{ Count, Minutes int }
	var result struct {
		Total int
		Days  []struct {
			Day string
			totals
			ByKind map[string]totals
		}
	}
	if err != nil || json.Unmarshal(data, &result) != nil || result.Total != 5 || len(result.Days) != 1 {
		t.Fatal(string(data), err)
	}
	day := result.Days[0]
	if day.Day != "2026-10-01" || day.totals != (totals{4, 65}) || len(day.ByKind) != 3 ||
		day.ByKind["Running"] != (totals{2, 35}) || day.ByKind["Yoga"] != (totals{1, 15}) || day.ByKind["Strength"] != (totals{1, 15}) {
		t.Fatal(string(data))
	}
}

func TestSessionDisplayName(t *testing.T) {
	a, _, token := fixture(t)
	h := a.handler()
	read := func(path, cookie string, status int) string {
		t.Helper()
		r := httptest.NewRequest("GET", path, nil)
		if cookie != "" {
			r.AddCookie(&http.Cookie{Name: "__Host-session", Value: cookie})
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("%s: got %d, want %d", path, w.Code, status)
		}
		return w.Body.String()
	}
	read("/api/me?profile=1", "", 401)
	var key string
	if json.Unmarshal([]byte(read("/api/me", token, 200)), &key) != nil || key == "" {
		t.Fatal("missing original account key")
	}
	for _, name := range []string{"", "Avery Chen"} {
		if name != "" {
			_, err := a.db.Exec(context.Background(), "UPDATE login_sessions SET display_name=$2 WHERE token=$1", digest(token), name)
			if err != nil {
				t.Fatal(err)
			}
		}
		var got map[string]string
		if json.Unmarshal([]byte(read("/api/me?profile=1", token, 200)), &got) != nil || got["name"] != name || got["account"] != key || len(got) != 2 {
			t.Fatal("unexpected session profile")
		}
	}
	_, err := a.db.Exec(context.Background(), "UPDATE login_sessions SET expires=now()-interval '1 minute' WHERE token=$1", digest(token))
	if err != nil {
		t.Fatal(err)
	}
	read("/api/me?profile=1", token, 401)
}

func TestRecoveryPlan(t *testing.T) {
	a, owner, _ := fixture(t)
	ctx := context.Background()
	const day = "2026-12-20"
	var body obj
	if err := json.Unmarshal([]byte(`{"id":"routine","date":"2026-12-20","time":"18:00","title":"Recovery","kind":"Recovery","status":"done","minutes":70,"exercises":[],"recovery":[{"option":"Normatec Legs","minutes":20},{"option":"Normatec Hips","minutes":20},{"option":"Venom Back","minutes":20},{"option":"Cervical Neck Stretcher","minutes":10}]}`), &body); err != nil {
		t.Fatal(err)
	}
	if _, err := a.save(ctx, owner, []mutation{{ID: "routine", Kind: "activity", Body: body}}); err != nil {
		t.Fatal(err)
	}
	data, err := a.stats(ctx, owner, day)
	var result struct {
		Total int
		Days  []struct {
			Minutes int
			ByKind  map[string]struct{ Count, Minutes int }
		}
	}
	if err != nil || json.Unmarshal(data, &result) != nil || result.Total != 1 || len(result.Days) != 1 || result.Days[0].ByKind["Recovery"].Minutes != 70 || result.Days[0].ByKind["Recovery"].Count != 1 {
		t.Fatal(string(data), err)
	}
	for key, value := range (obj{"time": "24:00", "minutes": float64(20), "kind": "Running", "recovery": []any{}}) {
		old := body[key]
		body[key] = value
		if _, _, err := summary("activity", "routine", body); err != invalid {
			t.Errorf("accepted invalid %s", key)
		}
		body[key] = old
	}
}

func TestIndependentRecoveryActivities(t *testing.T) {
	a, owner, _ := fixture(t)
	ctx := context.Background()
	const day = "2026-12-20"
	options := []string{"Sauna", "Steam Room", "Thai Massage"}
	var steps []any
	var changes []mutation
	for i, option := range options {
		steps = append(steps, obj{"option": option, "minutes": float64(10)})
		body := obj{
			"id": option, "title": option, "kind": "Recovery", "option": option,
			"time": fmt.Sprintf("18:%02d", i*10), "minutes": float64(10),
			"date": day, "status": "planned", "exercises": []any{},
		}
		changes = append(changes, mutation{ID: option, Kind: "activity", Body: body})
	}
	template := obj{"id": "routine", "title": "Recovery", "kind": "Recovery", "minutes": float64(30), "exercises": []any{}, "recovery": steps}
	changes = append(changes, mutation{ID: "routine", Kind: "template", Body: template})
	if _, err := a.save(ctx, owner, changes); err != nil {
		t.Fatal(err)
	}
	one := changes[1]
	one.Version = 1
	one.Body["status"] = "done"
	if _, err := a.save(ctx, owner, []mutation{one}); err != nil {
		t.Fatal(err)
	}
	data, err := a.stats(ctx, owner, day)
	var result struct {
		Total int
		Days  []struct {
			ByKind map[string]struct{ Count, Minutes int }
		}
	}
	if err != nil || json.Unmarshal(data, &result) != nil || len(result.Days) != 1 {
		t.Fatal(string(data), err)
	}
	if got := result.Days[0].ByKind["Recovery"]; result.Total != 1 || got.Count != 1 || got.Minutes != 10 {
		t.Fatal(string(data))
	}
	steps[0].(obj)["option"] = "unknown"
	if validPlan(template) {
		t.Fatal("accepted an unknown recovery option in a sequence")
	}
}

func TestSleepLog(t *testing.T) {
	a, owner, _ := fixture(t)
	ctx := context.Background()
	const day = "2026-12-20"
	body := obj{"id": "night", "type": "Sleep", "title": "Sleep", "date": day, "status": "done", "minutes": float64(450), "states": []any{"Restless", "Deep", "Interrupted"}, "text": "Restless · Deep · Interrupted"}
	record := mutation{ID: "night", Kind: "wellness", Body: body}
	if _, err := a.save(ctx, owner, []mutation{record}); err != nil {
		t.Fatal(err)
	}
	data, err := a.list(ctx, owner, url.Values{"kind": {"wellness"}, "from": {day}, "to": {day}})
	var rows []struct{ Body obj }
	if err != nil || json.Unmarshal(data, &rows) != nil || len(rows) != 1 || !validSleep(rows[0].Body) || num(rows[0].Body["minutes"]) != 450 {
		t.Fatal(string(data), err)
	}
	stats, err := a.stats(ctx, owner, day)
	var result struct {
		Total, Streak int
		Days          []obj
	}
	if err != nil || json.Unmarshal(stats, &result) != nil || result.Total != 0 || result.Streak != 0 || len(result.Days) != 0 {
		t.Fatal(string(stats), err)
	}
	for _, bad := range []obj{{"states": []any{}}, {"states": []any{"Light", "Deep"}}, {"states": []any{"REM"}}, {"states": []any{"Restful", "Restless"}}, {"states": []any{"Interrupted", "Interrupted"}}, {"minutes": float64(0)}, {"minutes": float64(1441)}, {"minutes": float64(7.5)}, {"status": "planned"}} {
		for key, value := range bad {
			before := body[key]
			body[key] = value
			if _, _, err := summary("wellness", "night", body); err != invalid {
				t.Errorf("accepted invalid %s %v", key, value)
			}
			body[key] = before
		}
	}
}

func TestCategoryRestProfile(t *testing.T) {
	b := obj{"name": "Test", "goal": 3.0, "unit": "kg", "rest": []any{}, "custom": []any{}}
	if _, _, err := summary("profile", "me", b); err != nil {
		t.Fatal("legacy profile rejected", err)
	}
	day := "2026-06-01"
	b["restByCategory"] = obj{"Strength": []any{day}, "Cardio": []any{day}}
	if _, _, err := summary("profile", "me", b); err != nil {
		t.Fatal("independent rest days rejected", err)
	}
	for _, bad := range []any{nil, []any{}, obj{"Sleep": []any{day}}, obj{"Strength": day},
		obj{"Cardio": []any{day, day}}, obj{"Strength": []any{"2026-02-30"}}} {
		b["restByCategory"] = bad
		if _, _, err := summary("profile", "me", b); err == nil {
			t.Fatal("invalid rest data accepted", bad)
		}
	}
}
