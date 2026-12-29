package main

import (
	"maps"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"
)

var healthYear = regexp.MustCompile("^[1-9][0-9]{3}$")
var labValue = regexp.MustCompile("^(?:[<>]=?|[≤≥])?-?[0-9]+(?:[.][0-9]+)?$")

func profileCheckpoint(body obj) obj {
	snapshot := maps.Clone(body)
	delete(snapshot, "health")
	delete(snapshot, "nutrition")
	return snapshot
}

func healthText(raw any, limit int) bool {
	s, ok := raw.(string)
	return ok && !strings.ContainsRune(s, 0) && strings.TrimSpace(s) == s && utf8.RuneCountInString(s) <= limit
}

func validHealth(raw any) bool {
	profile, ok := raw.(obj)
	if !ok {
		return false
	}
	for key, field := range profile {
		switch key {
		case "birthYear":
			if !healthYear.MatchString(str(field)) {
				return false
			}
		case "conditions", "medications", "allergies", "family", "goals", "assessments":
			if !healthText(field, 4000) {
				return false
			}
		case "labs":
		default:
			return false
		}
	}
	labs, ok := profile["labs"].([]any)
	if !ok || len(labs) > 5000 {
		return false
	}
	seen := make(map[[3]string]bool)
	for _, item := range labs {
		row, ok := item.(obj)
		if !ok {
			return false
		}
		note, hasNote := row["note"]
		if hasNote && !healthText(note, 500) || len(row) != 4 && !hasNote || len(row) != 5 && hasNote {
			return false
		}
		day, name, value := str(row["date"]), str(row["name"]), str(row["value"])
		if !healthText(row["name"], 80) || name == "" || !healthText(row["unit"], 32) || !labValue.MatchString(value) || utf8.RuneCountInString(value) > 32 {
			return false
		}
		// A partial collection date must remain partial when saved.
		if (len(day) != 4 && len(day) != 7 && len(day) != 10) || !healthYear.MatchString(day[:4]) {
			return false
		}
		if _, err := time.Parse("2006-01-02"[:len(day)], day); err != nil {
			return false
		}
		key := [3]string{strings.ToLower(name), str(row["unit"]), day}
		if seen[key] {
			return false
		}
		seen[key] = true
	}
	return true
}
