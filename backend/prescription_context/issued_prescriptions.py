"""Approved prescriptions sent from the doctor's workspace to the patient.

The doctor no longer prints the prescription: approving it in the workspace issues it here,
and the patient sees and downloads it from their own portal. Revising or rejecting it
withdraws it, so the patient only ever sees the current approved version.
"""

import datetime
import re

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.authentication import SessionAuthentication
from rest_framework.response import Response
from rest_framework.views import APIView

from .access import IsApprovedDoctor, IsApprovedPatient, assigned_patients
from .models import IssuedPrescription, PrescriptionContextConsultation, PrescriptionContextDiagnosisconfirmation
from .patient_data import patient_age

# Visit reason written by ConsultationViewSet.from_appointment: "Live queue appointment #12 (#03)".
APPOINTMENT_REASON = re.compile(r'Live queue appointment #(\d+)\b')


class IssuedMedicineSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200)
    dosage = serializers.CharField(max_length=200, allow_blank=True, default='')
    frequency = serializers.CharField(max_length=200, allow_blank=True, default='')
    duration = serializers.CharField(max_length=100, allow_blank=True, default='')
    instructions = serializers.CharField(max_length=500, allow_blank=True, default='')

    def validate_name(self, value):
        if not value.strip():
            raise serializers.ValidationError('Enter the medicine name.')
        return value.strip()


class IssuePrescriptionSerializer(serializers.Serializer):
    medicines = IssuedMedicineSerializer(many=True, min_length=1, max_length=30)
    advice = serializers.CharField(max_length=2000, allow_blank=True, default='')


def _person(user):
    return user.get_full_name().strip() or user.username


def issued_payload(item):
    """What the patient (and the doctor) sees for one issued prescription."""
    doctor, patient = item.doctor, item.patient
    return {
        'id': str(item.id),
        'consultation': str(item.consultation_id),
        'status': item.status,
        'issued_at': item.issued_at.isoformat(),
        'diagnosis': item.diagnosis,
        'medicines': item.medicines,
        'advice': item.advice,
        'doctor': {
            'name': _person(doctor),
            'qualifications': doctor.degrees or '',
            'hospital': doctor.working_hospital or '',
            'registration': doctor.slmc_reg_no or '',
        },
        'patient': {
            'name': _person(patient),
            'age_years': patient_age(patient.birthday)[0],
            'gender': patient.gender or '',
        },
    }


class SessionView(APIView):
    authentication_classes = [SessionAuthentication]

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response['Cache-Control'] = 'no-store'
        return response


class IssuePrescriptionView(SessionView):
    """POST: approve and send to the patient. DELETE: withdraw (after Revise or Reject)."""
    permission_classes = [IsApprovedDoctor]

    def _visit(self, request, consultation_id):
        return get_object_or_404(PrescriptionContextConsultation, pk=consultation_id, doctor=request.user)

    def post(self, request, consultation_id):
        visit = self._visit(request, consultation_id)
        diagnosis = PrescriptionContextDiagnosisconfirmation.objects.filter(consultation=visit).order_by('-confirmed_at').first()
        if diagnosis is None:
            return Response({'detail': 'Confirm the diagnosis before approving the prescription.'}, status=409)
        data = IssuePrescriptionSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        with transaction.atomic():
            item, _ = IssuedPrescription.objects.select_for_update().update_or_create(
                consultation=visit,
                defaults={
                    'patient': visit.patient, 'doctor': request.user,
                    'diagnosis': diagnosis.condition_label,
                    'medicines': data.validated_data['medicines'],
                    'advice': data.validated_data['advice'].strip(),
                    'status': 'issued', 'issued_at': timezone.now(),
                },
            )
            # The patient has their prescription: their queue appointment is done.
            set_appointment_status(visit, request.user, 'completed')
        return Response(issued_payload(item), status=201)

    def delete(self, request, consultation_id):
        visit = self._visit(request, consultation_id)
        with transaction.atomic():
            IssuedPrescription.objects.filter(consultation=visit).update(status='withdrawn', updated_at=timezone.now())
            # Being revised: the patient is back in consultation until it is approved again.
            set_appointment_status(visit, request.user, 'serving', only_from='completed')
        return Response(status=204)


def appointment_for(visit, doctor):
    """The live-queue appointment a visit was opened from (consultations.from_appointment), or None."""
    from accounts.models import Appointment
    match = APPOINTMENT_REASON.match(visit.reason or '')
    if not match or not (doctor.doctorID or '').strip():
        return None
    return Appointment.objects.filter(pk=int(match.group(1)), doctor_id=doctor.doctorID.strip()).first()


