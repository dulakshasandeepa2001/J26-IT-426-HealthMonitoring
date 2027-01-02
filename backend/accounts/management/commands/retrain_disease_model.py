import json
from django.core.management.base import BaseCommand
from model.continual_learning import retrain_disease_model


class Command(BaseCommand):
    help = (
        "Retrain the MediTrack disease prediction model using base clinical data "
        "plus doctor-confirmed cases (Champion vs Challenger validation gate)."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--force",
            action="store_true",
            help="Force retraining and promotion even if no new pending cases exist.",
        )
        parser.add_argument(
            "--min-cases",
            type=int,
            default=1,
            help="Minimum pending doctor-confirmed cases required to trigger retraining (default: 1).",
        )

    def handle(self, *args, **options):
        result = retrain_disease_model(
            triggered_by="management_command",
            force=bool(options["force"]),
            min_new_cases=int(options["min_cases"]),
        )
        self.stdout.write(json.dumps(result, indent=2))
