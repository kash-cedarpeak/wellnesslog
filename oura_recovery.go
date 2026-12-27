package main

import (
	"bytes"
	"compress/gzip"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"io"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// A fresh random key per account lifetime. Destruction must be durable
// outside the snapshot, including when a deleted user connects again.
type recoveryKeys interface {
	create(context.Context) (string, []byte, error)
	get(context.Context, string) ([]byte, error)
	destroy(context.Context, string) error
}

var errRecovery = errors.New("Oura recovery unavailable")
var errErased = errors.New("Oura recovery key erased")

type archiveKey struct {
	id    string
	aead  cipher.AEAD
	index []byte
}

func newArchiveKey(id string, raw []byte) (archiveKey, error) {
	if len(raw) != 32 || id == "" {
		return archiveKey{}, errRecovery
	}
	derive := func(label string) []byte {
		h := hmac.New(sha256.New, raw)
		h.Write([]byte("wellnesslog/oura/v1/" + label))
		return h.Sum(nil)
	}
	block, err := aes.NewCipher(derive("data"))
	if err != nil {
		return archiveKey{}, err
	}
	aead, err := cipher.NewGCMWithRandomNonce(block)
	return archiveKey{id, aead, derive("index")}, err
}
func (k archiveKey) slot(day string) []byte {
	h := hmac.New(sha256.New, k.index)
	h.Write([]byte(day))
	return h.Sum(nil)
}
func (k archiveKey) aad(slot []byte) []byte { return append([]byte("oura/v1/"+k.id+"/"), slot...) }

// The projection is deliberately independent of the credentials table.
// Read one day at a time so a long heart-rate history stays bounded.
const recoveryDaySQL = `SELECT json_build_object(
 'account',$1::text,'day',$2::text,
 'sleep',(SELECT json_build_object('periods',periods,'score',score) FROM oura_sleep WHERE account=$1 AND day=$2),
 'metrics',coalesce((SELECT json_agg(json_build_object('scope',scope,'collection',collection,'samples',samples) ORDER BY collection)
 FROM oura_metrics WHERE account=$1 AND day=$2),'[]'))`

type archiveDay struct {
	Account string
	Day     string
	Sleep   *struct {
		Periods json.RawMessage
		Score   *int
	}
	Metrics []struct {
		Scope, Collection string
		Samples           json.RawMessage
	}
}

const maxArchiveDay = 16 << 20

func (k archiveKey) saveDay(ctx context.Context, tx pgx.Tx, account, day string) error {
	var payload []byte
	if err := tx.QueryRow(ctx, recoveryDaySQL, account, day).Scan(&payload); err != nil {
		return err
	}
	if len(payload) > maxArchiveDay {
		return errRecovery
	}
	var compressed bytes.Buffer
	z, _ := gzip.NewWriterLevel(&compressed, gzip.BestSpeed)
	if _, err := z.Write(payload); err != nil {
		return err
	}
	if err := z.Close(); err != nil {
		return err
	}
	slot := k.slot(day)
	blob := k.aead.Seal(nil, nil, compressed.Bytes(), k.aad(slot))
	_, err := tx.Exec(ctx, `INSERT INTO oura_archive(key_id,slot,sealed) VALUES($1,$2,$3)
 ON CONFLICT(key_id,slot) DO UPDATE SET sealed=excluded.sealed`, k.id, slot, blob)
	return err
}

// Backfill the full existing history once. Subsequent syncs replace only
// affected days, committing the plaintext and encrypted copies together.
func (s *ouraSync) protect(ctx context.Context, tx pgx.Tx, account, start, end string) error {
	var id *string
	if err := tx.QueryRow(ctx, "SELECT recovery_id FROM oura_connections WHERE account=$1 AND NOT erasing FOR UPDATE", account).Scan(&id); err != nil {
		return err
	}
	if s.keys == nil {
		if id != nil {
			return errRecovery
		}
		return nil
	}
	var key []byte
	var err error
	if id == nil {
		ref, b, e := s.keys.create(ctx)
		if e != nil {
			return e
		}
		id, key = &ref, b
		if _, err = tx.Exec(ctx, "UPDATE oura_connections SET recovery_id=$2 WHERE account=$1", account, ref); err != nil {
			return err
		}
		start, end = "0001-01-01", "9999-12-31"
	} else {
		key, err = s.keys.get(ctx, *id)
		if err != nil {
			return err
		}
	}
	k, err := newArchiveKey(*id, key)
	if err != nil {
		return err
	}
	rows, err := tx.Query(ctx, `SELECT day FROM oura_sleep WHERE account=$1 AND day BETWEEN $2 AND $3
 UNION SELECT day FROM oura_metrics WHERE account=$1 AND day BETWEEN $2 AND $3`, account, start, end)
	if err != nil {
		return err
	}
	days, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	if start == "0001-01-01" {
		if _, err = tx.Exec(ctx, "DELETE FROM oura_archive WHERE key_id=$1", k.id); err != nil {
			return err
		}
	} else {
		first, _ := time.Parse(time.DateOnly, start)
		last, _ := time.Parse(time.DateOnly, end)
		for t := first; !t.After(last); t = t.AddDate(0, 0, 1) {
			if _, err = tx.Exec(ctx, "DELETE FROM oura_archive WHERE key_id=$1 AND slot=$2", k.id, k.slot(t.Format(time.DateOnly))); err != nil {
				return err
			}
		}
	}
	for _, day := range days {
		if err = k.saveDay(ctx, tx, account, day); err != nil {
			return err
		}
	}
	return nil
}

// Optional offline backfill for existing installations before a first backup.
func protectHistory(ctx context.Context, db *pgxpool.Pool, keys recoveryKeys) error {
	s := ouraSync{db: db, keys: keys}
	rows, err := db.Query(ctx, "SELECT account FROM oura_connections WHERE NOT erasing")
	if err != nil {
		return err
	}
	accounts, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	for _, owner := range accounts {
		if err := pgx.BeginFunc(ctx, db, func(tx pgx.Tx) error { return s.protect(ctx, tx, owner, "0001-01-01", "9999-12-31") }); err != nil {
			return err
		}
	}
	return nil
}

// Also protect previously saved data when Oura is offline or sync is paused.
func (s *ouraSync) maintain(ctx context.Context, account string) error {
	var erasing, needsKey bool
	err := s.db.QueryRow(ctx, "SELECT erasing,recovery_id IS NULL FROM oura_connections WHERE account=$1", account).Scan(&erasing, &needsKey)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if erasing {
		return s.erase(ctx, account)
	}
	if !needsKey || s.keys == nil {
		return nil
	}
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error { return s.protect(ctx, tx, account, "0001-01-01", "9999-12-31") })
}

