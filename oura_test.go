package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"golang.org/x/oauth2"
)

type fakeOura func(*http.Request) (int, string)

func (f fakeOura) RoundTrip(r *http.Request) (*http.Response, error) {
	status, body := f(r)
	return &http.Response{StatusCode: status, Header: http.Header{"Content-Type": {"application/json"}}, Body: io.NopCloser(strings.NewReader(body)), Request: r}, nil
}

func pilotKey(owner string) string {
	return base64.RawURLEncoding.EncodeToString(digest(owner))
}

func TestOuraFlow(t *testing.T) {
	p := newOuraPilot("https://example.org", pilotKey("one"), "client", "secret")
	begin := func() url.Values {
		u, err := url.Parse(p.start("browser"))
		if err != nil || u.Scheme != "https" || u.Host != "developer.ouraring.com" || u.Query().Get("state") == "" {
			t.Fatal("authorization")
		}
		return url.Values{"state": {u.Query().Get("state")}, "code": {"once"}}
	}
	stale := begin()
	q := begin()
	if p.accept("browser", stale) || p.accept("other", q) || p.take("browser") != nil || !p.accept("browser", q) || p.accept("browser", q) || p.take("other") != nil || p.take("browser") == nil || p.take("browser") != nil {
		t.Fatal("state, session binding or single use")
	}
	q = begin()
	q.Set("error", "access_denied")
	if p.accept("browser", q) || p.pending != nil {
		t.Fatal("denied access")
	}
	q = begin()
	p.clear("browser")
	if p.accept("browser", q) {
		t.Fatal("logout")
	}
	q = begin()
	p.mu.Lock()
	p.expire(p.pending, -time.Second)
	p.mu.Unlock()
	if p.accept("browser", q) {
		t.Fatal("expired state")
	}
	q = begin()
	if !p.accept("browser", q) {
		t.Fatal("accept")
	}
	p.client.Transport = fakeOura(func(*http.Request) (int, string) { return 400, `{"error":"private-provider-detail"}` })
	w := httptest.NewRecorder()
	p.serve(w, httptest.NewRequest("POST", "/api/oura/preview", nil), "browser")
	if strings.TrimSpace(w.Body.String()) != `{"problem":"exchange"}` {
		t.Fatal("raw exchange error")
	}
}

