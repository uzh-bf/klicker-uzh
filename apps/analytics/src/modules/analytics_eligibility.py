"""Eligibility and publication fencing shared by the learning analytics writers."""

from __future__ import annotations

from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Any

import pandas as pd


# Keep this value aligned with the server-owned participant data-use disclosure.
# Server source: packages/util/src/participantAccountDataUse.ts
CURRENT_ANALYTICS_DISCLOSURE_VERSION = "2026-09-08"
ANALYTICS_ELIGIBILITY_GENERATION_ID = 0
ANALYTICS_ADVISORY_LOCK = (1279340545, 0)


class AnalyticsEligibilityChanged(RuntimeError):
    """Raised when eligibility changed while an analytics result was computed."""


class AnalyticsEligibilityRequired(RuntimeError):
    """Raised when a writer is called without an explicit eligibility context."""


@dataclass(frozen=True)
class EligibleParticipant:
    participant_id: str
    learning_analytics_choice_at: datetime


@dataclass(frozen=True)
class AnalyticsEligibilityContext:
    generation: int
    disclosure_version: str
    participants: tuple[EligibleParticipant, ...]

    @property
    def participant_ids(self) -> tuple[str, ...]:
        return tuple(participant.participant_id for participant in self.participants)

    @property
    def choice_at_by_participant(self) -> dict[str, datetime]:
        return {
            participant.participant_id: participant.learning_analytics_choice_at for participant in self.participants
        }


_ELIGIBLE_PARTICIPANTS_QUERY = """
SELECT
  p."id" AS "participantId",
  p."learningAnalyticsChoiceAt" AS "choiceAt"
FROM "Participant" AS p
WHERE p."learningAnalyticsConsent" IS TRUE
  AND p."learningAnalyticsChoiceAt" IS NOT NULL
  AND p."learningAnalyticsDisclosureVersion" = $1
  AND NOT EXISTS (
    SELECT 1
    FROM "ParticipantAnalyticsWithdrawal" AS withdrawal
    WHERE withdrawal."participantId" = p."id"
      AND withdrawal."completedAt" IS NULL
  )
"""

_ADVISORY_LOCK_QUERY = "SELECT pg_advisory_xact_lock(CAST($1 AS integer), CAST($2 AS integer))"


