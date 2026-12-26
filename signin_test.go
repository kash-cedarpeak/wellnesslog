package main

import (
	"context"
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPrivateEntry(t *testing.T) {
	a := &app{origin: "https://journal.example.org"}
	h := a.handler()
	visit := func(path, token string, status int) string {
		t.Helper()
		r := httptest.NewRequest("GET", path, nil)
		if token != "" {
			r.AddCookie(&http.Cookie{Name: "__Host-session", Value: token})
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != status || w.Header().Get("X-Robots-Tag") != "noindex" {
			t.Fatalf("%s: status %d, indexing %q", path, w.Code, w.Header().Get("X-Robots-Tag"))
		}
		if status == 200 && w.Header().Get("Cache-Control") != "private,no-store" {
			t.Fatalf("%s can be cached", path)
		}
		return w.Body.String()
	}
	for _, path := range []string{"/", "/signin", "/signin?failed=1&code=private-test"} {
		html := visit(path, "", 200)
		if !strings.Contains(html, `href="/auth/google"`) || !strings.Contains(html, "Continue with Google") || strings.Contains(html, "private-test") || strings.Contains(html, "wellnesslog.fit") || strings.Contains(html, "og:") {
			t.Errorf("unexpected sign-in screen at %s", path)
		}
	}
	if body := visit("/", "untrusted", 200); !strings.Contains(body, `id="app"`) || strings.Contains(body, "Continue with Google") {
		t.Error("missing empty journal shell")
	}
	if !strings.Contains(visit("/signin", "expired", 200), "Continue with Google") {
		t.Error("expired sessions must be able to sign in again")
	}
	if !strings.Contains(visit("/robots.txt", "", 200), "Disallow: /") {
		t.Error("missing crawler exclusion")
	}
	for _, path := range []string{"/tour", "/guide", "/privacy", "/terms", "/legal", "/contact", "/request-access", "/signup", "/public-pages.json", "/sitemap.xml", "/wellnesslog-share.jpg", "/tour/cardio.webp", "/.well-known/security.txt"} {
		visit(path, "", 404)
	}
	for _, path := range []string{"/favicon.ico", "/favicon.svg", "/apple-touch-icon.png", "/logo.svg"} {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if w.Code != 200 || !strings.HasPrefix(w.Header().Get("Content-Type"), "image/") || w.Body.Len() == 0 {
			t.Errorf("missing image %s", path)
		}
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest("GET", "/auth/callback?state=request:old", nil))
	if w.Code != 303 || w.Header().Get("Location") != "/signin?failed=1" {
		t.Fatal("invalid callback must return to sign-in")
	}
}

func TestRetiredForms(t *testing.T) {
	a, owner, token := fixture(t)
	h := a.handler()
	for _, test := range []struct{ method, path string }{{"GET", "/api/public"}, {"POST", "/auth/request"}, {"POST", "/api/contact"}} {
		r := httptest.NewRequest(test.method, test.path, nil)
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("Origin", a.origin)
		r.Header.Set("X-Account", base64.RawURLEncoding.EncodeToString(digest(owner)))
		r.AddCookie(&http.Cookie{Name: "__Host-session", Value: token})
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != 404 && w.Code != 405 {
			t.Errorf("%s %s: got %d", test.method, test.path, w.Code)
		}
	}
	ctx := context.Background()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, expireLegacyForms); err != nil {
		t.Fatal(err)
	}
	_, err = tx.Exec(ctx, `CREATE TEMP TABLE beta_requests(requested_at timestamptz);
 CREATE TEMP TABLE contact_messages(received_at timestamptz);
 INSERT INTO beta_requests VALUES (now()),(now()-interval '31 days');
 INSERT INTO contact_messages SELECT requested_at FROM beta_requests;`)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(ctx, expireLegacyForms); err != nil {
		t.Fatal(err)
	}
	var ok bool
	if err := tx.QueryRow(ctx, `SELECT (SELECT count(*)=1 AND min(requested_at)=now() FROM beta_requests)
 AND (SELECT count(*)=1 AND min(received_at)=now() FROM contact_messages)`).Scan(&ok); err != nil || !ok {
		t.Fatalf("legacy retention: %v, %v", ok, err)
	}
}

func TestSignupPolicy(t *testing.T) {
	const list, open = "GOOGLE_ALLOWED_EMAILS", "GOOGLE_OPEN_SIGNUP"
	for _, tc := range []struct {
		name                string
		env                 map[string]string
		restricted, invalid bool
	}{
		{"existing open installation", nil, false, false},
		{"explicit open", map[string]string{open: "true"}, false, false},
		{"restricted", map[string]string{list: "owner@example.org"}, true, false},
		{"empty", map[string]string{list: ""}, false, true},
		{"unknown mode", map[string]string{open: "false"}, false, true},
		{"conflict", map[string]string{open: "true", list: "owner@example.org"}, false, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			emails, err := signupPolicy(func(k string) (string, bool) { v, ok := tc.env[k]; return v, ok })
			if (err != nil) != tc.invalid || (emails != nil) != tc.restricted {
				t.Fatal("unexpected signup policy")
			}
		})
	}
}
