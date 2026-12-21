from datetime import datetime

from ..analytics_eligibility import AnalyticsEligibilityContext, publish_analytics


def save_aggregated_analytics(
    db,
    df_analytics,
    timestamp,
    analytics_type="DAILY",
    eligibility: AnalyticsEligibilityContext | None = None,
    *,
    previous=(),
):
    if analytics_type not in ["DAILY", "WEEKLY", "MONTHLY", "COURSE"]:
        raise ValueError("Unknown analytics type: {}".format(analytics_type))
    empty = df_analytics is None or df_analytics.empty
    course_ids = set() if empty else set(df_analytics["courseId"].astype(str))
    retired = [row for row in previous if str(row.courseId) not in course_ids]
    if empty and not retired:
        return

    computedAt = datetime.now().strftime("%Y-%m-%d") + "T00:00:00.000Z"
    course_ids.update(str(row.courseId) for row in retired)

    def write(transaction):
        # Retire only the versions observed before the input read. A newer
        # publication for the same course and period must survive.
        if retired:
            transaction.aggregatedanalytics.delete_many(
                where={
                    "type": analytics_type,
                    "timestamp": timestamp,
                    "OR": [{"courseId": row.courseId, "id": row.id, "updatedAt": row.updatedAt} for row in retired],
                },
            )
        if empty:
            return

        # create daily / weekly / monthly analytics entries for all participants
        if analytics_type in ["DAILY", "WEEKLY", "MONTHLY"]:
            for _, row in df_analytics.iterrows():
                totals = {
                    "computedAt": computedAt,
                    "participantCount": row["participantCount"],
                    "responseCount": row["responseCount"],
                    "totalScore": row["totalScore"],
                    "totalPoints": row["totalPoints"],
                    "totalXp": row["totalXp"],
                }
                transaction.aggregatedanalytics.upsert(
                    where={
                        "type_courseId_timestamp": {
                            "type": analytics_type,
                            "courseId": row["courseId"],
                            "timestamp": timestamp,
                        }
                    },
                    data={
                        "create": {
                            "type": analytics_type,
                            "timestamp": timestamp,
                            **totals,
                            # TODO: set this value correctly for rolling updates in production code
                            # (cannot be computed for past learning analytics -> therefore set to invalid value)
                            "totalElementsAvailable": -1,
                            "course": {"connect": {"id": row["courseId"]}},
                        },
                        "update": totals,
                    },
                )

        # create or update course-wide aggregated analytics entries
        elif analytics_type == "COURSE":
            for _, row in df_analytics.iterrows():
                course = transaction.course.find_unique_or_raise(
                    where={"id": row["courseId"]},
                    include={
                        "practiceQuizzes": {
                            "include": {
                                "stacks": {
                                    "include": {"elements": True},
                                }
                            }
                        },
                        "microLearnings": {
                            "include": {
                                "stacks": {
                                    "include": {"elements": True},
                                }
                            }
                        },
                    },
                )
                course = dict(course)

                # add all the number of elements in all practice quizzes and microlearnings together
                totalElementsAvailable = 0
                for practice_quiz in course["practiceQuizzes"]:
                    pq_dict = dict(practice_quiz)
                    for stack in pq_dict["stacks"]:
                        stack_dict = dict(stack)
                        totalElementsAvailable += len(stack_dict["elements"])
                for microlearning in course["microLearnings"]:
                    ml_dict = dict(microlearning)
                    for stack in ml_dict["stacks"]:
                        stack_dict = dict(stack)
                        totalElementsAvailable += len(stack_dict["elements"])

                transaction.aggregatedanalytics.upsert(
                    where={
                        "type_courseId_timestamp": {
                            "type": analytics_type,
                            "courseId": row["courseId"],
                            "timestamp": timestamp,
                        }
                    },
                    data={
                        "create": {
                            "type": analytics_type,
                            "timestamp": timestamp,
                            "computedAt": computedAt,
                            "participantCount": row["participantCount"],
                            "responseCount": row["responseCount"],
                            "totalScore": row["totalScore"],
                            "totalPoints": row["totalPoints"],
                            "totalXp": row["totalXp"],
                            "totalElementsAvailable": totalElementsAvailable,
                            "course": {"connect": {"id": row["courseId"]}},
                        },
                        "update": {
                            "computedAt": computedAt,
                            "participantCount": row["participantCount"],
                            "responseCount": row["responseCount"],
                            "totalScore": row["totalScore"],
                            "totalPoints": row["totalPoints"],
                            "totalXp": row["totalXp"],
                            "totalElementsAvailable": totalElementsAvailable,
                        },
                    },
                )

    publish_analytics(db, eligibility, course_ids, write, retire_empty_scope=empty)
