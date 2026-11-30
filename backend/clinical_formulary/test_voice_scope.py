"""Supported-condition scope for the voice consultation result (no voice model or database needed)."""

from unittest.mock import patch

from django.test import SimpleTestCase

from .voice_scope import apply_condition_scope, findings_from, load_condition_model, ml_probabilities, score_conditions


def payload(text, symptoms=(), primary=("COMMON_COLD", "Common Cold", 0.6)):
    code, label, confidence = primary
    return {
        "transcript_summary": text,
        "extracted_symptoms": [{"symptom_code": s} for s in symptoms],
        "primary_diagnosis": {"condition_code": code, "condition_label": label, "confidence": confidence, "severity_level": "Moderate"},
        "differential_diagnoses": [{"condition_code": "DENGUE", "condition_label": "Dengue Fever", "confidence": 0.2}],
        "recommended_precautions": ["Original advice"],
        "suggested_treatment_categories": ["Original category"],
    }


def top(text, symptoms=(), primary=("COMMON_COLD", "Common Cold", 0.6)):
    return apply_condition_scope(payload(text, symptoms, primary))


class ConditionScopeTests(SimpleTestCase):
    def test_each_condition_from_english_speech(self):
        cases = {
            "influenza": ("High fever since yesterday with cough, body aches and chills.", ()),
            "chickenpox": ("Itchy fluid filled blisters all over the body and mild fever.", ()),
            "measles": ("Fever for three days, rash started on the face and spreading, runny nose and red eyes.", ()),
            "mumps": ("Swollen jaw near the ear and pain when chewing.", ()),
            "viral_conjunctivitis": ("Both eyes are red and watery with sticky discharge, no fever.", ()),
            "viral_gastroenteritis": ("Diarrhoea since morning, vomiting twice and stomach cramps.", ()),
        }
        for expected, (text, symptoms) in cases.items():
            with self.subTest(expected=expected):
                self.assertEqual(top(text, symptoms)["primary_diagnosis"]["condition_code"], expected)

    def test_sinhala_speech(self):
        self.assertEqual(top("දවස් දෙකක ඉඳන් උණ, ඇඟ රිදෙනවා, කැස්සත් තියෙනවා.")["primary_diagnosis"]["condition_code"], "influenza")
        self.assertEqual(top("කම්මුල ඉදිමිලා, හපනකොට රිදෙනවා")["primary_diagnosis"]["condition_code"], "mumps")
        self.assertEqual(top("පාචනය සහ වමනය තියෙනවා")["primary_diagnosis"]["condition_code"], "viral_gastroenteritis")

    def test_eye_phrases_in_sinhala_and_english(self):
        for text in ("මගේ ඇස් දෙය හොඳටම රතු වෙලා දනවා මගේ ඇස් හොඳටම රිදෙනවා", "ඇස කසනවා, වතුර එනවා",
                     "උදේට ඇස් ඇලිලා කබ බැඳිලා", "my eye is pink and gooey", "eyes have been watering and itchy since yesterday"):
            with self.subTest(text=text):
                self.assertEqual(top(text)["primary_diagnosis"]["condition_code"], "viral_conjunctivitis")

    def test_symptom_that_does_not_stop_is_not_negated(self):
        found, _ = findings_from({"transcript_summary": "හොඳටම උණ, කැස්ස නවතින්නේ නෑ"})
        self.assertIn("cough", found)
        found, _ = findings_from({"transcript_summary": "කැස්සක් නෑ"})
        self.assertNotIn("cough", found)

    def test_voice_model_symptom_codes_are_used(self):
        result = top("", symptoms=("high_fever", "cough", "muscle_pain"))
        self.assertEqual(result["primary_diagnosis"]["condition_code"], "influenza")
        self.assertIn("body aches", result["primary_diagnosis"]["evidence"])

    def test_negated_findings_do_not_count(self):
        found, _ = findings_from({"transcript_summary": "No fever. Eyes are red. උණ නෑ."})
        self.assertNotIn("fever", found)
        self.assertIn("red_eyes", found)

    def test_original_result_is_hidden_not_deleted(self):
        result = top("High fever with cough and body aches.")
        hidden = result["other_conditions"]
        self.assertTrue(hidden["hidden"])
        self.assertEqual(hidden["primary_diagnosis"]["condition_label"], "Common Cold")
        self.assertEqual(hidden["differential_diagnoses"][0]["condition_label"], "Dengue Fever")
        self.assertEqual(hidden["recommended_precautions"], ["Original advice"])

    def test_only_supported_conditions_are_shown(self):
        result = top("High fever with cough and body aches, rash on the arms.")
        shown = [result["primary_diagnosis"], *result["differential_diagnoses"]]
        supported = {"influenza", "chickenpox", "measles", "mumps", "viral_conjunctivitis", "viral_gastroenteritis"}
        self.assertTrue(all(d["condition_code"] in supported for d in shown))

    def test_advice_comes_from_the_formulary(self):
        result = top("Diarrhoea and vomiting since morning.")
        self.assertNotIn("Original advice", result["recommended_precautions"])
        self.assertTrue(result["recommended_precautions"])

    def test_no_match_cannot_be_handed_off(self):
        result = top("Knee pain when walking for months.", primary=("OSTEOARTHRITIS", "Osteoarthritis", 0.7))
        self.assertEqual(result["primary_diagnosis"]["condition_code"], "UNCLASSIFIED_OUT_OF_SCOPE")
        self.assertEqual(result["differential_diagnoses"], [])

    def test_serious_outside_condition_raises_unnamed_alert(self):
        result = top("High fever, headache, pain behind the eyes and a rash.", primary=("DENGUE", "Dengue Fever", 0.55))
        alert = result["condition_scope"]["outside_scope_alert"]
        self.assertIsNotNone(alert)
        self.assertTrue(alert["serious"])
        self.assertNotIn("Dengue", alert["message"])

    def test_no_alert_when_model_agrees(self):
        result = top("Itchy blisters and fever.", primary=("CHICKENPOX", "Chickenpox (Varicella)", 0.8))
        self.assertIsNone(result["condition_scope"]["outside_scope_alert"])

    def test_no_speech_payload_is_unchanged(self):
        silent = payload("", primary=("NO_SPEECH_DETECTED", "No Speech Detected", 0.0))
        self.assertIs(apply_condition_scope(silent), silent)

    def test_trained_model_is_used(self):
        artifact = load_condition_model()
        self.assertIsNotNone(artifact, "clinical_formulary/ml/condition_model.joblib is missing")
        self.assertEqual(len(artifact["label_encoder"].classes_), 6)
        probabilities = ml_probabilities({"jaw_swelling", "pain_chewing", "fever"})
        self.assertAlmostEqual(sum(probabilities.values()), 1.0, places=4)
        self.assertEqual(max(probabilities, key=probabilities.get), "mumps")
        self.assertEqual(top("Swollen jaw and pain when chewing.")["condition_scope"]["scoring"]["method"], "ml")

    def test_falls_back_to_profiles_without_the_model(self):
        with patch("clinical_formulary.voice_scope.load_condition_model", return_value=None):
            result = top("Diarrhoea and vomiting since morning.")
        self.assertEqual(result["primary_diagnosis"]["condition_code"], "viral_gastroenteritis")
        self.assertEqual(result["condition_scope"]["scoring"]["method"], "symptom_profiles")

    def test_condition_without_its_hallmark_cannot_lead(self):
        # Fever and body aches alone must not make mumps (no jaw swelling) the top result.
        ranked = score_conditions({"fever", "body_aches", "cough"}, set())
        self.assertEqual(ranked[0][0], "influenza")

    def test_non_specific_symptoms_are_not_given_a_condition(self):
        # Fever alone (or fever with headache) must not be reported as mumps or anything else.
        for text in ("I have a fever", "මට උණයි", "I have fever and headache"):
            with self.subTest(text=text):
                result = top(text)
                self.assertEqual(result["primary_diagnosis"]["condition_code"], "UNCLASSIFIED_OUT_OF_SCOPE")
                self.assertIn("not specific", result["primary_diagnosis"]["condition_label"])
                self.assertTrue(result["differential_diagnoses"], "possible conditions are still listed for the doctor")

    def test_scores_are_sorted_and_explained(self):
        ranked = score_conditions({"fever", "rash", "cough", "runny_nose", "red_eyes"}, set())
        self.assertEqual(ranked[0][0], "measles")
        self.assertEqual([r[1] for r in ranked], sorted((r[1] for r in ranked), reverse=True))
        self.assertTrue(all(r[2] for r in ranked))
