from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0011_user_gender'),
    ]

    operations = [
        migrations.AddField(
            model_name='doctorliveavailability',
            name='session_started_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]
