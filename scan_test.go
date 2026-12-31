package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/jpeg"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type photoRoundTrip func(*http.Request) (*http.Response, error)

func (f photoRoundTrip) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestPhotoGate(t *testing.T) {
	a, owner, session := fixture(t)
	h := a.handler()
	account := base64.RawURLEncoding.EncodeToString(digest(owner))
	call := func(user, token, origin string, body obj, status int) string {
		t.Helper()
		b, _ := json.Marshal(body)
		method, path := "POST", "/api/nutrition/scan"
		if body == nil {
			method, path = "GET", "/api/me?profile=1"
		}
		r := httptest.NewRequest(method, path, bytes.NewReader(b))
		r.Header.Set("Origin", origin)
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Account", user)
		if token != "" {
			r.AddCookie(&http.Cookie{Name: "__Host-session", Value: token})
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if path == "/api/nutrition/scan" && !strings.Contains(w.Header().Get("Cache-Control"), "no-store") {
			t.Fatal("meal photo responses must not be cached")
		}
		if status == 429 && w.Header().Get("X-Meal-Scans-Remaining") != "0" {
			t.Fatal("missing daily limit indicator")
		}
		if w.Code != status {
			t.Fatalf("status %d want %d", w.Code, status)
		}
		return strings.TrimSpace(w.Body.String())
	}
	if photoServiceFor("  ") != nil || strings.Contains(call(account, session, a.origin, nil, 200), "mealScan") {
		t.Fatal("unexpected scanner")
	}
	var img bytes.Buffer
	if err := jpeg.Encode(&img, image.NewRGBA(image.Rect(0, 0, 90, 90)), nil); err != nil {
		t.Fatal(err)
	}
	img.WriteString("metadata")
	body := obj{"jpeg": img.Bytes(), "hint": "Migas", "consent": true}
	call(account, session, a.origin, body, 404)
	p := photoServiceFor("synthetic")
	a.photos = p
	if !strings.Contains(call(account, session, a.origin, nil, 200), `"mealScan":true`) {
		t.Fatal("missing capability")
	}
	calls := 0
	answer := `{"foods":[{"name":"Migas","grams":null,"cups":1,"uncertain":false}]}`
	p.httpClient.Transport = photoRoundTrip(func(req *http.Request) (*http.Response, error) {
		calls++
		if req.URL.String() != "https://api.openai.com/v1/chat/completions" || req.Header.Get("Authorization") != "Bearer synthetic" || req.Header.Get("Cookie") != "" || req.Header.Get("X-Account") != "" {
			t.Fatal("unexpected request")
		}
		b, _ := io.ReadAll(req.Body)
		for _, value := range []string{session, account, owner, "synthetic"} {
			if bytes.Contains(b, []byte(value)) {
				t.Fatal("identity leak")
			}
		}
		var payload struct {
			Store    *bool
			Messages []struct{ Content json.RawMessage }
		}
		if json.Unmarshal(b, &payload) != nil || payload.Store == nil || *payload.Store || len(payload.Messages) != 2 {
			t.Fatal("storage or prompt")
		}
		var content []struct {
			Text  string
			Image struct{ URL string } `json:"image_url"`
		}
		if json.Unmarshal(payload.Messages[1].Content, &content) != nil || len(content) != 2 || content[0].Text != "Food description: Migas" {
			t.Fatal("unexpected inputs")
		}
		data, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(content[1].Image.URL, "data:image/jpeg;base64,"))
		if err != nil || bytes.Contains(data, []byte("metadata")) {
			t.Fatal("unexpected image metadata")
		}
		if _, err := jpeg.Decode(bytes.NewReader(data)); err != nil {
			t.Fatal(err)
		}
		result, _ := json.Marshal(obj{"choices": []obj{{"finish_reason": "stop", "message": obj{"content": answer}}}})
		return &http.Response{StatusCode: 200, Body: io.NopCloser(bytes.NewReader(result))}, nil
	})
	call(account, "", a.origin, body, 401)
	call("different", session, a.origin, body, 403)
	call(account, session, "https://example.invalid", body, 403)
	for _, bad := range []obj{
		{"jpeg": img.Bytes()}, {"jpeg": []byte("no"), "consent": true}, {"jpeg": img.Bytes(), "consent": true, "notes": "private"},
		{"jpeg": img.Bytes(), "consent": true, "hint": strings.Repeat("a", 161)}, {"jpeg": make([]byte, 2<<20), "consent": true},
	} {
		call(account, session, a.origin, bad, 400)
	}
	if calls != 0 {
		t.Fatal("provider used prematurely")
	}
	var success struct {
		Foods  json.RawMessage
		Review string
	}
	if json.Unmarshal([]byte(call(account, session, a.origin, body, 200)), &success) != nil || success.Review == "" || "{\"foods\":"+string(success.Foods)+"}" != answer {
		t.Fatal("unexpected result")
	}
	answer = "sensitive provider error"
	if strings.Contains(call(account, session, a.origin, body, 502), answer) {
		t.Fatal("provider error leaked")
	}
	answer = `{"foods":[]}`
	for i := 2; i < 10; i++ {
		call(account, session, a.origin, body, 200)
	}
	// Replacing the in-memory scanner must not reset the account's usage.
	a.photos = photoServiceFor("synthetic")
	a.photos.httpClient = p.httpClient
	call(account, session, a.origin, body, 429)
	if calls != 10 {
		t.Fatal("over-limit request reached provider")
	}
	if _, err := a.db.Exec(t.Context(), "update meal_scan_usage set scan_day=scan_day-1 where account=$1", account); err != nil {
		t.Fatal(err)
	}
	call(account, session, a.origin, body, 200)
	var used int
	if err := a.db.QueryRow(t.Context(), "select attempts from meal_scan_usage where account=$1", account).Scan(&used); err != nil || used != 1 {
		t.Fatal("allowance did not reset", err, used)
	}
	var count int
	if err := a.db.QueryRow(t.Context(), "select count(*) from entries where owner=$1", owner).Scan(&count); err != nil || count != 0 {
		t.Fatal("unexpected diary writes", err)
	}
}

