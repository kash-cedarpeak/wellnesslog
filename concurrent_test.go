package main

import (
	"context"
	"testing"
	"time"
)

// Two open editors can both try to create a row or replace the same revision.
// Check both the response and the committed journal and undo history.
func TestConcurrentJournalSaves(t *testing.T) {
	a, owner, _ := fixture(t)
	ctx, cancel := context.WithTimeout(t.Context(), 20*time.Second)
	defer cancel()

	for version := range 2 {
		type result struct {
			text string
			err  error
		}
		start := make(chan struct{})
		done := make(chan result, 2)
		for _, editor := range []string{"left", "right"} {
			go func() {
				text := editor + "-new"
				if version == 1 {
					text = editor + "-updated"
				}
				edit := mutation{Kind: "wellness", ID: "note", Version: int64(version), Body: obj{
					"id": "note", "date": "2026-01-01", "type": "Journal", "text": text,
				}}
				<-start
				_, err := a.save(ctx, owner, []mutation{edit})
				done <- result{text, err}
			}()
		}
		close(start)
		saved, stale := <-done, <-done
		if saved.err != nil {
			saved, stale = stale, saved
		}
		if saved.err != nil || stale.err != conflict {
			t.Fatalf("version %d: want one save and one conflict, got %v and %v", version, saved.err, stale.err)
		}

		var text string
		var revision, changes int
		err := a.db.QueryRow(ctx, `SELECT body->>'text', version,
			(SELECT count(*) FROM changes WHERE owner=$1 AND kind='wellness' AND id='note')
			FROM entries WHERE owner=$1 AND kind='wellness' AND id='note'`, owner).Scan(&text, &revision, &changes)
		if err != nil {
			t.Fatal(err)
		}
		if text != saved.text || revision != version+1 || changes != revision {
			t.Fatalf("winner %q, stored %q at version %d with %d changes", saved.text, text, revision, changes)
		}
	}
}
