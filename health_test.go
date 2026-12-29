package main

import (
	"context"
	"encoding/json"
	"net/url"
	"strings"
	"testing"
)

func healthFixture() obj {
	return obj{"name": "Example", "unit": "kg", "rest": []any{}, "custom": []any{}, "goal": 3.0, "health": obj{
		"family": "Example family note", "birthYear": "1980", "labs": []any{
			obj{"name": "Example", "unit": "mg/L", "date": "2024", "value": "1.00"},
			obj{"name": "Example", "unit": "mg/L", "date": "2024-04", "value": "<2"},
			obj{"name": "Example", "unit": "nmol/L", "date": "2024-04-03", "value": "5", "note": "after lunch"},
		},
	}}
}

func TestHealthValidation(t *testing.T) {
	b := healthFixture()
	if _, _, err := summary("profile", "me", b); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []any{nil, obj{}, obj{"labs": nil}, obj{"labs": []any{}, "unknown": "text"}, obj{"labs": []any{}, "birthYear": "99"}, obj{"labs": []any{}, "conditions": strings.Repeat("a", 4001)}} {
		b["health"] = bad
		if _, _, err := summary("profile", "me", b); err == nil {
			t.Fatal("invalid profile accepted")
		}
	}
	for k, v := range (obj{"date": "2024-02-31", "name": "", "unit": nil, "value": "1.4.2", "note": 42, "extra": "xyz"}) {
		b = healthFixture()
		b["health"].(obj)["labs"].([]any)[0].(obj)[k] = v
		if _, _, err := summary("profile", "me", b); err == nil {
			t.Fatalf("invalid %s accepted", k)
		}
	}
	b = healthFixture()
	labs := b["health"].(obj)["labs"].([]any)
	labs[1] = labs[0]
	if _, _, err := summary("profile", "me", b); err == nil {
		t.Fatal("accepted duplicate")
	}
}

func TestPrivateHealthProfile(t *testing.T) {
	a, owner, _ := fixture(t)
	ctx := context.Background()
	row := mutation{Kind: "profile", ID: "me", Body: healthFixture()}
	for i := 0; i < 20; i++ {
		if _, err := a.save(ctx, owner, []mutation{row}); err != nil {
			t.Fatal(err)
		}
		row.Version++
	}
	if _, err := a.save(ctx, owner, []mutation{{Kind: "profile", ID: "me", Body: healthFixture()}}); err != conflict {
		t.Fatal("missed stale profile", err)
	}
	read := func(user, kind string) []mutation {
		raw, err := a.list(ctx, user, url.Values{"kind": {kind}})
		if err != nil {
			t.Fatal(err)
		}
		var rows []mutation
		if err = json.Unmarshal(raw, &rows); err != nil {
			t.Fatal(err)
		}
		return rows
	}
	if len(read(random(), "base")) != 0 || len(read(random(), "export")) != 0 {
		t.Fatal("profile crossed accounts")
	}
	for _, kind := range []string{"base", "export"} {
		rows := read(owner, kind)
		if len(rows) != 1 || !validHealth(rows[0].Body["health"]) {
			t.Fatal("missing profile", kind)
		}
	}
	delete(row.Body, "health")
	if _, err := a.save(ctx, owner, []mutation{row}); err != nil {
		t.Fatal(err)
	}
	if read(owner, "base")[0].Body["health"] != nil {
		t.Fatal("did not clear health")
	}
	var count int
	err := a.db.QueryRow(ctx, "select count(*) from changes where owner=$1 and (undo->'body' ? 'health' or checkpoint ? 'health')", owner).Scan(&count)
	if err != nil || count > 0 {
		t.Fatal("health in change history", err)
	}
}
