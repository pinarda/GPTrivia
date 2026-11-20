from django.db import migrations
import jsonfield.fields


class Migration(migrations.Migration):

    dependencies = [
        ('GPTrivia', '0051_mergedpresentation_source_round_ids_and_replace_action'),
    ]

    operations = [
        migrations.AddField(
            model_name='mergedpresentation',
            name='median_score_assignments',
            field=jsonfield.fields.JSONField(blank=True, default=dict),
        ),
    ]