func TestOuraAccountAndPreview(t *testing.T) {
	a, owner, session := fixture(t)
	h := a.handler()
	key := pilotKey(owner)
	call := func(method, path, cookie, account, origin string, want int) *httptest.ResponseRecorder {
		t.Helper()
		r := httptest.NewRequest(method, path, nil)
		if cookie != "" {
			r.AddCookie(&http.Cookie{Name: "__Host-session", Value: cookie})
		}
		r.Header.Set("Origin", origin)
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Account", account)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != want || !strings.Contains(w.Header().Get("Cache-Control"), "no-store") {
			t.Fatalf("%s got %d", r.URL.Path, w.Code)
		}
		return w
	}
	const start = "/api/oura/start"
	const preview = "/api/oura/preview"
	const profile = "/api/me?profile=1"
	call("POST", start, session, key, a.origin, 404)
	a.oura = newOuraPilot(a.origin, pilotKey("different"), "client", "secret")
	call("POST", preview, session, key, a.origin, 404)
	if strings.Contains(call("GET", profile, session, key, a.origin, 200).Body.String(), "oura") {
		t.Fatal("visible to wrong user")
	}
	a.oura = newOuraPilot(a.origin, key, "client", "secret")
	call("POST", start, "", key, a.origin, 401)
	call("POST", start, session, "other", a.origin, 403)
	call("POST", preview, session, key, "https://other.test", 403)
	if !strings.Contains(call("GET", profile, session, key, a.origin, 200).Body.String(), `"oura":true`) {
		t.Fatal("not enabled")
	}
	var auth struct{ URL string }
	if err := json.Unmarshal(call("POST", start, session, key, a.origin, 200).Body.Bytes(), &auth); err != nil {
		t.Fatal(err)
	}
	u, _ := url.Parse(auth.URL)
	q := u.Query()
	const redirect = "/auth/oura/callback"
	if q.Get("scope") != "daily heartrate workout tag session spo2 stress heart_health" || q.Get("redirect_uri") != a.origin+redirect || q.Get("code_challenge_method") != "S256" || strings.Contains(auth.URL, "secret") {
		t.Fatal("authorization request")
	}
	link := redirect + "?code=sensitive&state=" + url.QueryEscape(q.Get("state"))
	for _, tc := range []struct{ cookie, location string }{{"other", "/#oura-cancelled"}, {session, "/#oura-preview"}, {session, "/#oura-cancelled"}} {
		w := call("GET", link, tc.cookie, "", "", 303)
		if w.Header().Get("Location") != tc.location || w.Header().Get("Referrer-Policy") != "no-referrer" || strings.Contains(w.Body.String(), "sensitive") {
			t.Fatal("redirect")
		}
	}
	a.oura.client.Transport = ouraTransport{fakeOura(func(r *http.Request) (int, string) {
		if r.URL.Scheme != "https" || r.URL.Host != "api.ouraring.com" || r.Header.Get("Accept") != "application/json" {
			t.Error("untrusted destination")
		}
		if r.URL.Path == "/oauth/token" {
			id, secret, ok := r.BasicAuth()
			if !ok || id != "client" || secret != "secret" || r.Method != "POST" || r.FormValue("code") != "sensitive" || oauth2.S256ChallengeFromVerifier(r.FormValue("code_verifier")) != q.Get("code_challenge") {
				t.Error("token request")
			}
			return 200, `{"access_token":"test-access","token_type":"bearer","refresh_token":"test-refresh","expires_in":3600,"scope":"extapi:daily extapi:heartrate extapi:workout extapi:tag extapi:session extapi:spo2Daily extapi:stress extapi:heart_health"}`
		}
		if r.Header.Get("Authorization") != "Bearer test-access" || r.Method != "GET" || !strings.HasPrefix(r.URL.Path, "/v2/usercollection/") || r.URL.Query().Get("fields") == "" {
			t.Error("collection request")
		}
		day := time.Now().UTC().Format(time.DateOnly)
		if strings.HasSuffix(r.URL.Path, "/heartrate") && r.URL.Query().Get("latest") != "true" {
			t.Error("heart rate query")
		}
		return 200, fmt.Sprintf(`{"data":[{"day":%[1]q,"start_day":%[1]q,"timestamp":"%[1]sT01:00:00Z","bpm":68,"type":"long_sleep","total_sleep_duration":26400,"spo2_percentage":{"average":98.2},"comment":"sensitive","id":"identifier","tag":"private-tag","other_metric":1234}]}`, day)
	})}
	raw := call("POST", preview, session, key, a.origin, 200).Body.String()
	for _, bad := range []string{"sensitive", "identifier", "private-tag", "other_metric", "test-access", "test-refresh", "secret"} {
		if strings.Contains(raw, bad) {
			t.Error("unselected field or credential")
		}
	}
	var data struct{ Checks []ouraCheck }
	if err := json.Unmarshal([]byte(raw), &data); err != nil || len(data.Checks) != 8 {
		t.Fatalf("scope report %v", err)
	}
	routes := []string{}
	for _, check := range data.Checks {
		for _, r := range check.Results {
			if r.Count != 1 || r.Status != "ok" {
				t.Fatalf("%s: %s", r.Route, r.Status)
			}
			routes = append(routes, r.Route)
		}
	}
	if strings.Join(routes, ",") != "daily_sleep,sleep,daily_activity,daily_readiness,heartrate,workout,enhanced_tag,tag,session,daily_spo2,daily_stress,daily_cardiovascular_age,vO2_max" || !strings.Contains(raw, `"spo2_percentage":98.2`) || !strings.Contains(raw, `"total_sleep_duration":26400`) {
		t.Fatal("summary", routes)
	}
	if !strings.Contains(call("POST", preview, session, key, a.origin, 200).Body.String(), "expired") {
		t.Fatal("replay")
	}
	if rows, err := a.list(context.Background(), owner, url.Values{"kind": {"export"}}); err != nil || string(rows) != "[]" {
		t.Fatal("unexpected journal change")
	}
	a.oura.start(session)
	call("POST", "/api/logout", session, key, a.origin, 200)
	if a.oura.pending != nil {
		t.Fatal("pending after logout")
	}
}

