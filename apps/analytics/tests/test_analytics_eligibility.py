import unittest
from datetime import datetime, timedelta, timezone
import re
import sys
from pathlib import Path
from unittest.mock import ANY

import pandas as pd

sys.path.insert(0, str(Path(__file__).parents[1] / "src"))

from modules import analytics_eligibility as eligibility_module


PARTICIPANT_ID = "00000000-0000-0000-0000-000000000001"
CHOICE_AT = datetime(2026, 9, 1, tzinfo=timezone.utc)
# Source of the server-owned disclosure version below:
# packages/util/src/participantAccountDataUse.ts
PARTICIPANT_DATA_USE_SOURCE = Path(__file__).parents[3] / "packages" / "util" / "src" / "participantAccountDataUse.ts"


def _read_server_disclosure_version():
    """Read the server-owned version so cross-language drift fails this suite."""

    match = re.search(
        r"PARTICIPANT_DATA_USE_DISCLOSURE_VERSION\s*=\s*'([^']+)'",
        PARTICIPANT_DATA_USE_SOURCE.read_text(encoding="utf-8"),
    )
    if match is None:
        raise RuntimeError("PARTICIPANT_DATA_USE_DISCLOSURE_VERSION is missing from participantAccountDataUse.ts")
    return match.group(1)


SERVER_DISCLOSURE_VERSION = _read_server_disclosure_version()


class _Model:
    def __init__(self, row=None, rows=None):
        self.row = row
        self.rows = rows or []
        self.find_unique_calls = []
        self.find_many_calls = []

    def find_unique(self, *, where):
        self.find_unique_calls.append(where)
        return self.row

    def find_many(self, *, where):
        self.find_many_calls.append(where)
        return self.rows


class _Transaction:
    def __init__(self, generation, participant_rows):
        self.analyticseligibilitygeneration = _Model({"generation": generation})
        self.participant_rows = participant_rows
        self.events = []

    def execute_raw(self, query, *parameters):
        self.events.append(("lock", query, parameters))

    def query_raw(self, query, *parameters):
        self.events.append(("validate", query, parameters))
        return self.participant_rows


class _TransactionContext:
    def __init__(self, transaction):
        self.transaction = transaction

    def __enter__(self):
        return self.transaction

    def __exit__(self, exc_type, exc_value, traceback):
        return False


class _Database:
    def __init__(self, generation=0, participant_rows=None):
        self.analyticseligibilitygeneration = _Model(None)
        self.generation = generation
        self.participant_rows = participant_rows or []
        self.transactions = []
        self.tx_parameters = None

    def query_raw(self, query, *parameters):
        self.eligibility_query = query
        self.eligibility_parameters = parameters
        return [{"participantId": PARTICIPANT_ID, "choiceAt": CHOICE_AT}]

    def tx(self, *, max_wait, timeout):
        if not isinstance(max_wait, (int, timedelta)) or not isinstance(timeout, (int, timedelta)):
            raise TypeError("Prisma transaction bounds must be int or timedelta values")
        self.tx_parameters = (max_wait, timeout)
        transaction = _Transaction(self.generation, self.participant_rows)
        self.transactions.append(transaction)
        return _TransactionContext(transaction)


