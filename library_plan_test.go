package main

import "testing"

func TestLibrarySelections(t *testing.T) {
	profile := healthFixture()
	profile["plannedSupplements"] = []any{"Vitamin C", "Vitamin E"}
	if _, _, err := summary("profile", "me", profile); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []any{"Vitamin C", []any{"", "Vitamin E"}, []any{false}, []any{"Vitamin C", "Vitamin C"}, []any{" padded "}} {
		profile["plannedSupplements"] = bad
		if _, _, err := summary("profile", "me", profile); err == nil {
			t.Errorf("accepted invalid selection list %v", bad)
		}
	}
}