def _as_utc_datetime(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        parsed = value
    elif isinstance(value, date):
        parsed = datetime.combine(value, datetime.min.time())
    elif isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    else:
        return None

    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _participant_row(row: Any) -> tuple[str, datetime] | None:
    participant_id = _value(row, "participantId")
    choice_at = _value(row, "choiceAt")
    parsed_choice_at = _as_utc_datetime(choice_at)
    if participant_id is None or parsed_choice_at is None:
        return None
    return str(participant_id), parsed_choice_at


def _value(value: Any, key: str) -> Any:
    if isinstance(value, Mapping):
        return value.get(key)
    return getattr(value, key, None)


def _read_generation(db: Any) -> int:
    row = db.analyticseligibilitygeneration.find_unique(where={"id": ANALYTICS_ELIGIBILITY_GENERATION_ID})
    if row is None:
        return 0
    generation = _value(row, "generation")
    return 0 if generation is None else int(generation)


def capture_analytics_eligibility(
    db: Any,
    disclosure_version: str = CURRENT_ANALYTICS_DISCLOSURE_VERSION,
) -> AnalyticsEligibilityContext:
    """Capture generation and the current eligible participant cohort before reads."""

    generation = _read_generation(db)
    rows = db.query_raw(_ELIGIBLE_PARTICIPANTS_QUERY, disclosure_version)
    participants = []
    for row in rows:
        participant = _participant_row(row)
        if participant is not None:
            participants.append(EligibleParticipant(*participant))

    return AnalyticsEligibilityContext(
        generation=generation,
        disclosure_version=disclosure_version,
        participants=tuple(participants),
    )


def ensure_analytics_eligibility(
    db: Any,
    eligibility: AnalyticsEligibilityContext | None,
) -> AnalyticsEligibilityContext:
    """Capture a context for direct computation entry points, before their reads."""

    return eligibility if eligibility is not None else capture_analytics_eligibility(db)


def filter_records_by_eligibility(
    records: Iterable[Mapping[str, Any]],
    eligibility: AnalyticsEligibilityContext,
) -> list[Mapping[str, Any]]:
    """Keep only opted-in, disclosed, non-pending, prospective response records."""

    choice_at_by_participant = eligibility.choice_at_by_participant
    filtered: list[Mapping[str, Any]] = []
    for record in records:
        participant_id = record.get("participantId")
        choice_at = choice_at_by_participant.get(str(participant_id))
        created_at = _as_utc_datetime(record.get("createdAt"))
        if choice_at is not None and created_at is not None and created_at >= choice_at:
            filtered.append(record)
    return filtered


def _performance_rows(
    responses: Iterable[Mapping[str, Any]],
    eligibility: AnalyticsEligibilityContext,
) -> list[Mapping[str, Any]]:
    """Never publish correctness rates for a partial attempt history."""
    choices = eligibility.choice_at_by_participant
    rows = []
    for response in responses:
        choice = choices.get(str(response.get("participantId")))
        first = _as_utc_datetime(response.get("createdAt"))
        if choice is None or first is None:
            continue
        if first >= choice:
            rows.append(response)
            continue
        last = _as_utc_datetime(response.get("lastAnsweredAt"))
        if last is not None and last >= choice:
            # Detail scores include multipliers and rounding. They cannot
            # recover exact first/last correctness for all question types.
            raise AnalyticsEligibilityRequired("Correctness spans the analytics choice boundary")
    return rows


def summarize_eligible_attempts(
    attempts: Iterable[Mapping[str, Any]],
    eligibility: AnalyticsEligibilityContext,
) -> list[dict[str, Any]]:
    """Count attempts and sum scores within the current consent interval."""
    summaries: dict[tuple[str, int], dict[str, Any]] = {}
    for attempt in filter_records_by_eligibility(attempts, eligibility):
        key = (str(attempt["participantId"]), attempt["elementInstanceId"])
        created_at = _as_utc_datetime(attempt["createdAt"])
        if created_at is None:
            continue
        summary = summaries.setdefault(
            key,
            {
                "id": attempt["id"],
                "participantId": key[0],
                "elementInstanceId": key[1],
                "createdAt": created_at,
                "trialsCount": 0,
                "totalScore": 0.0,
            },
        )
        summary["trialsCount"] += 1
        summary["totalScore"] += attempt["score"]
        summary["createdAt"] = min(summary["createdAt"], created_at)
    return list(summaries.values())


def filter_activity_by_eligibility(
    activity: Mapping[str, Any],
    eligibility: AnalyticsEligibilityContext,
) -> dict[str, Any]:
    """Copy an activity while removing ineligible response rows before totals."""

    filtered_activity = dict(activity)
    filtered_stacks = []
    for stack in activity.get("stacks", []):
        filtered_stack = dict(stack)
        filtered_elements = []
        for element in stack.get("elements", []):
            filtered_element = dict(element)
            filtered_element["responses"] = (
                summarize_eligible_attempts(element["detailResponses"], eligibility)
                if element.get("detailResponses") is not None
                else _performance_rows(element.get("responses") or [], eligibility)
            )
            filtered_elements.append(filtered_element)
        filtered_stack["elements"] = filtered_elements
        filtered_stacks.append(filtered_stack)
    filtered_activity["stacks"] = filtered_stacks
    filtered_activity["responses"] = (
        summarize_eligible_attempts(activity["responseDetails"], eligibility)
        if activity.get("responseDetails") is not None
        else filter_records_by_eligibility(activity.get("responses") or [], eligibility)
    )
    return filtered_activity


def filter_dataframe_by_eligibility(
    dataframe: Any,
    eligibility: AnalyticsEligibilityContext,
) -> Any:
    """Apply the same prospective filter to a dataframe before aggregation."""

    if dataframe.empty:
        return dataframe
    if "participantId" not in dataframe or "createdAt" not in dataframe:
        return dataframe.iloc[0:0]

    choices = pd.to_datetime(
        dataframe["participantId"].astype(str).map(eligibility.choice_at_by_participant),
        utc=True,
    )
    created_at = pd.to_datetime(dataframe["createdAt"].map(_as_utc_datetime), utc=True)
    return dataframe.loc[choices.notna() & created_at.notna() & (created_at >= choices)].copy()


def filter_current_participant_analytics(dataframe: Any, eligibility: AnalyticsEligibilityContext) -> Any:
    """Exclude summaries with missing provenance or a previous choice, even on the same day."""
    if dataframe.empty or "participantId" not in dataframe or "sourceChoiceAt" not in dataframe:
        return dataframe.iloc[0:0]

    choices = pd.to_datetime(dataframe["participantId"].astype(str).map(eligibility.choice_at_by_participant), utc=True)
    sources = pd.to_datetime(dataframe["sourceChoiceAt"], utc=True, errors="coerce")
    return dataframe.loc[choices.notna() & (choices == sources)].copy()


def filter_dataframe_by_participants(
    dataframe: Any,
    eligibility: AnalyticsEligibilityContext,
) -> Any:
    """Keep derived rows for the captured participant cohort."""

    if dataframe.empty or "participantId" not in dataframe:
        return dataframe.iloc[0:0]

    participant_ids = set(eligibility.participant_ids)
    return dataframe.loc[dataframe["participantId"].astype(str).isin(participant_ids)].copy()


def load_course_question_responses(
    db: Any,
    course_id: str,
    eligibility: AnalyticsEligibilityContext,
) -> list[dict[str, Any]]:
    """Load lifetime correctness only for wholly eligible attempt histories."""

    if not eligibility.participant_ids:
        return []

    responses = db.questionresponse.find_many(
        where={
            "courseId": course_id,
            "participantId": {"in": list(eligibility.participant_ids)},
        }
    )
    return [dict(row) for row in _performance_rows((response.dict() for response in responses), eligibility)]


def _validate_participants(
    db: Any,
    eligibility: AnalyticsEligibilityContext,
) -> None:
    rows = db.query_raw(_ELIGIBLE_PARTICIPANTS_QUERY, eligibility.disclosure_version)
    current_choices = {}
    for row in rows:
        current = _participant_row(row)
        if current is not None:
            current_choices[current[0]] = current[1]

    # Completing a pending withdrawal can admit an opted-back-in participant
    # without updating the choice generation.
    if current_choices != eligibility.choice_at_by_participant:
        raise AnalyticsEligibilityChanged("Participant eligibility or choice changed during computation")


def validate_analytics_eligibility(
    db: Any,
    eligibility: AnalyticsEligibilityContext,
    course_ids: Iterable[str],
) -> None:
    """Validate the captured scope while the caller holds the shared lock.

    The publication boundary carries the course identifiers, but course-level
    activation does not exist on this branch yet, so the revalidation covers
    the eligibility generation and the participant cohort only. The course loop
    lands together with the course activation layer.
    """

    if _read_generation(db) != eligibility.generation:
        raise AnalyticsEligibilityChanged("Analytics eligibility generation changed during computation")

    _validate_participants(db, eligibility)


def publish_analytics(
    db: Any,
    eligibility: AnalyticsEligibilityContext | None,
    course_ids: Iterable[str],
    write: Callable[[Any], None],
    *,
    retire_empty_scope: bool = False,
) -> None:
    """Publish one family atomically after revalidating the captured scope.

    Course validity is intentionally not set here. The parent coordinator owns
    the final all-families completion boundary and must set it only after every
    required computation has succeeded.
    """

    if eligibility is None:
        raise AnalyticsEligibilityRequired("Analytics publication requires an eligibility context")
    if not eligibility.participant_ids and not retire_empty_scope:
        return

    course_ids = tuple(dict.fromkeys(str(course_id) for course_id in course_ids))

    with db.tx(
        max_wait=timedelta(seconds=10),
        timeout=timedelta(seconds=60),
    ) as transaction:
        transaction.execute_raw(
            _ADVISORY_LOCK_QUERY,
            ANALYTICS_ADVISORY_LOCK[0],
            ANALYTICS_ADVISORY_LOCK[1],
        )
        validate_analytics_eligibility(transaction, eligibility, course_ids)
        write(transaction)
