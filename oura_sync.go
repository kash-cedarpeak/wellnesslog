package main

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/oauth2"
)

// One pilot, one server process. Serialize imports and token rotation so a
// disconnect cannot race a pending write or a single-use refresh token.
type ouraSync struct {
	db  *pgxpool.Pool
	key cipher.AEAD
	mu  sync.Mutex
}

func newOuraSync(db *pgxpool.Pool) (*ouraSync, error) {
	file := os.Getenv("OURA_SYNC_KEY_FILE")
	if file == "" {
		return nil, nil
	}
	if !filepath.IsAbs(file) {
		return nil, errors.New("invalid sync key file")
	}
	raw, err := os.ReadFile(file)
	if err != nil || len(raw) != 32 {
		return nil, errors.New("missing or invalid sync key")
	}
	block, err := aes.NewCipher(raw)
	if err != nil {
		return nil, err
	}
	key, err := cipher.NewGCMWithRandomNonce(block)
	if err != nil {
		return nil, err
	}
	return &ouraSync{db: db, key: key}, nil
}

func dailyGrant(grant string) bool {
	if grant == "" {
		return true
	} // The authorization request itself requested only Daily.
	scopes := ouraGrantedScopes(grant)
	if len(scopes) == 0 {
		return false
	}
	for _, v := range scopes {
		if v != "daily" {
			return false
		}
	}
	return true
}

func (s *ouraSync) seal(p *ouraPilot, t *oauth2.Token) ([]byte, error) {
	// Do not retain the raw provider response or any profile attributes.
	b, err := json.Marshal(oauth2.Token{AccessToken: t.AccessToken, RefreshToken: t.RefreshToken, Expiry: t.Expiry, TokenType: "Bearer"})
	if err != nil {
		return nil, err
	}
	return s.key.Seal(nil, nil, b, []byte(p.account+"|"+p.config.ClientID)), nil
}

func (s *ouraSync) open(p *ouraPilot, b []byte) (*oauth2.Token, error) {
	raw, err := s.key.Open(nil, nil, b, []byte(p.account+"|"+p.config.ClientID))
	if err != nil {
		return nil, err
	}
	var t oauth2.Token
	if err = json.Unmarshal(raw, &t); err != nil || t.RefreshToken == "" {
		return nil, errors.New("invalid stored grant")
	}
	return &t, nil
}

func (s *ouraSync) link(ctx context.Context, p *ouraPilot, t *oauth2.Token) obj {
	sealed, err := s.seal(p, t)
	if err != nil {
		return obj{"problem": "storage"}
	}
	res, err := s.db.Exec(ctx, "INSERT INTO oura_connections(account,credentials) VALUES($1,$2) ON CONFLICT DO NOTHING", p.account, sealed)
	if err != nil {
		return obj{"problem": "storage"}
	}
	if res.RowsAffected() != 1 {
		return obj{"problem": "linked"}
	}
	return obj{"linked": true, "syncProblem": s.update(ctx, p, true)}
}

