from datetime import datetime

from ..analytics_eligibility import (
    AnalyticsEligibilityContext,
    AnalyticsEligibilityRequired,
    filter_dataframe_by_participants,
    publish_analytics,
)


def save_participant_analytics(
    db,
    df_analytics,
    timestamp,
    analytics_type="DAILY",
    eligibility: AnalyticsEligibilityContext | None = None,
):
    if df_analytics.empty:
        return
    if analytics_type not in ["DAILY", "WEEKLY", "MONTHLY", "COURSE"]:
        raise ValueError("Unknown analytics type: {}".format(analytics_type))
    if eligibility is None:
        raise AnalyticsEligibilityRequired("Analytics publication requires an eligibility context")

    df_analytics = filter_dataframe_by_participants(df_analytics, eligibility)
    if df_analytics.empty:
        return

    computedAt = datetime.now().strftime("%Y-%m-%d") + "T00:00:00.000Z"
    course_ids = tuple(dict.fromkeys(str(course_id) for course_id in df_analytics["courseId"].dropna()))

    choices = eligibility.choice_at_by_participant
    period = "1970-01-01T00:00:00.000Z" if analytics_type == "COURSE" else timestamp

    def write(transaction):
        for _, row in df_analytics.iterrows():
            totals = {
                "computedAt": computedAt,
                "sourceChoiceAt": choices[str(row["participantId"])],
                "trialsCount": row["trialsCount"],
                "responseCount": row["responseCount"],
                "totalScore": row["totalScore"],
                "totalPoints": row["totalPoints"],
                "totalXp": row["totalXp"],
                "meanCorrectCount": row["meanCorrectCount"],
                "meanPartialCorrectCount": row["meanPartialCount"],
                "meanWrongCount": row["meanWrongCount"],
            }
            if analytics_type == "COURSE":
                for field in ("firstCorrectCount", "firstWrongCount", "lastCorrectCount", "lastWrongCount"):
                    totals[field] = row[field]

            transaction.participantanalytics.upsert(
                where={
                    "type_courseId_participantId_timestamp": {
                        "type": analytics_type,
                        "courseId": row["courseId"],
                        "participantId": row["participantId"],
                        "timestamp": period,
                    }
                },
                data={
                    "create": {
                        **totals,
                        "type": analytics_type,
                        "timestamp": period,
                        "participant": {"connect": {"id": row["participantId"]}},
                        "course": {"connect": {"id": row["courseId"]}},
                    },
                    "update": totals,
                },
            )

    publish_analytics(db, eligibility, course_ids, write)
