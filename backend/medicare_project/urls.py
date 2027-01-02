"""
URL configuration for medicare_project project.
"""
from django.contrib import admin
from django.urls import path, include
from accounts.views import (
    create_user, get_users, get_doctor, login_user, current_session, logout_user,
    get_pending_doctors, approve_doctor, reject_doctor,
    mobile_login, mobile_me, mobile_logout,
    check_doctor_availability, book_appointment, get_my_queue,
    set_doctor_availability, get_doctor_live_availability,
    get_doctor_queue, update_appointment_status, cancel_appointment,
    get_patient_appointments,
    medical_officer_login_api, medical_officer_dashboard_data, medical_officer_submit_notice,
    verify_slmc_registration_api,
    password_reset_api, patient_recovery_sync_api,
)
from taskcreate.views import create_task, health_check, get_tasks, delete_task
from triage.views import submit_triage, doctor_triage_queue, mark_triage_reviewed, analyze_ppg_video
from exposure_ml.views import (
    exposure_consent,
    exposure_locations,
    exposure_analyses,
    confirm_diagnosis,
    exposure_hotspots,
)
from model.api_views import (
    analyze_voice_consultation_api,
    rank_medicines_api,
    rag_recommend_medicines_api,
    ml_record_feedback_api,
    ml_retrain_api,
    ml_learning_status_api,
)
from prescription_context.issued_views import patient_prescriptions_api
from accounts.family_views import (
    save_family_profile_api,
    get_family_tree_api,
    sync_location_tracking_api,
    get_location_exposure_api,
    add_lab_record_api,
    get_all_lab_records_api,
    get_patient_lab_records_api,
)

urlpatterns = [
    path('admin/', admin.site.urls),
    path("create-user/", create_user),
    path("get-users/", get_users),
    path("login/", login_user),
    path("session/", current_session),
    path("logout/", logout_user),
    path("get-doctor/", get_doctor),
    path("create-task/", create_task),
    path("health-check/", health_check),
    path("get-tasks/", get_tasks),
    path("delete-task/<int:task_id>/", delete_task),
    path("pending-doctors/", get_pending_doctors),
    path("approve-doctor/<int:pk>/", approve_doctor),
    path("reject-doctor/<int:pk>/", reject_doctor),
    
    # Mobile Auth Endpoints
    path("mobile/auth/login/", mobile_login),
    path("mobile/auth/me/", mobile_me),
    path("mobile/auth/logout/", mobile_logout),
    path("password-reset/", password_reset_api),
    path("api/patient/recovery-sync/", patient_recovery_sync_api),

    # Appointment Queue System Endpoints
    path("api/appointments/availability/", check_doctor_availability),
    path("api/appointments/book/", book_appointment),
    path("api/appointments/my-queue/", get_my_queue),
    path("api/appointments/update-status/", update_appointment_status),
    path("api/appointments/cancel/", cancel_appointment),
    path("api/patient/my-appointments/", get_patient_appointments),
    path("api/patient/my-prescriptions/", patient_prescriptions_api),

    # Doctor Live Availability & Queue Management
    path("api/doctor/set-availability/", set_doctor_availability),
    path("api/doctor/get-availability/", get_doctor_live_availability),
    path("api/doctor/availability/", get_doctor_live_availability),
    path("api/doctor/queue/", get_doctor_queue),
    path("api/doctor/verify-slmc/", verify_slmc_registration_api),

    # AI Voice Analysis & Clinical RAG Medicine Recommendation Endpoints
    path('api/consultation/analyze-voice/', analyze_voice_consultation_api, name='analyze_voice_consultation'),
    path('api/consultation/rank-medicines/', rank_medicines_api, name='rank_medicines'),
    path('api/consultation/rag-recommend/', rag_recommend_medicines_api, name='rag_recommend_medicines'),

    # Continual Learning (Self-Learning Disease Model) Endpoints
    path('api/ml/feedback/', ml_record_feedback_api, name='ml_record_feedback'),
    path('api/ml/retrain/', ml_retrain_api, name='ml_retrain'),
    path('api/ml/status/', ml_learning_status_api, name='ml_learning_status'),

    # Medical Officer / Public Health Inspector (PHI) Endpoints
    path("api/medical-officer/login/", medical_officer_login_api),
    path("api/medical-officer/dashboard-data/", medical_officer_dashboard_data),
    path("api/medical-officer/submit-notice/", medical_officer_submit_notice),

    # Family Tree, Location Tracking & Laboratory Data Endpoints
    path("api/patient/family-tree/save/", save_family_profile_api),
    path("api/patient/family-tree/<int:patient_id>/", get_family_tree_api),
    path("api/mobile/location/sync/", sync_location_tracking_api),
    path("api/mobile/location/exposure/<int:patient_id>/", get_location_exposure_api),
    path("api/lab/records/", get_all_lab_records_api),
    path("api/lab/records/add/", add_lab_record_api),
    path("api/lab/records/<int:patient_id>/", get_patient_lab_records_api),

    # Ransara's Prescription Intelligence Endpoints
    path("api/prescription/", include("prescription_context.urls")),
    path("api/prescription/", include("medicine_knowledge.urls")),
    path("api/prescription/", include("prescription_review.urls")),
    path("api/prescription/", include("prescription_drafts.urls")),

    # Mobile 15s PPG Video & AI Triage Endpoints
    path("api/triage/submit/", submit_triage),
    path("api/triage/analyze-video/", analyze_ppg_video),
    path("api/triage/doctor-queue/", doctor_triage_queue),
    path("api/triage/<int:assessment_id>/review/", mark_triage_reviewed),

    # Mobile Exposure & ML Scoring Endpoints
    path("api/exposure/consent/", exposure_consent),
    path("api/exposure/locations/", exposure_locations),
    path("api/exposure/analyses/", exposure_analyses),
    path("api/exposure/confirm-diagnosis/", confirm_diagnosis),
    path("api/exposure/hotspots/", exposure_hotspots),
]

