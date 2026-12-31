"""Endpoints for doctors to issue digital prescriptions and patients to fetch them on mobile."""

import uuid
from django.http import JsonResponse
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Doctor, User
from .models import (
    PrescriptionContextConsultation,
    PrescriptionContextIssuedprescription,
    PrescriptionContextPatientcontext,
)
from .views import DoctorAccess


def _infer_time_slots(frequency: str) -> list[str]:
    text = (frequency or '').strip().lower()
    if any(k in text for k in ('5 times', '4 times', 'qds', 'qid', 'every 4', 'every 6')):
        return ['Morning', 'Afternoon', 'Evening', 'Night']
    if any(k in text for k in ('tds', 'tid', '3 times', 'thrice', 'every 8')):
        return ['Morning', 'Afternoon', 'Night']
    if any(k in text for k in ('bd', 'bid', 'twice', '2 times', 'every 12')):
        return ['Morning', 'Night']
    if any(k in text for k in ('night', 'bedtime', 'nocte')):
        return ['Night']
    if 'evening' in text:
        return ['Evening']
    if 'afternoon' in text:
        return ['Afternoon']
    return ['Morning']


def _doctor_metadata(doctor_user) -> dict:
    doc_record = None
    doc_id = getattr(doctor_user, 'doctorID', None)
    if doc_id:
        doc_record = Doctor.objects.filter(doctor_id=doc_id).first()

    raw_name = (
        (doc_record.doctors_name if doc_record and doc_record.doctors_name else None)
        or (getattr(doctor_user, 'get_full_name', lambda: '')() or '').strip()
        or getattr(doctor_user, 'username', 'Clinician')
    )
    doctor_name = raw_name if raw_name.strip().lower().startswith('dr') else f'Dr. {raw_name.strip()}'

    qualifications = (
        (doc_record.degrees if doc_record and doc_record.degrees else None)
        or getattr(doctor_user, 'degrees', None)
        or 'Consultant Physician · MBBS'
    )
    hospital_name = (
        (doc_record.working_hospital if doc_record and doc_record.working_hospital else None)
        or getattr(doctor_user, 'working_hospital', None)
        or 'MediTrack General Hospital'
    )
    reg_no = (
        (doc_record.register_id if doc_record and doc_record.register_id else None)
        or getattr(doctor_user, 'slmc_reg_no', None)
        or getattr(doctor_user, 'license_id', None)
        or 'SLMC Verified'
    )
    return {
        'doctor_name': doctor_name,
        'doctor_qualifications': qualifications,
        'hospital_name': hospital_name,
        'doctor_reg_no': reg_no,
    }


def _serialize_issued_prescription(row: PrescriptionContextIssuedprescription, allergies=None) -> dict:
    meta = _doctor_metadata(row.doctor)
    rx_code = f"RX-{row.issued_at:%Y}-{str(row.id).split('-')[0].upper()}"

    raw_meds = row.medicines if isinstance(row.medicines, list) else []
    medicines = []
    for idx, item in enumerate(raw_meds):
        if not isinstance(item, dict):
            continue
        name = str(item.get('name') or '').strip()
        if not name:
            continue
        frequency = str(item.get('frequency') or '').strip()
        medicines.append({
            'id': str(item.get('id') or f'med-{idx + 1}'),
            'name': name,
            'dosage': str(item.get('dosage') or '').strip(),
            'frequency': frequency,
            'duration': str(item.get('duration') or '').strip(),
            'instructions': str(item.get('instructions') or '').strip(),
            'time_slots': _infer_time_slots(frequency),
        })

    return {
        'id': str(row.id),
        'rx_code': rx_code,
        'consultation_id': str(row.consultation_id),
        'patient_id': row.patient_id,
        'patient_username': row.patient.username,
        'doctor_id': row.doctor_id,
        **meta,
        'diagnosis': row.diagnosis,
        'advice': row.advice or '',
        'status': row.status,
        'issued_at': row.issued_at.isoformat(),
        'updated_at': row.updated_at.isoformat(),
        'allergies': allergies if isinstance(allergies, list) else [],
        'medicines': medicines,
    }


def _patient_allergies(patient_id: int) -> list:
    ctx = PrescriptionContextPatientcontext.objects.filter(patient_id=patient_id).first()
    if ctx and isinstance(ctx.allergies, list):
        return ctx.allergies
    return []


