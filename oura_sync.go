package main

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"slices"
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
	db   *pgxpool.Pool
	key  cipher.AEAD
	keys recoveryKeys
	mu   sync.Mutex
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
	keys, err := recoveryStore()
	if err != nil {
		log.Print("Oura recovery key store unavailable. Check backup protection.")
	}
	return &ouraSync{db: db, key: key, keys: keys}, nil
}

// Omitted scope means unchanged. A refresh can narrow, never widen, consent.
func syncScopes(grant string, allowed []string) []string {
	if grant == "" {
		return allowed
	}
	var scopes []string
	for _, name := range ouraGrantedScopes(grant) {
		if !slices.Contains(allowed, name) {
			return nil
		}
		if !slices.Contains(scopes, name) {
			scopes = append(scopes, name)
		}
	}
	if !slices.Contains(scopes, "daily") {
		return nil
	}
	return scopes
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

func (s *ouraSync) link(ctx context.Context, p *ouraPilot, t *oauth2.Token, scopes []string, expanded bool) obj {
	sealed, err := s.seal(p, t)
	if err != nil {
		return obj{"problem": "storage"}
	}
	// An explicit permissions change can replace a grant in place. Older
	// sleep-only clients never replace an existing connection.
	res, err := s.db.Exec(ctx, `INSERT INTO oura_connections(account,credentials,scopes,expanded)
 VALUES($1,$2,$3,$4) ON CONFLICT (account) DO UPDATE
 SET credentials=excluded.credentials,scopes=excluded.scopes,expanded=true,
 attempted=NULL,problem='',coverage='{}' WHERE excluded.expanded AND NOT oura_connections.erasing`, p.account, sealed, scopes, expanded)
	if err != nil {
		return obj{"problem": "storage"}
	}
	if res.RowsAffected() != 1 {
		if expanded {
			return obj{"problem": "erasing"}
		}
		return obj{"problem": "linked"}
	}
	return obj{"linked": true, "syncProblem": s.update(ctx, p, true)}
}

func (s *ouraSync) run(ctx context.Context, p *ouraPilot) {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for {
		if s.mu.TryLock() {
			if err := s.maintain(ctx, p.account); err != nil {
				log.Print("Oura recovery or deletion pending. Check the recovery key store.")
			}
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
	var scopes []string
	var expanded bool
	err := s.db.QueryRow(ctx, `UPDATE oura_connections SET attempted=now()
 WHERE account=$1 AND credentials IS NOT NULL AND NOT erasing AND (attempted IS NULL OR attempted<=now()-$2*interval '1 second') RETURNING credentials,scopes,expanded`, p.account, interval).Scan(&sealed, &scopes, &expanded)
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
				if err := s.erase(ctx, p.account); err != nil {
					return fail("storage")
				}
				return "revoked"
			}
			return fail("refresh")
		}
		grant, _ := next.Extra("scope").(string)
		scopes = syncScopes(grant, scopes)
		if !next.Valid() || !strings.EqualFold(next.Type(), "Bearer") || scopes == nil {
			return fail("permission")
		}
		token = next
		blob, err := s.seal(p, token)
		if err != nil {
			return fail("storage")
		}
		save, stop := context.WithTimeout(context.WithoutCancel(ctx), 4*time.Second)
		defer stop()
		if _, err = s.db.Exec(save, "UPDATE oura_connections SET credentials=$2,scopes=$3 WHERE account=$1", p.account, blob, scopes); err != nil {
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
	// Fetch sleep first so optional endpoints never block a usable sleep import.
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
	var metrics []ouraMetric
	if expanded {
		metrics = p.metrics(ctx, token.AccessToken, scopes, start, end)
	}
	if err := s.replace(ctx, p.account, start, end, sleep.Days, scores.Days, metrics); err != nil {
		return fail("storage")
	}
	for _, m := range metrics {
		if m.result.Status != "ok" && m.result.Status != "empty" {
			return "metrics"
		}
	}
	return ""
}

// The source of truth is a complete, bounded window. Replacing it in one
// transaction handles edits, removed naps and periods whose day was corrected.
func (s *ouraSync) replace(ctx context.Context, account, start, end string, periods, scores []ouraDay, metrics []ouraMetric) error {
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
	coverage, err := saveMetrics(ctx, tx, account, start, end, metrics, len(periods)+len(scores))
	if err != nil {
		return err
	}
	if _, err = tx.Exec(ctx, "UPDATE oura_connections SET synced=now(),problem='',coverage=$2 WHERE account=$1", account, coverage); err != nil {
		return err
	}
	if err = s.protect(ctx, tx, account, start, end); err != nil {
		return err
	}
	return tx.Commit(ctx)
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
		metrics := r.URL.Query().Get("metrics")
		err := s.db.QueryRow(ctx, `SELECT json_build_object('connected',c.credentials IS NOT NULL,'retained',c.credentials IS NULL AND NOT c.erasing,
   'erasing',c.erasing,'protected',c.recovery_id IS NOT NULL AND NOT c.erasing,'synced',c.synced,'problem',c.problem,
   'expanded',c.expanded,'scopes',c.scopes,'coverage',c.coverage,
   'metrics',CASE WHEN $4 THEN coalesce((SELECT json_agg(json_build_object('day',day,'scope',scope,'collection',collection,'samples',samples) ORDER BY day, collection)
   FROM oura_metrics WHERE account=c.account AND day BETWEEN $2 AND $3
   AND (NOT $5 OR collection='daily_stress')),'[]') END,
   'days',coalesce((SELECT json_agg(json_build_object('day',day,'source',source,'periods',periods,'score',score) ORDER BY day DESC)
   FROM oura_sleep WHERE account=c.account AND day BETWEEN $2 AND $3),'[]'))
   FROM oura_connections c WHERE c.account=$1`, p.account, from, to, metrics == "1" || metrics == "baseline", metrics == "baseline").Scan(&raw)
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
	if r.URL.Path == "/api/oura/disconnect" || r.URL.Path == "/api/oura/pause" {
		// An active import must not cause a deletion request to be dropped.
		s.mu.Lock()
		var stop context.CancelFunc
		ctx, stop = context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
		defer stop()
	} else if !s.mu.TryLock() {
		reply(w, obj{"problem": "busy"})
		return
	}
	defer s.mu.Unlock()
	switch r.URL.Path {
	case "/api/oura/link":
		reply(w, obj{"url": p.begin(session, "sleep")})
	case "/api/oura/connect":
		reply(w, obj{"url": p.begin(session, "connect")})
	case "/api/oura/sync":
		reply(w, obj{"problem": s.update(ctx, p, true)})
	case "/api/oura/pause":
		p.cancelFlow()
		if _, err := s.db.Exec(ctx, `UPDATE oura_connections SET credentials=NULL, scopes='{}',coverage='{}',problem='',attempted=NULL WHERE account=$1 AND NOT erasing`, p.account); err != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		reply(w, obj{"connected": false})
	case "/api/oura/disconnect":
		p.cancelFlow()
		if err := s.erase(ctx, p.account); err != nil {
			if errors.Is(err, errRecovery) {
				reply(w, obj{"problem": "erasing"})
				return
			}
			w.WriteHeader(503)
			return
		}
		reply(w, obj{"connected": false})
	}
}
