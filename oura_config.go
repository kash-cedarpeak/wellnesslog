package main

import (
	"errors"
	"os"
)

// No OAuth credentials or pilot account are needed for a normal installation.
func configureOura(origin string) (*ouraPilot, error) {
	id, secret := os.Getenv("OURA_CLIENT_ID"), os.Getenv("OURA_CLIENT_SECRET")
	account := os.Getenv("OURA_PILOT_ACCOUNT")
	if id == "" && secret == "" && account == "" {
		return nil, nil
	}
	p := newOuraPilot(origin, account, id, secret)
	if p == nil {
		return nil, errors.New("incomplete or invalid Oura preview configuration")
	}
	return p, nil
}
