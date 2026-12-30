package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestRefinementIsolation(t *testing.T) {
	a, owner, session := fixture(t)
	account := base64.RawURLEncoding.EncodeToString(digest(owner))
	h := a.handler()
	p := photoServiceFor("synthetic")
	review := p.refinements.issue(account, time.Now())
	correction := obj{"dish": "Biryani", "portion": "392 g", "change": "More rice and less chicken", "parts": []mealPart{}}
	input := obj{"consent": true, "review": review, "correction": correction}
	calls := 0
	proposal := `{"mode":"ingredients","note":"Check oil.","parts":[{"name":"White rice","grams":310},{"name":"Chicken breast","grams":82}]}`
	p.httpClient.Transport = photoRoundTrip(func(r *http.Request) (*http.Response, error) {
		calls++
		body, _ := io.ReadAll(r.Body)
		for _, s := range []string{"image_url", "jpeg", review, account, session, owner, "synthetic"} {
			if bytes.Contains(body, []byte(s)) {
				t.Fatal("unexpected request content")
			}
		}
		if !bytes.Contains(body, []byte("More rice and less chicken")) || !bytes.Contains(body, []byte(`"store":false`)) {
			t.Fatal("missing user correction or storage setting")
		}
		b, _ := json.Marshal(obj{"choices": []obj{{"finish_reason": "stop", "message": obj{"content": proposal}}}})
		return &http.Response{StatusCode: 200, Body: io.NopCloser(bytes.NewReader(b))}, nil
	})
	check := func(status int) {
		t.Helper()
		data, _ := json.Marshal(input)
		r := httptest.NewRequest("POST", "/api/nutrition/refine", bytes.NewReader(data))
		r.Header.Set("Origin", a.origin)
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Account", account)
		r.AddCookie(&http.Cookie{Name: "__Host-session", Value: session})
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != status || !strings.Contains(w.Header().Get("Cache-Control"), "no-store") {
			t.Fatalf("response %d want %d", w.Code, status)
		}
		if status == 200 && strings.TrimSpace(w.Body.String()) != proposal {
			t.Fatal("unexpected proposal")
		}
	}
	check(404)
	a.photos = p
	input["consent"] = false
	check(400)
	input["consent"] = true
	input["jpeg"] = "abc"
	check(400)
	delete(input, "jpeg")
	input["review"] = p.refinements.issue("other", time.Now())
	check(410)
	input["review"] = p.refinements.issue(account, time.Now().Add(-31*time.Minute))
	check(410)
	input["review"] = review
	check(200)
	proposal = "bad response"
	check(502)
	proposal = `{"mode":"clarify","note":"How big were the pieces?","parts":[]}`
	check(200)
	check(410)
	if calls != 3 {
		t.Fatal("incorrect provider usage")
	}
	var count int
	if err := a.db.QueryRow(t.Context(), "SELECT count(*) FROM meal_scan_usage WHERE account=$1", account).Scan(&count); err != nil || count != 0 {
		t.Fatal("text used a photo scan")
	}
}

func TestConcurrentReviewBudget(t *testing.T) {
	var p refinementPool
	now := time.Now()
	key := p.issue("account", now)
	ch := make(chan bool, 20)
	for range 20 {
		go func() { ch <- p.take(key, "account", now) }()
	}
	n := 0
	for range 20 {
		if <-ch {
			n++
		}
	}
	if n != 3 {
		t.Fatalf("allowed %d requests", n)
	}
}

func TestRejectUnsafeEstimates(t *testing.T) {
	for _, s := range []string{
		`{"mode":"ingredients","note":"Estimate","parts":[]}`,
		`{"mode":"clarify","note":"Unknown","parts":[{"name":"rice","grams":100}]}`,
		`{"mode":"add","note":"Estimate","parts":[{"name":"rice","grams":-1}]}`,
		`{"mode":"ingredients","note":"Estimate","parts":[{"name":"rice","grams":100,"calories":1}]}`,
		`{"mode":"ingredients","note":"Estimate","parts":[{"name":"rice","grams":100},{"name":"Rice","grams":20}]}`,
		`{"mode":"replace","note":"Estimate","parts":[{"name":"rice","grams":6000}]}`,
		`{"mode":"delete","note":"Estimate","parts":[{"name":"rice","grams":20}]}`,
	} {
		if _, err := parseCorrection(s); err == nil {
			t.Fatal("invalid proposal accepted")
		}
	}
}
