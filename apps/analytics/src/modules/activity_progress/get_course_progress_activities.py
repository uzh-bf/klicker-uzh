from ..analytics_eligibility import (
    AnalyticsEligibilityContext,
    ensure_analytics_eligibility,
    filter_activity_by_eligibility,
)


def get_course_progress_activities(
    db,
    course_id,
    eligibility: AnalyticsEligibilityContext | None = None,
):
    eligibility = ensure_analytics_eligibility(db, eligibility)

    pqs = db.practicequiz.find_many(
        where={"courseId": course_id},
        include={"stacks": {"include": {"elements": True}}, "responseDetails": True},
    )
    pqs = [filter_activity_by_eligibility(x.dict(), eligibility) for x in pqs]

    mls = db.microlearning.find_many(
        where={"courseId": course_id},
        include={"stacks": {"include": {"elements": True}}, "responseDetails": True},
    )
    mls = [filter_activity_by_eligibility(x.dict(), eligibility) for x in mls]

    return pqs, mls
