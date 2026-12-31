package main

import (
	"regexp"
	"strings"
	"unicode"
)

var photoBarcode = regexp.MustCompile(`^([0-9]{8}|[0-9]{12,14})?$`)

// Profile-owned pointers only. Missing/ambiguous targets are ignored on read.
func validPhotoMatches(raw any) bool {
	list, ok := raw.([]any)
	if !ok || len(list) > 100 {
		return false
	}
	seen := map[string]bool{}
	for _, item := range list {
		m, ok := item.(obj)
		plain := func(key string, n int) bool {
			return healthText(m[key], n) && strings.IndexFunc(str(m[key]), unicode.IsControl) < 0
		}
		q := str(m["query"])
		if !ok || q == "" || !plain("query", 80) || seen[q] {
			return false
		}
		seen[q] = true
		switch str(m["type"]) {
		case "usda":
			id, ok := m["id"].(float64)
			if !ok || len(m) != 3 || id < 1 || id > 1e9 || float64(int(id)) != id {
				return false
			}
		case "featured", "recipe":
			if len(m) != 3 || str(m["name"]) == "" || !plain("name", 120) {
				return false
			}
		case "food":
			if len(m) != 6 || str(m["name"]) == "" || !plain("name", 120) || str(m["portion"]) == "" || !plain("portion", 120) ||
				!plain("restaurant", 120) || !plain("barcode", 14) || !photoBarcode.MatchString(str(m["barcode"])) {
				return false
			}
		default:
			return false
		}
	}
	return true
}