class IssuedPrescriptionView(DoctorAccess, APIView):
    """Doctor endpoint to read, issue (send to mobile), or withdraw prescriptions."""

    def get(self, request):
        consultation_param = request.query_params.get('consultation')
        if consultation_param is not None:
            try:
                cid = uuid.UUID(str(consultation_param).strip())
            except ValueError:
                return Response({'detail': 'Invalid consultation UUID.'}, status=400)

            row = (
                PrescriptionContextIssuedprescription.objects
                .select_related('doctor', 'patient', 'consultation')
                .filter(consultation_id=cid, doctor=request.user)
                .first()
            )
            if not row:
                return Response({'prescription': None}, status=200)
            allergies = _patient_allergies(row.patient_id)
            return Response({'prescription': _serialize_issued_prescription(row, allergies)}, status=200)

        rows = (
            PrescriptionContextIssuedprescription.objects
            .select_related('doctor', 'patient', 'consultation')
            .filter(doctor=request.user)
            .order_by('-issued_at')[:30]
        )
        items = [_serialize_issued_prescription(row, _patient_allergies(row.patient_id)) for row in rows]
        return Response({'prescriptions': items}, status=200)

    def post(self, request):
        raw_cid = request.data.get('consultation_id')
        try:
            cid = uuid.UUID(str(raw_cid or '').strip())
        except ValueError:
            return Response({'detail': 'Valid consultation_id UUID is required.'}, status=400)

        consultation = (
            PrescriptionContextConsultation.objects
            .select_related('patient', 'doctor')
            .filter(id=cid, doctor=request.user)
            .first()
        )
        if not consultation:
            return Response({'detail': 'Consultation not found for this doctor account.'}, status=404)

        action = str(request.data.get('action') or 'issue').strip().lower()
        if action == 'withdraw':
            row = (
                PrescriptionContextIssuedprescription.objects
                .select_related('doctor', 'patient', 'consultation')
                .filter(consultation=consultation)
                .first()
            )
            if not row:
                return Response({'prescription': None}, status=200)
            row.status = 'withdrawn'
            row.updated_at = timezone.now()
            row.save(update_fields=['status', 'updated_at'])
            allergies = _patient_allergies(row.patient_id)
            return Response({'prescription': _serialize_issued_prescription(row, allergies)}, status=200)

        raw_meds = request.data.get('medicines')
        if not isinstance(raw_meds, list):
            return Response({'detail': 'medicines must be a list.'}, status=400)

        cleaned_meds = []
        for item in raw_meds:
            if not isinstance(item, dict):
                continue
            name = str(item.get('name') or '').strip()
            if not name:
                continue
            cleaned_meds.append({
                'name': name,
                'dosage': str(item.get('dosage') or '').strip(),
                'frequency': str(item.get('frequency') or '').strip(),
                'duration': str(item.get('duration') or '').strip(),
                'instructions': str(item.get('instructions') or '').strip(),
            })

        if not cleaned_meds:
            return Response({'detail': 'Add at least one medication before sending to the patient.'}, status=400)

        diagnosis = (str(request.data.get('diagnosis') or '').strip() or 'Clinical Consultation')[:200]
        advice = str(request.data.get('advice') or '').strip()
        now = timezone.now()

        row, created = PrescriptionContextIssuedprescription.objects.update_or_create(
            consultation=consultation,
            defaults={
                'doctor': request.user,
                'patient': consultation.patient,
                'diagnosis': diagnosis,
                'medicines': cleaned_meds,
                'advice': advice,
                'status': 'issued',
                'issued_at': now,
                'updated_at': now,
            },
        )
        row = (
            PrescriptionContextIssuedprescription.objects
            .select_related('doctor', 'patient', 'consultation')
            .get(pk=row.pk)
        )
        allergies = _patient_allergies(consultation.patient_id)
        return Response(
            {
                'message': 'Prescription sent to patient mobile app.',
                'prescription': _serialize_issued_prescription(row, allergies),
            },
            status=201 if created else 200,
        )


def _authenticate_mobile_or_session_user(request):
    if getattr(request, 'user', None) and request.user.is_authenticated:
        return request.user

    auth_header = request.headers.get('Authorization', '')
    if auth_header.startswith('Bearer '):
        token = auth_header.split('Bearer ', 1)[1].strip()
        parts = token.split('_')
        if len(parts) >= 2 and parts[0] == 'meditrack':
            try:
                uid = int(parts[1])
                return User.objects.filter(id=uid, is_active=True).first()
            except ValueError:
                return None
    return None


def patient_prescriptions_api(request):
    """Patient mobile/web GET endpoint returning active issued prescriptions."""
    if request.method != 'GET':
        return JsonResponse({'error': 'Method not allowed'}, status=405)

    user = _authenticate_mobile_or_session_user(request)
    if not user:
        response = JsonResponse({'error': 'Authentication required'}, status=401)
        response['Cache-Control'] = 'no-store'
        return response

    rows = (
        PrescriptionContextIssuedprescription.objects
        .select_related('doctor', 'patient', 'consultation')
        .filter(patient_id=user.id, status='issued')
        .order_by('-issued_at')[:20]
    )
    allergies = _patient_allergies(user.id)
    items = [_serialize_issued_prescription(row, allergies) for row in rows]
    response = JsonResponse(
        {'prescriptions': items, 'latest': items[0] if items else None},
        status=200,
    )
    response['Cache-Control'] = 'no-store'
    return response