func TestConcurrentScanLimit(t *testing.T) {
	a, owner, _ := fixture(t)
	account := base64.RawURLEncoding.EncodeToString(digest(owner))
	type result struct {
		ok  bool
		err error
	}
	done := make(chan result, 20)
	for range 20 {
		go func() {
			ok, err := a.reserveScan(t.Context(), account)
			done <- result{ok, err}
		}()
	}
	count := 0
	for range 20 {
		r := <-done
		if r.err != nil {
			t.Error(r.err)
		}
		if r.ok {
			count++
		}
	}
	if count != 10 {
		t.Fatalf("reserved %d scans, want 10", count)
	}
	if ok, err := a.reserveScan(t.Context(), account+"-other"); err != nil || !ok {
		t.Fatal("different account blocked", err)
	}
}

func TestPlateValidation(t *testing.T) {
	item := `{"name":"soup","grams":100,"cups":null,"uncertain":true}`
	for _, s := range []string{`{"foods":null}`, `{"foods":[]}{}`, `{"foods":[{"name":"soup"}]}`,
		`{"foods":[` + item + `],"calories":88}`, `{"foods":[` + strings.Repeat(item+",", 8) + item + `]}`,
		`{"foods":[` + strings.Replace(item, "100", "-1", 1) + `]}`, `{"foods":[` + strings.Replace(item, "100", "5001", 1) + `]}`} {
		if _, err := parsePlate(s); err == nil {
			t.Error("accepted", s)
		}
	}
	if p, err := parsePlate(`{"foods":[]}`); err != nil || p.Foods == nil {
		t.Fatal("missing empty plate")
	}
}

func TestStructuredPlate(t *testing.T) {
	const dish = `{"name":"Garden scramble","grams":150,"cups":null,"uncertain":false,"equivalent":"scrambled eggs","preparation":"cooked","ingredients":[{"name":"scrambled eggs","grams":120},{"name":"raw spinach","grams":30}],"per100":{"calories":140,"protein":10,"carbs":3,"fat":10,"fiber":1}}`
	read := func(item string) suggestion {
		t.Helper()
		p, err := parsePlate(`{"foods":[` + item + `]}`)
		if err != nil || len(p.Foods) != 1 {
			t.Fatal("discarded recognized dish", err)
		}
		return p.Foods[0]
	}
	f := read(dish)
	if f.Equivalent != "scrambled eggs" || f.Preparation != "cooked" || len(f.Ingredients) != 2 || f.Per100["protein"] != 10 {
		t.Fatal(f)
	}
	for _, bad := range []string{`"calories":5`, `"protein":-1`, `"fiber":4`, `"fiber":null`, `"sodium":12`, `"protein":110`, `"fat":99`} {
		k := strings.Split(bad, ":")[0]
		field := map[string]string{`"calories"`: `"calories":140`, `"protein"`: `"protein":10`, `"fat"`: `"fat":10`}[k]
		if field == "" {
			field = `"fiber":1`
		}
		got := read(strings.Replace(dish, field, bad, 1))
		if got.Per100 != nil || len(got.Ingredients) != 2 {
			t.Errorf("bad fallback %s", bad)
		}
	}
	for _, bad := range []string{strings.Replace(dish, "raw spinach", "scrambled eggs", 1), strings.Replace(dish, "120", "-1", 1)} {
		if got := read(bad); got.Ingredients != nil || got.Per100 == nil {
			t.Error("partial ingredient list accepted")
		}
	}
	if _, err := parsePlate(`{"foods":[` + strings.Replace(dish, `"name":`, `"extra":0,"name":`, 1) + `]}`); err == nil {
		t.Error("unknown field")
	}
}

func TestPrivatePhotoMatches(t *testing.T) {
	rows := []any{obj{"type": "usda", "query": "house special", "id": 2708614.0},
		obj{"type": "food", "query": "snack", "name": "Oats", "portion": "1 cup", "restaurant": "", "barcode": ""},
		obj{"type": "recipe", "query": "dinner", "name": "Soup"}}
	if !validPhotoMatches(rows) {
		t.Fatal("valid references")
	}
	profile := obj{"photoMatches": rows}
	if _, ok := profileCheckpoint(profile)["photoMatches"]; ok || profile["photoMatches"] == nil {
		t.Fatal("preferences in checkpoint")
	}
	for _, bad := range []any{nil, []any{rows[0], rows[0]}, []any{obj{"type": "usda", "query": "food", "id": 0.5}}, []any{obj{"type": "recipe", "query": "x", "name": "Soup", "jpeg": "not allowed"}}, []any{obj{"type": "other", "query": "food", "name": "x"}}} {
		if validPhotoMatches(bad) {
			t.Fatal("bad preference accepted", bad)
		}
	}
}
