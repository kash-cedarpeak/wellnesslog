package main

import "testing"

func TestOuraOptIn(t *testing.T) {
	for _, k := range []string{"OURA_CLIENT_ID", "OURA_CLIENT_SECRET", "OURA_PILOT_ACCOUNT"} {
		t.Setenv(k, "")
	}
	const origin = "https://example.org"
	if p, err := configureOura(origin); err != nil || p.enabled("") {
		t.Fatal("default")
	}
	t.Setenv("OURA_CLIENT_ID", "client")
	t.Setenv("OURA_CLIENT_SECRET", "secret")
	if p, err := configureOura(origin); err == nil || p != nil {
		t.Fatal("missing account")
	}
	t.Setenv("OURA_PILOT_ACCOUNT", pilotKey("one"))
	if p, err := configureOura(origin); err != nil || !p.enabled(pilotKey("one")) || p.enabled(pilotKey("other")) {
		t.Fatal("account gate")
	}
}
