package main

import (
	"bytes"
	"context"
	"net/url"
	"testing"
)

func TestUpgradeKeepsOwnerExportsSeparate(t *testing.T) {
	a, alice, _ := fixture(t)
	_, bob, _ := fixture(t)
	ctx := context.Background()
	export := func(owner string) []byte {
		t.Helper()
		data, err := a.list(ctx, owner, url.Values{"kind": {"export"}})
		if err != nil {
			t.Fatal(err)
		}
		return data
	}
	note := func(text string) mutation {
		return mutation{Kind: "wellness", ID: "same-id", Body: obj{
			"id": "same-id", "type": "Journal", "date": "2026-01-01", "text": text,
		}}
	}
	for owner, label := range map[string]string{alice: "alpha-only", bob: "bravo-only"} {
		if _, err := a.save(ctx, owner, []mutation{note(label)}); err != nil {
			t.Fatal(err)
		}
	}

	beforeA, beforeB := export(alice), export(bob)
	if !bytes.Contains(beforeA, []byte("alpha-only")) || bytes.Contains(beforeA, []byte("bravo-only")) ||
		!bytes.Contains(beforeB, []byte("bravo-only")) || bytes.Contains(beforeB, []byte("alpha-only")) {
		t.Fatal("owners with the same record ID must only see their own entry")
	}
	schema, err := files.ReadFile("schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 2; i++ {
		if _, err := a.db.Exec(ctx, string(schema)); err != nil {
			t.Fatal(err)
		}
		if !bytes.Equal(beforeA, export(alice)) || !bytes.Equal(beforeB, export(bob)) {
			t.Fatal("schema rerun changed an owner's export")
		}
	}
	// A stale update after a valid insert must roll back the whole batch.
	insert := note("uncommitted")
	insert.ID, insert.Body["id"] = "second", "second"
	if _, err := a.save(ctx, alice, []mutation{insert, note("stale")}); err != conflict {
		t.Fatalf("expected a conflict, got %v", err)
	}
	if !bytes.Equal(beforeA, export(alice)) || !bytes.Equal(beforeB, export(bob)) {
		t.Fatal("failed batch changed an owner's export")
	}
}
