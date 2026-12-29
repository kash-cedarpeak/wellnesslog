package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/url"
	"testing"
)

func testRegimen(amount string) obj {
	return obj{"name": "Athlete", "unit": "kg", "goal": float64(3), "rest": []any{}, "custom": []any{},
		"daily": obj{"start": "2026-01-02", "repeat": "Daily", "groups": []any{
			obj{"title": "Morning", "time": "07:00", "notes": "private template", "items": []any{obj{"name": "Sample", "amount": amount}}}}}}
}

func TestRegimenHistory(t *testing.T) {
	a, owner, _ := fixture(t)
	ctx := context.Background()
	read := func(o, k string) []byte {
		t.Helper()
		b, e := a.list(ctx, o, url.Values{"kind": {k}})
		if e != nil {
			t.Fatal(e)
		}
		return b
	}
	saved := func(o string, v int64, p obj) {
		t.Helper()
		if _, e := a.save(ctx, o, []mutation{{Kind: "profile", ID: "me", Version: v, Body: p}}); e != nil {
			t.Fatal(e)
		}
	}
	saved(owner, 0, testRegimen("first"))
	saved(owner, 1, testRegimen("second"))
	saved(owner, 2, testRegimen("second"))
	// Simulate a pre-upgrade account with retained profile before-images only.
	if _, err := a.db.Exec(ctx, "DELETE FROM entries WHERE owner=$1 AND kind='regimen'", owner); err != nil {
		t.Fatal(err)
	}
	first := read(owner, "supplements")
	if bytes.Count(first, []byte(`"plan"`)) != 2 || bytes.Contains(first, []byte("private")) || !bytes.Contains(first, []byte("first")) {
		t.Fatalf("legacy history: %s", first)
	}
	if _, e := a.save(ctx, owner, []mutation{{Kind: "profile", ID: "me", Version: 3, Body: testRegimen("rollback")}, {Kind: "bad", ID: "fail"}}); e != invalid {
		t.Fatal(e)
	}
	if !bytes.Equal(first, read(owner, "supplements")) {
		t.Fatal("rolled back changes visible")
	}
	for v := int64(3); v < 36; v++ {
		saved(owner, v, testRegimen("third"))
	}
	paused := testRegimen("third")
	paused["daily"].(obj)["repeat"] = "Paused"
	saved(owner, 36, paused)
	if _, e := a.save(ctx, owner, []mutation{
		{Kind: "wellness", ID: "s", Body: obj{"id": "s", "type": "Supplement", "text": "Sample", "date": "2026-01-01", "items": []any{obj{"name": "Sample", "skipped": true}}}},
		{Kind: "wellness", ID: "j", Body: obj{"id": "j", "type": "Journal", "text": "private", "date": "2026-01-01"}},
	}); e != nil {
		t.Fatal(e)
	}
	got := read(owner, "supplements")
	if bytes.Contains(got, []byte("private")) || !bytes.Contains(got, []byte("skipped")) || !bytes.Contains(got, []byte("first")) || bytes.Count(got, []byte(`"plan"`)) != 4 {
		t.Fatalf("history: %s", got)
	}
	_, other, _ := fixture(t)
	if string(read(other, "supplements")) != "[]" {
		t.Fatal("cross-owner history")
	}
	var exported []mutation
	if e := json.Unmarshal(read(owner, "export"), &exported); e != nil {
		t.Fatal(e)
	}
	for _, m := range exported {
		if m.Kind == "regimen" {
			paused["regimenHistory"] = m.Body["plans"]
		}
	}
	saved(other, 0, paused)
	if bytes.Count(read(other, "supplements"), []byte(`"plan"`)) != 4 {
		t.Fatal("restore lost or duplicated history")
	}
	if bytes.Contains(read(other, "base"), []byte("first")) {
		t.Fatal("archive leaked into profile")
	}
	if _, e := a.save(ctx, owner, []mutation{{Kind: "regimen", ID: "daily", Version: 1, Delete: true}}); e != invalid {
		t.Fatal("direct archive edit", e)
	}
	if _, e := a.save(ctx, owner, []mutation{{Kind: "wellness", ID: "s", Version: 1, Delete: true}}); e != nil {
		t.Fatal(e)
	}
	if bytes.Contains(read(owner, "supplements"), []byte("skipped")) {
		t.Fatal("deleted intake still visible")
	}
}
