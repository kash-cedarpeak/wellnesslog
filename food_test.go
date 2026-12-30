package main

import (
	"context"
	"encoding/json"
	"net/url"
	"testing"
)

func TestFoodJournal(t *testing.T) {
	a, owner, _ := fixture(t)
	ctx := context.Background()
	day := "2026-06-01"
	food := obj{"name": "Pumpkin seeds", "portion": "1 tbsp", "servings": 0.5, "nutrients": obj{"protein": 2.2}}
	row := mutation{Kind: "food", ID: day, Body: obj{"date": day, "id": day, "items": []any{food}}}
	if _, err := a.save(ctx, owner, []mutation{row}); err != nil {
		t.Fatal(err)
	}
	if _, err := a.save(ctx, owner, []mutation{row}); err != conflict {
		t.Fatal("expected version conflict", err)
	}
	read := func(user, kind, date string) []mutation {
		data, err := a.list(ctx, user, url.Values{"kind": {kind}, "from": {date}, "to": {date}})
		if err != nil {
			t.Fatal(err)
		}
		var rows []mutation
		if err = json.Unmarshal(data, &rows); err != nil {
			t.Fatal(err)
		}
		return rows
	}
	if len(read(random(), "food", day)) != 0 || len(read(owner, "food", "2026-06-02")) != 0 {
		t.Fatal("food returned for another account or date")
	}
	for _, kind := range []string{"food", "export"} {
		rows := read(owner, kind, "")
		if len(rows) != 1 || rows[0].Kind != "food" || rows[0].ID != day {
			t.Fatalf("food missing from %s", kind)
		}
	}
	row.Version = 1
	row.Body["items"] = []any{}
	if _, err := a.save(ctx, owner, []mutation{row}); err != nil {
		t.Fatal(err)
	}
	if rows := read(owner, "food", day); len(rows) != 1 || rows[0].Version != 2 {
		t.Fatal("lost version when clearing the day")
	}
}

func TestInvalidFoodLog(t *testing.T) {
	day := "2026-04-03"
	food := obj{"name": "Test", "portion": "1", "servings": 1.0, "nutrients": obj{"fat": 0.3}}
	body := obj{"id": day, "date": day, "items": []any{food}}
	for key, value := range (obj{"name": "", "portion": false, "servings": 0.0, "nutrients": obj{"iron": -1.0}}) {
		old := food[key]
		food[key] = value
		if _, _, err := summary("food", day, body); err == nil {
			t.Errorf("accepted invalid %s", key)
		}
		food[key] = old
	}
	body["date"] = "2026-04-04"
	if _, _, err := summary("food", day, body); err == nil {
		t.Error("accepted date mismatch")
	}
}

func TestMealAndSavedFoodFields(t *testing.T) {
	item := obj{"name": "Sardines", "portion": "1 tin", "servings": 1.0, "nutrients": obj{"protein": 20.0},
		"meal": "Lunch", "planned": true, "origin": "Open Food Facts", "barcode": "012345678905"}
	log := obj{"date": "2026-06-02", "id": "2026-06-02", "items": []any{item}}
	if !validSavedFoods(log["items"]) || !validFoodLog(log) {
		t.Fatal("valid planned meal rejected")
	}
	for field, bad := range (obj{"planned": 1.0, "meal": "Other", "origin": false, "barcode": "1234567a", "photo": "data"}) {
		previous := item[field]
		item[field] = bad
		if validFoodLog(log) || validSavedFoods(log["items"]) {
			t.Errorf("invalid %s accepted", field)
		}
		if previous == nil {
			delete(item, field)
		} else {
			item[field] = previous
		}
	}
}