func (s *ouraSync) run(ctx context.Context, p *ouraPilot) {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for {
		if s.mu.TryLock() {
			s.update(ctx, p, false)
			s.mu.Unlock()
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

// Caller holds mu. Persist rotated credentials before requesting data. A
// failed or partial fetch must not replace a previous successful snapshot.
func (s *ouraSync) update(parent context.Context, p *ouraPilot, manual bool) string {
	ctx, cancel := context.WithTimeout(parent, 35*time.Second)
	defer cancel()
	ctx = context.WithValue(ctx, oauth2.HTTPClient, p.client)
	interval := 1800
	if manual {
		interval = 30
	}
	var sealed []byte
	err := s.db.QueryRow(ctx, `UPDATE oura_connections SET attempted=now()
 WHERE account=$1 AND (attempted IS NULL OR attempted<=now()-$2*interval '1 second') RETURNING credentials`, p.account, interval).Scan(&sealed)
	if errors.Is(err, pgx.ErrNoRows) {
		return "wait"
	}
	if err != nil {
		return "storage"
	}
	fail := func(reason string) string {
		c, stop := context.WithTimeout(context.WithoutCancel(ctx), 3*time.Second)
		defer stop()
		if _, err := s.db.Exec(c, "UPDATE oura_connections SET problem=$2 WHERE account=$1", p.account, reason); err != nil {
			return "storage"
		}
		return reason
	}
	token, err := s.open(p, sealed)
	if err != nil {
		return fail("key")
	}
	// Refresh early. A missing expiry can also lead to a 401 on a later read.
	refresh := func() string {
		expired := *token
		expired.Expiry = time.Now().Add(-time.Hour)
		next, err := p.config.TokenSource(ctx, &expired).Token()
		if err != nil {
			var rejected *oauth2.RetrieveError
			if errors.As(err, &rejected) && rejected.ErrorCode == "invalid_grant" {
				if err := s.unlink(ctx, p); err != nil {
					return fail("storage")
				}
				return "revoked"
			}
			return fail("refresh")
		}
		grant, _ := next.Extra("scope").(string)
		if !next.Valid() || !strings.EqualFold(next.Type(), "Bearer") || !dailyGrant(grant) {
			return fail("permission")
		}
		token = next
		blob, err := s.seal(p, token)
		if err != nil {
			return fail("storage")
		}
		save, stop := context.WithTimeout(context.WithoutCancel(ctx), 4*time.Second)
		defer stop()
		if _, err = s.db.Exec(save, "UPDATE oura_connections SET credentials=$2 WHERE account=$1", p.account, blob); err != nil {
			return fail("storage")
		}
		return ""
	}
	refreshed := !token.Valid()
	if refreshed {
		if reason := refresh(); reason != "" {
			return reason
		}
	}
	now := time.Now().UTC()
	start, end := now.AddDate(0, 0, -6).Format(time.DateOnly), now.Format(time.DateOnly)
	read := func(c ouraCollection) ouraResult {
		return p.collection(ctx, token.AccessToken, c, start, end)
	}
	// Only the two sleep collections from Daily may be read in the background.
	sleep := read(ouraSleepPeriods)
	if sleep.Status == "unauthorized" && !refreshed {
		if reason := refresh(); reason != "" {
			return reason
		}
		sleep = read(ouraSleepPeriods)
	}
	if sleep.Status != "ok" && sleep.Status != "empty" {
		return fail(sleep.Status)
	}
	scores := read(ouraSleepScores)
	if scores.Status != "ok" && scores.Status != "empty" {
		return fail(scores.Status)
	}
	if err := s.replace(ctx, p.account, start, end, sleep.Days, scores.Days); err != nil {
		return fail("storage")
	}
	return ""
}

// The source of truth is a complete, bounded window. Replacing it in one
// transaction handles edits, removed naps and periods whose day was corrected.
func (s *ouraSync) replace(ctx context.Context, account, start, end string, periods, scores []ouraDay) error {
	byDay := map[string][]ouraDay{}
	for _, period := range periods {
		byDay[period.Day] = append(byDay[period.Day], period)
	}
	scoreByDay := map[string]int{}
	for _, d := range scores {
		if n, ok := d.Values["score"]; ok && n >= 0 && n <= 100 {
			scoreByDay[d.Day] = int(n)
		}
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, "DELETE FROM oura_sleep WHERE account=$1 AND day BETWEEN $2 AND $3", account, start, end); err != nil {
		return err
	}
	for day, rows := range byDay {
		var score *int
		if n, ok := scoreByDay[day]; ok {
			score = &n
		}
		if _, err = tx.Exec(ctx, "INSERT INTO oura_sleep(account,day,periods,score) VALUES ($1,$2,$3,$4)", account, day, rows, score); err != nil {
			return err
		}
	}
	if _, err = tx.Exec(ctx, "UPDATE oura_connections SET synced=now(),problem='' WHERE account=$1", account); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *ouraSync) unlink(ctx context.Context, p *ouraPilot) error {
	_, err := s.db.Exec(ctx, "DELETE FROM oura_connections WHERE account=$1", p.account)
	return err
}

func (p *ouraPilot) syncAPI(w http.ResponseWriter, r *http.Request, session string) {
	s := p.syncer
	if s == nil {
		w.WriteHeader(http.StatusNotFound)
		return
	}
	ctx := r.Context()
	if r.URL.Path == "/api/oura/sleep" {
		from, to := r.URL.Query().Get("from"), r.URL.Query().Get("to")
		if !date(from) || !date(to) || from > to {
			w.WriteHeader(400)
			return
		}
		var raw json.RawMessage
		err := s.db.QueryRow(ctx, `SELECT json_build_object('connected',true,'synced',c.synced,'problem',c.problem,
   'days',coalesce((SELECT json_agg(json_build_object('day',day,'source',source,'periods',periods,'score',score) ORDER BY day DESC)
   FROM oura_sleep WHERE account=c.account AND day BETWEEN $2 AND $3),'[]'))
   FROM oura_connections c WHERE c.account=$1`, p.account, from, to).Scan(&raw)
		if errors.Is(err, pgx.ErrNoRows) {
			reply(w, obj{"connected": false})
			return
		}
		if err != nil {
			w.WriteHeader(503)
			return
		}
		reply(w, raw)
		return
	}
	if !s.mu.TryLock() {
		reply(w, obj{"problem": "busy"})
		return
	}
	defer s.mu.Unlock()
	switch r.URL.Path {
	case "/api/oura/link":
		reply(w, obj{"url": p.begin(session, true)})
	case "/api/oura/sync":
		reply(w, obj{"problem": s.update(ctx, p, true)})
	case "/api/oura/disconnect":
		p.cancelFlow()
		if err := s.unlink(ctx, p); err != nil {
			w.WriteHeader(503)
			return
		}
		reply(w, obj{"connected": false})
	}
}
