package main

import (
	"maps"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

var profileMeasurement = regexp.MustCompile(`^[1-9][0-9]{0,2}(\.[0-9]{1,6})?$`)
var healthYear = regexp.MustCompile("^[1-9][0-9]{3}$")
var labValue = regexp.MustCompile("^(?:[<>]=?|[≤≥])?-?[0-9]+(?:[.][0-9]+)?$")

func profileCheckpoint(body obj) obj {
	snapshot := maps.Clone(body)
	delete(snapshot, "health")
	delete(snapshot, "nutrition")
	delete(snapshot, "recipes")
	delete(snapshot, "photoMatches")
	return snapshot
}

func healthText(raw any, limit int) bool {
	s, ok := raw.(string)
	return ok && !strings.ContainsRune(s, 0) && strings.TrimSpace(s) == s && utf8.RuneCountInString(s) <= limit
}

func validMacroSettings(raw any) bool {
	settings, ok := raw.(obj)
	if !ok || len(settings) != 4 {
		return false
	}
	whole := func(key string, min, max int) bool {
		n, ok := settings[key].(float64)
		return ok && n >= float64(min) && n <= float64(max) && n == float64(int(n))
	}
	return whole("protein", 10, 35) && whole("carbs", 45, 65) && whole("fat", 20, 35) &&
		num(settings["protein"])+num(settings["carbs"])+num(settings["fat"]) == 100 &&
		// Storage bound for all valid measurements. The plan applies its
		// current maintenance-based floor when interpreting this setting.
		whole("reduction", 0, 20000)
}

func validHealth(raw any) bool {
	profile, ok := raw.(obj)
	if !ok {
		return false
	}
	for key, field := range profile {
		switch key {
		case "macroSettings":
			if !validMacroSettings(field) {
				return false
			}
		case "heightCm", "weightKg":
			n, err := strconv.ParseFloat(str(field), 64)
			if err != nil || !profileMeasurement.MatchString(str(field)) ||
				(key == "heightCm" && (n < 50 || n > 300)) ||
				(key == "weightKg" && (n < 10 || n > 800)) {
				return false
			}
		case "sex":
			if field != "Male" && field != "Female" {
				return false
			}
		case "activityLevel":
			switch str(field) {
			case "Inactive", "Low active", "Active", "Very active":
			default:
				return false
			}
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
