package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"golang.org/x/oauth2"
)

const ouraAPI = "https://api.ouraring.com"
const ouraAuthorize = "https://developer.ouraring.com/authorize"

// A single pilot account can run one authorization at a time. A new attempt
// replaces the previous one. No OAuth state goes in the journal or a URL fragment.
type ouraPilot struct {
	syncer  *ouraSync
	account string
	config  oauth2.Config
	client  *http.Client
	mu      sync.Mutex
	pending *ouraFlow
}

type ouraFlow struct {
	mode                           string
	session                        []byte
	state, verifier, code, granted string
	expires                        time.Time
	timer                          *time.Timer
}

type ouraTransport struct{ base http.RoundTripper }

func (t ouraTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	req := r.Clone(r.Context())
	req.Header.Set("User-Agent", "WellnessLog/1.0")
	req.Header.Set("Accept", "application/json")
	return t.base.RoundTrip(req)
}

func newOuraPilot(origin, account, id, secret string) *ouraPilot {
	key, err := base64.RawURLEncoding.DecodeString(account)
	if err != nil || len(key) != 32 || id == "" || secret == "" || strings.ContainsAny(id+secret, " \r\n\t") {
		return nil
	}
	return &ouraPilot{
		account: account,
		config: oauth2.Config{
			ClientID: id, ClientSecret: secret, RedirectURL: origin + "/auth/oura/callback",
			Endpoint: oauth2.Endpoint{AuthURL: ouraAuthorize, TokenURL: ouraAPI + "/oauth/token", AuthStyle: oauth2.AuthStyleInHeader},
			Scopes:   ouraScopes(),
		},
		client: &http.Client{
			Timeout: 10 * time.Second, Transport: ouraTransport{http.DefaultTransport},
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		},
	}
}

func (p *ouraPilot) enabled(key string) bool { return p != nil && key == p.account }

func (p *ouraPilot) clear(session string) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.pending != nil && bytes.Equal(p.pending.session, digest(session)) {
		p.pending.timer.Stop()
		p.pending = nil
	}
}

func (p *ouraPilot) cancelFlow() {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.pending != nil {
		p.pending.timer.Stop()
		p.pending = nil
	}
}

// Caller holds mu. Drop unused codes even when the browser never returns.
func (p *ouraPilot) expire(f *ouraFlow, ttl time.Duration) {
	if f.timer != nil {
		f.timer.Stop()
	}
	f.expires = time.Now().Add(ttl)
	f.timer = time.AfterFunc(ttl, func() {
		p.mu.Lock()
		defer p.mu.Unlock()
		if p.pending == f && !time.Now().Before(f.expires) {
			p.pending = nil
		}
	})
}

func (p *ouraPilot) start(session string) string {
	return p.begin(session, "preview")
}

func (p *ouraPilot) begin(session, mode string) string {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.pending != nil {
		p.pending.timer.Stop()
	}
	f := &ouraFlow{session: digest(session), state: random(), verifier: oauth2.GenerateVerifier(), mode: mode}
	p.pending = f
	p.expire(f, 10*time.Minute)
	config := p.config
	if mode == "sleep" {
		config.Scopes = []string{"daily"}
	}
	return config.AuthCodeURL(f.state, oauth2.S256ChallengeOption(f.verifier))
}

func (p *ouraPilot) accept(session string, q url.Values) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	f := p.pending
	if f == nil || f.state == "" || !time.Now().Before(f.expires) || !bytes.Equal(f.session, digest(session)) ||
		len(q["state"]) != 1 || f.state != q.Get("state") {
		return false
	}
	f.state = ""
	if q.Has("error") || len(q["code"]) != 1 || q.Get("code") == "" || len(q.Get("code")) > 4096 {
		f.timer.Stop()
		p.pending = nil
		return false
	}
	f.code = q.Get("code")
	f.granted = q.Get("scope")
	p.expire(f, 90*time.Second)
	return true
}

func (a *app) ouraCallback(w http.ResponseWriter, r *http.Request) {
	// Only a short-lived code is held pending. The authenticated, same-origin
	// preview POST below rechecks the account before exchanging it.
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("Cache-Control", "no-store")
	dest := "/#oura-cancelled"
	if c, err := r.Cookie("__Host-session"); err == nil && a.oura != nil && a.oura.accept(c.Value, r.URL.Query()) {
		dest = "/#oura-preview"
	}
	http.Redirect(w, r, dest, http.StatusSeeOther)
}

func (p *ouraPilot) take(session string) *ouraFlow {
	p.mu.Lock()
	defer p.mu.Unlock()
	f := p.pending
	if f == nil || f.code == "" || !time.Now().Before(f.expires) || !bytes.Equal(f.session, digest(session)) {
		return nil
	}
	f.timer.Stop()
	p.pending = nil
	return f
}

func (p *ouraPilot) serve(w http.ResponseWriter, r *http.Request, session string) {
	w.Header().Set("Cache-Control", "private, no-store")
	if r.URL.Path == "/api/oura/start" {
		reply(w, obj{"url": p.start(session)})
		return
	}
	if r.URL.Path != "/api/oura/preview" {
		p.syncAPI(w, r, session)
		return
	}
	// Take the same lock as disconnect before consuming a pending link.
	if p.syncer != nil {
		p.syncer.mu.Lock()
	}
	f := p.take(session)
	if p.syncer != nil {
		if f != nil && f.mode != "preview" {
			defer p.syncer.mu.Unlock()
		} else {
			p.syncer.mu.Unlock()
		}
	}
	if f == nil {
		reply(w, obj{"problem": "expired"})
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 40*time.Second)
	defer cancel()
	ctx = context.WithValue(ctx, oauth2.HTTPClient, p.client)
	token, err := p.config.Exchange(ctx, f.code, oauth2.VerifierOption(f.verifier))
	if err != nil || !token.Valid() || !strings.EqualFold(token.Type(), "Bearer") {
		// OAuth errors can contain credentials or provider response bodies.
		reply(w, obj{"problem": "exchange"})
		return
	}
	granted, _ := token.Extra("scope").(string)
	if granted == "" {
		// Some clients receive a scope list only on the redirect. In its
		// absence each data endpoint still enforces the actual grant.
		granted = f.granted
	}
	if f.mode != "preview" {
		expanded := f.mode == "connect"
		allowed := []string{"daily"}
		if expanded {
			allowed = ouraScopes()
		}
		scopes := syncScopes(granted, allowed)
		if p.syncer == nil || token.RefreshToken == "" || scopes == nil {
			reply(w, obj{"problem": "permission"})
			return
		}
		reply(w, p.syncer.link(ctx, p, token, scopes, expanded))
		return
	}
	// The eight-scope preview remains one-time and never retains tokens.
	reply(w, p.preview(ctx, token.AccessToken, granted, time.Now().UTC()))
}
