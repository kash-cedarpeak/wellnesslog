package main

import "testing"

func TestNutrientCoverageProfile(t *testing.T) {
	profile := healthFixture()
	label := obj{"name": "Whey protein", "product": "", "units": 2.0, "daily": 0.5, "nutrients": obj{"protein": 24.0}}
	saved := obj{"labels": []any{label}, "targets": obj{"protein": 90.0}}
	profile["nutrition"] = saved
	if _, _, err := summary("profile", "me", profile); err != nil {
		t.Fatal(err)
	}
	if _, ok := profileCheckpoint(profile)["nutrition"]; ok || profile["nutrition"] == nil {
		t.Fatal("nutrition should only be kept on the live profile")
	}
	for _, bad := range []any{nil, []any{}, obj{"labels": []any{label, label}, "targets": obj{}},
		obj{"labels": []any{}, "targets": obj{"protein": -1.0}}, obj{"labels": []any{nil}, "targets": obj{}}} {
		profile["nutrition"] = bad
		if _, _, err := summary("profile", "me", profile); err == nil {
			t.Errorf("accepted invalid coverage %v", bad)
		}
	}
	for field, bad := range (obj{"units": 0.0, "daily": "2", "name": " ", "product": nil, "nutrients": obj{"unknown": 10.0}}) {
		old := label[field]
		label[field] = bad
		if validNutrition(saved) {
			t.Errorf("accepted invalid %s", field)
		}
		label[field] = old
	}
}

func TestMacroProfile(t *testing.T) {
	profile := healthFixture()
	profile["health"] = obj{"labs": []any{}, "sex": "Female", "birthYear": "1986", "activityLevel": "Low active", "heightCm": "167.64", "weightKg": "68.038855"}
	profile["nutrition"] = obj{"labels": []any{obj{"name": "Whey protein", "product": "", "daily": 1.0, "units": 1.0, "nutrients": obj{"calories": 110.0, "fat": 0.5, "protein": 25.0, "carbs": 1.0}}}}
	if _, _, err := summary("profile", "me", profile); err != nil {
		t.Fatal(err)
	}
	for key, invalid := range (obj{"heightCm": "0", "weightKg": "-70", "sex": "", "activityLevel": "unset", "calories": 2200.0}) {
		if validHealth(obj{"labs": []any{}, key: invalid}) {
			t.Errorf("accepted invalid %s", key)
		}
	}
}
