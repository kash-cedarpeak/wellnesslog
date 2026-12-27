package main

import (
	"bytes"
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/jackc/pgx/v5"
)

func TestOuraKeyLifecycle(t *testing.T) {
	ctx := t.Context()
	dir := t.TempDir()
	t.Setenv("OURA_RECOVERY_KEY_DIR", dir)
	if err := os.Chmod(dir, 0755); err != nil {
		t.Fatal(err)
	}
	if _, err := recoveryStore(); err == nil {
		t.Fatal("permissive key directory")
	}
	if err := os.Chmod(dir, 0700); err != nil {
		t.Fatal(err)
	}
	store, err := recoveryStore()
	if err != nil {
		t.Fatal(err)
	}
	id, key, err := store.create(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if raw, err := store.get(ctx, id); err != nil || !bytes.Equal(raw, key) {
		t.Fatal("missing live key")
	}
	for _, invalid := range []string{"../" + id, "", random()} {
		if _, err := store.get(ctx, invalid); !errors.Is(err, errRecovery) {
			t.Fatal("unexpected missing key status")
		}
		if err := store.destroy(ctx, invalid); !errors.Is(err, errRecovery) {
			t.Fatal("unconfirmed retirement")
		}
	}
	if err := store.destroy(ctx, id); err != nil {
		t.Fatal(err)
	}
	if err := store.destroy(ctx, id); err != nil {
		t.Fatal("retry should be safe")
	}
	if _, err := store.get(ctx, id); !errors.Is(err, errErased) {
		t.Fatal("retirement not durable")
	}
	if err := os.Remove(filepath.Join(dir, id)); err != nil {
		t.Fatal(err)
	}
	if _, err := store.get(ctx, id); !errors.Is(err, errRecovery) {
		t.Fatal("lost key treated as intentional deletion")
	}
}

func TestOuraSealedDays(t *testing.T) {
	a, owner, _ := fixture(t)
	ctx := t.Context()
	dir := recoveryDirectory(t.TempDir())
	s := ouraSync{db: a.db, keys: dir}
	var id string
	defer func() {
		a.db.Exec(context.Background(), "DELETE FROM oura_archive WHERE key_id=$1", id)
		a.db.Exec(context.Background(), "DELETE FROM oura_connections WHERE account=$1", owner)
	}()
	if _, err := a.db.Exec(ctx, "INSERT INTO oura_connections(account,credentials) VALUES($1,'excluded')", owner); err != nil {
		t.Fatal(err)
	}
	if _, err := a.db.Exec(ctx, `INSERT INTO oura_metrics(account,day,scope,collection,samples)
 VALUES($1,'2023-05-01','heartrate','heartrate','[{"values":{"bpm":62}}]')`, owner); err != nil {
		t.Fatal(err)
	}
	if err := s.maintain(ctx, owner); err != nil {
		t.Fatal(err)
	}
	var slot, blob []byte
	if err := a.db.QueryRow(ctx, `SELECT recovery_id,slot,sealed FROM oura_connections c JOIN oura_archive a
 ON c.recovery_id=a.key_id WHERE c.account=$1`, owner).Scan(&id, &slot, &blob); err != nil {
		t.Fatal(err)
	}
	key, err := dir.get(ctx, id)
	if err != nil {
		t.Fatal(err)
	}
	k, err := newArchiveKey(id, key)
	if err != nil {
		t.Fatal(err)
	}
	d, err := k.readDay(slot, blob)
	if err != nil || d.Account != owner || d.Day != "2023-05-01" || len(d.Metrics) != 1 || d.Sleep != nil {
		t.Fatal("wrong day")
	}
	if bytes.Contains(blob, []byte("heartrate")) || bytes.Contains(blob, []byte(owner)) {
		t.Fatal("plain archive")
	}
	if _, err = k.readDay(k.slot("2023-05-02"), blob); err == nil {
		t.Fatal("accepted swapped day")
	}
	blob[len(blob)-1] ^= 1
	if _, err = k.readDay(slot, blob); err == nil {
		t.Fatal("accepted modified day")
	}
	if err = restoreOura(ctx, a.db, dir); err == nil {
		t.Fatal("restore overwrote live records")
	}
	err = pgx.BeginFunc(ctx, a.db, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, "DELETE FROM oura_metrics WHERE account=$1", owner); err != nil {
			return err
		}
		return s.protect(ctx, tx, owner, "2023-05-01", "2023-05-01")
	})
	if err != nil {
		t.Fatal(err)
	}
	var exists bool
	if err = a.db.QueryRow(ctx, "SELECT EXISTS(SELECT FROM oura_archive WHERE key_id=$1)", id).Scan(&exists); err != nil || exists {
		t.Fatal("removed day survived in next archive")
	}
}
