from django.urls import path

from .views import FormularyView, MedicineScreeningView

urlpatterns = [
    path('formulary/', FormularyView.as_view(), name='six-condition-formulary'),
    path('consultations/<uuid:consultation_id>/medicine-screening/', MedicineScreeningView.as_view(),
         name='medicine-screening'),
]