def set_appointment_status(visit, doctor, status, only_from=None):
    appointment = appointment_for(visit, doctor)
    if appointment is None or appointment.status == 'cancelled' or (only_from and appointment.status != only_from):
        return
    appointment.status = status
    appointment.save(update_fields=['status', 'updated_at'])


class ClinicSessionPrescriptionsView(SessionView):
    """Patients the doctor prescribed for in the current clinic session, newest first.

    A session runs from when the doctor went live until their available-until time (or until they go
    offline). When it ends the list is empty, so the Consultation Room starts clean next time."""
    permission_classes = [IsApprovedDoctor]

    def get(self, request):
        from accounts.models import DoctorLiveAvailability
        doctor_code = (request.user.doctorID or '').strip()
        live = DoctorLiveAvailability.objects.filter(doctor_id=doctor_code).first() if doctor_code else None
        # available_date / available_until are the doctor's local clock (accounts.views.set_doctor_availability).
        now = datetime.datetime.now()
        active = bool(
            live and live.is_available and live.available_date == now.date()
            and (live.available_until is None or now.time() < live.available_until)
        )
        if not active:
            return Response({'active': False, 'started_at': None, 'ends_at': None, 'items': []})
        if live.session_started_at is None:
            # Went live before session start times were recorded: the session began today.
            live.session_started_at = datetime.datetime.combine(now.date(), datetime.time.min).astimezone()  # local midnight
            live.save(update_fields=['session_started_at'])
        items = IssuedPrescription.objects.select_related('doctor', 'patient', 'consultation').filter(
            doctor=request.user, status='issued', issued_at__gte=live.session_started_at,
        ).order_by('-issued_at')
        rows = []
        for item in items:
            appointment = appointment_for(item.consultation, request.user)
            rows.append({**issued_payload(item), 'token': appointment.token_label if appointment else None})
        return Response({
            'active': True, 'started_at': live.session_started_at.isoformat(),
            'ends_at': live.available_until.strftime('%H:%M') if live.available_until else None, 'items': rows,
        })


class DoctorIssuedPrescriptionsView(SessionView):
    """Prescriptions sent to the doctor's own patients (by any doctor), newest first: the
    patient's medication history. Optional ?patient=<id> limits it to one patient."""
    permission_classes = [IsApprovedDoctor]

    def get(self, request):
        items = IssuedPrescription.objects.select_related('doctor', 'patient').filter(
            patient__in=assigned_patients(request.user), status='issued',
        )
        patient = request.query_params.get('patient')
        if patient is not None:
            patient = serializers.IntegerField(min_value=1).run_validation(patient)
            items = items.filter(patient_id=patient)
        return Response([{**issued_payload(item), 'patient_id': item.patient_id} for item in items.order_by('-issued_at')[:200]])


class MyPrescriptionsView(SessionView):
    """The signed-in patient's issued prescriptions, newest first."""
    permission_classes = [IsApprovedPatient]

    def get(self, request):
        items = IssuedPrescription.objects.select_related('doctor', 'patient').filter(
            patient=request.user, status='issued',
        ).order_by('-issued_at')
        return Response([issued_payload(item) for item in items])


class MyHealthProfileView(SessionView):
    """The signed-in patient's own details for the portal: age, gender and the allergies
    and current medicines their doctor last reviewed (nothing is invented when missing)."""
    permission_classes = [IsApprovedPatient]

    def get(self, request):
        user = request.user
        age_years, dob_status = patient_age(user.birthday)
        context = getattr(user, 'patient_context', None)
        conditions = (context.provenance.get('clinical_conditions') or {}).get('values', {}) if context else {}
        return Response({
            'id': user.pk,
            'name': _person(user),
            'username': user.username,
            'birthday': user.birthday.isoformat() if user.birthday else None,
            'age_years': age_years,
            'dob_status': dob_status,
            'gender': user.gender or '',
            'phone': user.phone or '',
            'allergy_status': context.allergy_status if context else 'unknown',
            'allergies': list(context.allergies) if context else [],
            'medicine_status': context.medicine_status if context else 'unknown',
            'current_medicines': list(context.current_medicines) if context else [],
            'conditions': [code for code, value in conditions.items() if value == 'yes'],
            'weight_kg': float(context.weight) if context and context.weight is not None else None,
            'reviewed_at': context.provenance.get('last_reviewed_at') if context else None,
        })
