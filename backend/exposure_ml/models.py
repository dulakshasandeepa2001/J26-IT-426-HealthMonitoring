from django.conf import settings
from django.db import models


class ExposureConsent(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='exposure_consent',
    )
    granted = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'exposure_consents'


class ExposureLocationSample(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='exposure_locations',
    )
    client_record_id = models.CharField(max_length=128)
    latitude = models.FloatField()
    longitude = models.FloatField()
    recorded_at = models.DateTimeField()
    accuracy_m = models.FloatField(default=0.0)
    data_mode = models.CharField(max_length=16, default='real')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'exposure_location_samples'
        ordering = ['-recorded_at']
        constraints = [
            models.UniqueConstraint(
                fields=['user', 'client_record_id'],
                name='uniq_user_client_location_record',
            )
        ]


class ExposureAnalysis(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='exposure_analyses',
    )
    disease_code = models.CharField(max_length=64)
    analysed_at = models.DateTimeField(auto_now=True)
    model_score = models.FloatField(null=True, blank=True)
    model_version = models.CharField(max_length=64, default='matara-logistic-v1')
    exposure_summary = models.JSONField(default=dict)
    data_mode = models.CharField(max_length=16, default='real')

    class Meta:
        db_table = 'exposure_analyses'
        ordering = ['-analysed_at']


 #added the new table  about confiremed infection_episodes
class ConfirmedInfectionEpisode(models.Model):
    patient = models.ForeignKey(
        settings.AUTH_USER_MODEL, 
        on_delete=models.CASCADE, 
        related_name='infection_episodes',
        )
    doctor_id = models.CharField(max_length=50, blank=True, default='')
    disease_code = models.CharField(max_length=64)
    diagnosed_at = models.DateTimeField(auto_now_add=True)
    infectious_from = models.DateTimeField()
    infectious_until = models.DateTimeField()
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'confirmed_infection_episodes'
        ordering = ['-diagnosed_at']