func (k archiveKey) readDay(slot, sealed []byte) (archiveDay, error) {
	var d archiveDay
	raw, err := k.aead.Open(nil, nil, sealed, k.aad(slot))
	if err != nil {
		return d, errRecovery
	}
	r, err := gzip.NewReader(bytes.NewReader(raw))
	if err != nil {
		return d, errRecovery
	}
	defer r.Close()
	b, err := io.ReadAll(io.LimitReader(r, maxArchiveDay+1))
	if err != nil || len(b) > maxArchiveDay || json.Unmarshal(b, &d) != nil || d.Account == "" || !date(d.Day) || !hmac.Equal(slot, k.slot(d.Day)) {
		return d, errRecovery
	}
	return d, nil
}

// Offline only, against an isolated database after pg_restore. Never replace
// live connections or activate a grant. Refuse unknown keys and partial writes.
func restoreOura(ctx context.Context, db *pgxpool.Pool, keys recoveryKeys) error {
	return pgx.BeginFunc(ctx, db, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, "LOCK oura_connections,oura_sleep,oura_metrics,oura_archive IN ACCESS EXCLUSIVE MODE"); err != nil {
			return err
		}
		var occupied bool
		if err := tx.QueryRow(ctx, "SELECT EXISTS(SELECT FROM oura_connections)").Scan(&occupied); err != nil {
			return err
		}
		if occupied {
			return errors.New("restore Oura only into a clean, isolated database")
		}
		rows, err := tx.Query(ctx, "SELECT DISTINCT key_id FROM oura_archive")
		if err != nil {
			return err
		}
		ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
		if err != nil {
			return err
		}
		for _, id := range ids {
			if keys == nil {
				return errRecovery
			}
			key, err := keys.get(ctx, id)
			if errors.Is(err, errErased) {
				if _, err = tx.Exec(ctx, "DELETE FROM oura_archive WHERE key_id=$1", id); err != nil {
					return err
				}
				continue
			}
			if err != nil {
				return err
			}
			k, err := newArchiveKey(id, key)
			if err != nil {
				return err
			}
			if err = k.restore(ctx, tx); err != nil {
				return err
			}
		}
		return nil
	})
}

