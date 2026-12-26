from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='ExposureConsent',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('granted', models.BooleanField(default=False)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('user', models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name='exposure_consent', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'db_table': 'exposure_consents',
            },
        ),
        migrations.CreateModel(
            name='ExposureLocationSample',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('client_record_id', models.CharField(max_length=128)),
                ('latitude', models.FloatField()),
                ('longitude', models.FloatField()),
                ('recorded_at', models.DateTimeField()),
                ('accuracy_m', models.FloatField(default=0.0)),
                ('data_mode', models.CharField(default='real', max_length=16)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='exposure_locations', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'db_table': 'exposure_location_samples',
                'ordering': ['-recorded_at'],
                'constraints': [
                    models.UniqueConstraint(fields=('user', 'client_record_id'), name='uniq_user_client_location_record'),
                ],
            },
        ),
        migrations.CreateModel(
            name='ExposureAnalysis',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('disease_code', models.CharField(max_length=64)),
                ('analysed_at', models.DateTimeField(auto_now=True)),
                ('model_score', models.FloatField(blank=True, null=True)),
                ('model_version', models.CharField(default='matara-logistic-v1', max_length=64)),
                ('exposure_summary', models.JSONField(default=dict)),
                ('data_mode', models.CharField(default='real', max_length=16)),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='exposure_analyses', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'db_table': 'exposure_analyses',
                'ordering': ['-analysed_at'],
            },
        ),
    ]