class AnalyticsEligibilityTests(unittest.TestCase):
    def setUp(self):
        self.context = eligibility_module.AnalyticsEligibilityContext(
            generation=0,
            disclosure_version=SERVER_DISCLOSURE_VERSION,
            participants=(eligibility_module.EligibleParticipant(PARTICIPANT_ID, CHOICE_AT),),
        )

    def test_capture_defaults_missing_generation_and_binds_disclosure(self):
        database = _Database()

        captured = eligibility_module.capture_analytics_eligibility(database)

        self.assertEqual(captured.generation, 0)
        self.assertEqual(captured.participant_ids, (PARTICIPANT_ID,))
        self.assertEqual(database.eligibility_parameters, (SERVER_DISCLOSURE_VERSION,))
        self.assertIn("NOT EXISTS", database.eligibility_query)
        self.assertIn("completedAt", database.eligibility_query)
        self.assertIn("$1", database.eligibility_query)

    def test_prospective_filter_keeps_choice_boundary_only(self):
        records = [
            {
                "participantId": PARTICIPANT_ID,
                "createdAt": "2026-08-31T23:59:59Z",
            },
            {
                "participantId": PARTICIPANT_ID,
                "createdAt": "2026-09-01T00:00:00Z",
            },
            {
                "participantId": "objector",
                "createdAt": "2026-09-02T00:00:00Z",
            },
        ]

        filtered = eligibility_module.filter_records_by_eligibility(records, self.context)

        self.assertEqual(len(filtered), 1)
        self.assertEqual(filtered[0]["createdAt"], "2026-09-01T00:00:00Z")

    def test_progress_and_activity_count_only_retries_since_the_current_choice(self):
        def attempt(attempt_id, days, score):
            return {
                "id": attempt_id,
                "participantId": PARTICIPANT_ID,
                "elementInstanceId": 7,
                "createdAt": CHOICE_AT + timedelta(days=days),
                "score": score,
            }

        attempts = [attempt(1, -1, 10), attempt(3, 1, 4), attempt(2, 0, 2)]
        activity = {
            "stacks": [{"elements": [{"detailResponses": attempts}]}],
            "responseDetails": attempts,
        }
        result = eligibility_module.filter_activity_by_eligibility(activity, self.context)
        for rows in (result["responses"], result["stacks"][0]["elements"][0]["responses"]):
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["trialsCount"], 2)
            self.assertEqual(rows[0]["totalScore"], 6)
            self.assertEqual(rows[0]["createdAt"], CHOICE_AT)

    def test_correctness_must_not_include_or_silently_drop_cross_boundary_retries(self):
        response = {
            "participantId": PARTICIPANT_ID,
            "createdAt": CHOICE_AT - timedelta(days=1),
            "lastAnsweredAt": CHOICE_AT,
        }
        activity = {"stacks": [{"elements": [{"responses": [response]}]}]}
        with self.assertRaises(eligibility_module.AnalyticsEligibilityRequired):
            eligibility_module.filter_activity_by_eligibility(activity, self.context)

    def test_publication_locks_before_validating_and_writing(self):
        database = _Database(
            participant_rows=[
                {"participantId": PARTICIPANT_ID, "choiceAt": CHOICE_AT},
            ]
        )
        events = []

        def write(transaction):
            events.append("write")

        eligibility_module.publish_analytics(database, self.context, ("course-1",), write)

        self.assertEqual(events, ["write"])
        self.assertEqual(
            database.tx_parameters,
            (timedelta(seconds=10), timedelta(seconds=60)),
        )
        self.assertEqual(
            database.transactions[0].events,
            [
                (
                    "lock",
                    "SELECT pg_advisory_xact_lock(CAST($1 AS integer), CAST($2 AS integer))",
                    eligibility_module.ANALYTICS_ADVISORY_LOCK,
                ),
                ("validate", ANY, (SERVER_DISCLOSURE_VERSION,)),
            ],
        )

    def test_dataframe_filter_preserves_prospective_boundaries_and_index(self):
        records = [
            {"participantId": PARTICIPANT_ID, "createdAt": "2026-08-31T23:59:59Z"},
            {"participantId": PARTICIPANT_ID, "createdAt": "2026-09-01T02:00:00+02:00"},
            {"participantId": "objector", "createdAt": CHOICE_AT},
            {"participantId": PARTICIPANT_ID, "createdAt": None},
            {"participantId": PARTICIPANT_ID, "createdAt": "invalid"},
            {"participantId": PARTICIPANT_ID, "createdAt": CHOICE_AT + timedelta(days=1)},
        ]
        dataframe = pd.DataFrame(records, index=[4, 4, 8, 9, 10, 11])
        filtered = eligibility_module.filter_dataframe_by_eligibility(dataframe, self.context)
        self.assertEqual(filtered.index.tolist(), [4, 11])
        self.assertEqual(
            filtered.to_dict("records"), list(eligibility_module.filter_records_by_eligibility(records, self.context))
        )
        self.assertTrue(
            eligibility_module.filter_dataframe_by_eligibility(dataframe.drop(columns="createdAt"), self.context).empty
        )

    def test_publication_validates_the_whole_captured_cohort_once(self):
        second_id = "00000000-0000-0000-0000-000000000002"
        context = eligibility_module.AnalyticsEligibilityContext(
            0,
            SERVER_DISCLOSURE_VERSION,
            (self.context.participants[0], eligibility_module.EligibleParticipant(second_id, CHOICE_AT)),
        )
        rows = [
            {"participantId": second_id, "choiceAt": CHOICE_AT},
            {"participantId": PARTICIPANT_ID, "choiceAt": CHOICE_AT},
        ]
        database = _Database(participant_rows=rows)
        writes = []
        eligibility_module.publish_analytics(database, context, ("course-1",), lambda _: writes.append(True))
        self.assertEqual(writes, [True])
        self.assertEqual(len([event for event in database.transactions[0].events if event[0] == "validate"]), 1)
        for changed_rows in (
            rows[:1],
            # Cleanup can finish after a participant opts back in, admitting a
            # previously pending participant without another choice change.
            [*rows, {"participantId": "returning", "choiceAt": CHOICE_AT}],
            [rows[0], {"participantId": PARTICIPANT_ID, "choiceAt": CHOICE_AT + timedelta(seconds=1)}],
        ):
            with self.subTest(rows=changed_rows):
                writes.clear()
                with self.assertRaises(eligibility_module.AnalyticsEligibilityChanged):
                    eligibility_module.publish_analytics(
                        _Database(participant_rows=changed_rows), context, ("course-1",), lambda _: writes.append(True)
                    )
                self.assertEqual(writes, [])

    def test_synthetic_doubles_reject_unsupported_prisma_keywords(self):
        model = _Model()
        with self.assertRaises(TypeError):
            model.find_unique(where={"id": "course-1"}, select={"id": True})
        with self.assertRaises(TypeError):
            model.find_many(where={}, select={"id": True})

        database = _Database()
        with self.assertRaises(TypeError):
            database.tx(max_wait=10_000, timeout=60_000, unsupported=True)

    def test_generation_drift_aborts_without_writing_and_empty_cohort_is_noop(self):
        changed_database = _Database(
            generation=1,
            participant_rows=[
                {"participantId": PARTICIPANT_ID, "choiceAt": CHOICE_AT},
            ],
        )
        writes = []

        with self.assertRaises(eligibility_module.AnalyticsEligibilityChanged):
            eligibility_module.publish_analytics(
                changed_database,
                self.context,
                ("course-1",),
                lambda transaction: writes.append("write"),
            )

        self.assertEqual(writes, [])

        empty_database = _Database()
        empty_context = eligibility_module.AnalyticsEligibilityContext(
            0,
            SERVER_DISCLOSURE_VERSION,
            (),
        )
        eligibility_module.publish_analytics(
            empty_database,
            empty_context,
            ("course-1",),
            lambda transaction: writes.append("unexpected write"),
        )
        self.assertEqual(empty_database.transactions, [])


if __name__ == "__main__":
    unittest.main()