func (k archiveKey) restore(ctx context.Context, tx pgx.Tx) error {
	rows, err := tx.Query(ctx, "SELECT slot FROM oura_archive WHERE key_id=$1", k.id)
	if err != nil {
		return err
	}
	slots, err := pgx.CollectRows(rows, pgx.RowTo[[]byte])
	if err != nil {
		return err
	}
	var owner string
	for _, slot := range slots {
		var blob []byte
		if err = tx.QueryRow(ctx, "SELECT sealed FROM oura_archive WHERE key_id=$1 AND slot=$2", k.id, slot).Scan(&blob); err != nil {
			return err
		}
		d, err := k.readDay(slot, blob)
		if err != nil {
			return err
		}
		if owner == "" {
			owner = d.Account
			if _, err = tx.Exec(ctx, "INSERT INTO oura_connections(account,recovery_id,scopes) VALUES($1,$2,'{}')", owner, k.id); err != nil {
				return err
			}
		}
		if owner != d.Account {
			return errRecovery
		}
		if d.Sleep != nil {
			if _, err = tx.Exec(ctx, "INSERT INTO oura_sleep(account,day,periods,score) VALUES($1,$2,$3,$4)", owner, d.Day, d.Sleep.Periods, d.Sleep.Score); err != nil {
				return err
			}
		}
		for _, m := range d.Metrics {
			if _, err = tx.Exec(ctx, "INSERT INTO oura_metrics(account,day,scope,collection,samples) VALUES($1,$2,$3,$4,$5)", owner, d.Day, m.Scope, m.Collection, m.Samples); err != nil {
				return err
			}
		}
	}
	return nil
}

// First make the account inert and remove live data. If the key service is
// unavailable, the remaining row blocks reconnection and the worker retries.
// Success is reported only after key destruction is durable.
func (s *ouraSync) erase(ctx context.Context, account string) error {
	var id *string
	err := pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		err := tx.QueryRow(ctx, `UPDATE oura_connections SET credentials=NULL, erasing=true,scopes='{}',coverage='{}',
    synced=NULL,attempted=NULL,problem='' WHERE account=$1 RETURNING recovery_id`, account).Scan(&id)
		if err != nil {
			return err
		}
		for _, q := range []string{"DELETE FROM oura_sleep WHERE account=$1", "DELETE FROM oura_metrics WHERE account=$1"} {
			if _, err = tx.Exec(ctx, q, account); err != nil {
				return err
			}
		}
		_, err = tx.Exec(ctx, "DELETE FROM oura_archive WHERE key_id=$1", id)
		return err
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if id != nil {
		if s.keys == nil {
			return errRecovery
		}
		if err = s.keys.destroy(ctx, *id); err != nil {
			return errRecovery
		}
	}
	_, err = s.db.Exec(ctx, "DELETE FROM oura_connections WHERE account=$1 AND erasing", account)
	return err
}
