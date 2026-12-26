from django.db import models


class PatientVitalsAssessment(models.Model):
    """Stores patient intake symptoms, camera PPG vitals, manual vitals, and AI/rule triage output."""

    URGENCY_CHOICES = [
        ('low', 'Low'),
        ('moderate', 'Moderate'),
        ('high', 'High'),
        ('critical', 'Critical'),
    ]

    STATUS_CHOICES = [
        ('pending_review', 'Pending Review'),
        ('reviewed', 'Reviewed'),
    ]

    patient_username = models.CharField(max_length=150)
    patient_id = models.IntegerField(null=True, blank=True)
    doctor_id = models.CharField(max_length=50, blank=True, default='')

    symptoms = models.JSONField(default=list)
    symptom_duration_days = models.IntegerField(default=1)
    allergies = models.TextField(blank=True, default='')
    notes = models.TextField(blank=True, default='')

    heart_rate_bpm = models.IntegerField(null=True, blank=True)
    hrv_ms = models.FloatField(null=True, blank=True)
    ppg_confidence = models.FloatField(null=True, blank=True)
    ppg_duration_sec = models.IntegerField(default=0)
    measurement_source = models.CharField(max_length=64, default='camera_ppg_and_manual')

    body_temp_c = models.FloatField(null=True, blank=True)
    bp_systolic = models.IntegerField(null=True, blank=True)
    bp_diastolic = models.IntegerField(null=True, blank=True)
    spo2_percent = models.IntegerField(null=True, blank=True)

    urgency_level = models.CharField(max_length=20, choices=URGENCY_CHOICES, default='low')
    detected_conditions = models.JSONField(default=list)
    red_flags = models.JSONField(default=list)
    ai_summary = models.TextField(blank=True, default='')
    ai_provider = models.CharField(max_length=32, default='rule_engine')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending_review')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'patient_vitals_assessments'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.patient_username} ({self.urgency_level}) - {self.created_at:%Y-%m-%d %H:%M}"
