"""Patient identity comes from registration, not a submitted clinical form."""

from zoneinfo import ZoneInfo
from django.utils import timezone


def pregnancy_applicable(patient):
    """Pregnancy / breastfeeding is asked only for female patients aged 18 or over.

    A patient registered before gender was recorded, or without a valid date of birth,
    is still asked unless known to be male or under 18, so a pregnancy is never missed.
    """
    if (getattr(patient, 'gender', None) or '') == 'male':
        return False
    age_years, _ = patient_age(patient.birthday)
    return age_years is None or age_years >= 18


def patient_age(birthday):
    today = timezone.localdate(timezone=ZoneInfo('Asia/Colombo'))
    if birthday is None:
        return None, 'missing'
    if birthday > today:
        return None, 'future'
    years = today.year - birthday.year - ((today.month, today.day) < (birthday.month, birthday.day))
    return years, 'valid'


def patient_age_months(birthday):
    """Completed months of age (Sri Lanka date), or None if the DOB is missing or in the future."""
    today = timezone.localdate(timezone=ZoneInfo('Asia/Colombo'))
    if birthday is None or birthday > today:
        return None
    return (today.year - birthday.year) * 12 + today.month - birthday.month - (today.day < birthday.day)


def context_snapshot(context):
    return {
        'date_of_birth': context.date_of_birth.isoformat() if context.date_of_birth else None,
        'allergy_status': context.allergy_status,
        'allergies': context.allergies,
        'medicine_status': context.medicine_status,
        'current_medicines': context.current_medicines,
        'weight_kg': str(context.weight) if context.weight is not None else None,
    }
