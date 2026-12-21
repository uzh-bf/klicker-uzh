import pandas as pd

from ..analytics_eligibility import (
    AnalyticsEligibilityContext,
    ensure_analytics_eligibility,
    filter_current_participant_analytics,
)


def convert_to_df(analytics):
    # convert the database query result into a pandas dataframe
    rows = []
    for item in analytics:
        rows.append(dict(item))

    return pd.DataFrame(rows)


def load_participant_analytics(
    db,
    timestamp,
    analytics_type,
    verbose=False,
    eligibility: AnalyticsEligibilityContext | None = None,
):
    eligibility = ensure_analytics_eligibility(db, eligibility)
    if not eligibility.participant_ids:
        return pd.DataFrame()

    participant_analytics = db.participantanalytics.find_many(
        where={
            "timestamp": timestamp,
            "type": analytics_type,
            "participantId": {"in": list(eligibility.participant_ids)},
        },
    )

    if verbose:
        # Print the first participant analytics
        print("Found {} analytics for timestamp {}".format(len(participant_analytics), timestamp))

    # convert the analytics to a dataframe
    df_loaded_analytics = convert_to_df(participant_analytics)

    return filter_current_participant_analytics(df_loaded_analytics, eligibility)