func TestOuraReturnedScopeNames(t *testing.T) {
	p := newOuraPilot("https://example.org", pilotKey("one"), "client", "secret")
	now := time.Date(2026, 5, 16, 0, 0, 0, 0, time.UTC)
	for _, tc := range []struct{ name, grant, allowed string }{
		{"prefixed", "extapi:daily extapi:heartrate extapi:workout extapi:tag extapi:session extapi:spo2 extapi:stress extapi:heart_health", "daily heartrate workout tag session spo2 stress heart_health"},
		{"partial", "extapi:daily,heartrate extapi:spo2Daily extapi:daily", "daily heartrate spo2"},
		{"unprefixed alias", "spo2Daily", "spo2"},
		{"exact matches only", "other:daily extapi:extapi:daily extapi:workoutExtra extapi:personal extapi:email", ""},
		{"omitted", "", "daily heartrate workout tag session spo2 stress heart_health"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			p.client.Transport = fakeOura(func(r *http.Request) (int, string) {
				return 200, `{"data":[]}`
			})
			checks := p.preview(t.Context(), "token", tc.grant, now)["checks"].([]ouraCheck)
			var queried []string
			for _, c := range checks {
				if len(c.Results) > 0 {
					queried = append(queried, c.Scope)
				}
			}
			if got := strings.Join(queried, " "); got != tc.allowed {
				t.Fatalf("queried %q, want %q", got, tc.allowed)
			}
		})
	}
}

func TestOuraSelectionAndErrors(t *testing.T) {
	p := newOuraPilot("https://example.org", pilotKey("one"), "client", "secret")
	now := time.Date(2026, 5, 16, 0, 0, 0, 0, time.UTC)
	p.client.Transport = fakeOura(func(r *http.Request) (int, string) {
		q := r.URL.Query()
		if q.Get("start_date") != "2026-05-10" || q.Get("end_date") != "2026-05-17" {
			t.Error("wrong date window")
		}
		switch strings.TrimPrefix(r.URL.Path, "/v2/usercollection/") {
		case "daily_sleep":
			return 200, `{"data":[]}`
		case "sleep":
			return 403, ""
		case "daily_activity":
			return 401, ""
		case "daily_readiness":
			return 429, ""
		case "workout":
			if q.Get("next_token") == "next" {
				return 200, `{"data":[{"day":"2026-05-16"},{"day":"2026-05-17"}]}`
			}
			return 200, `{"data":[{"day":"2026-05-09"},{"day":"2026-05-10"}],"next_token":"next"}`
		case "session":
			return 200, `{"data":[],"next_token":"repeat"}`
		case "enhanced_tag":
			return 422, ""
		case "tag":
			return 200, `{"unexpected":[]}`
		default:
			t.Error("ungranted scope requested")
			return 500, ""
		}
	})
	checks := p.preview(context.Background(), "token", "daily workout tag session", now)["checks"].([]ouraCheck)
	want := []string{"empty", "forbidden", "unauthorized", "limited", "ok", "unsupported", "unavailable", "partial"}
	var got []string
	for _, c := range checks {
		for _, r := range c.Results {
			got = append(got, r.Status)
		}
	}
	if fmt.Sprint(got) != fmt.Sprint(want) || checks[1].Results != nil || checks[2].Results[0].Count != 2 {
		t.Fatal(got)
	}
}
