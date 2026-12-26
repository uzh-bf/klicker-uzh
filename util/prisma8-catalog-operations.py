#!/usr/bin/env python3
"""Emit review-only rawSql operation objects from a synthetic catalog inventory.

The source must be a fresh PostgreSQL database built by the existing Prisma 7
history. This tool generates JSON on stdout; it does not connect to a database,
modify a migration, or execute SQL. Review every definition and operation before
inserting it into an unpublished candidate baseline.
"""

import argparse
import csv
import json


ORDER = {"check": 0, "partial_index": 1, "function": 2, "trigger": 3, "view": 4}


def identifier(value):
    return '"' + value.replace('"', '""') + '"'


def literal(value):
    return "'" + value.replace("'", "''") + "'"


def build_operation(row):
    kind, relation, name, definition = (
        row[key] for key in ("kind", "relation", "name", "definition")
    )
    if not name or not definition:
        raise ValueError("Missing catalog object name or definition")
    table = "public." + identifier(relation)
    regclass = literal(table) + "::regclass"

    if kind == "check":
        source = (
            f"FROM pg_constraint WHERE conrelid = {regclass} "
            f"AND conname = {literal(name)} AND contype = 'c'"
        )
        getter = "pg_get_constraintdef(oid)"
        ddl = f"ALTER TABLE {table} ADD CONSTRAINT {identifier(name)} {definition}"
    elif kind == "partial_index":
        source = (
            "FROM pg_index WHERE indexrelid = "
            f"to_regclass({literal('public.' + identifier(name))}) "
            f"AND indrelid = {regclass} AND indpred IS NOT NULL"
        )
        getter = "pg_get_indexdef(indexrelid)"
        ddl = definition
    elif kind == "function":
        source = f"FROM pg_proc WHERE oid = to_regprocedure({literal('public.' + name)})"
        getter = "pg_get_functiondef(oid)"
        ddl = definition
    elif kind == "trigger":
        source = (
            f"FROM pg_trigger WHERE tgrelid = {regclass} "
            f"AND tgname = {literal(name)} AND NOT tgisinternal"
        )
        getter = "pg_get_triggerdef(oid)"
        ddl = definition
    elif kind == "view":
        # Klicker's existing UserActivities object is an ordinary view. The
        # inventory also detects materialized views, but don't silently turn
        # those into ordinary views in a generated migration.
        if name != "UserActivities" or relation:
            raise ValueError(f"Review unsupported view object: {name}")
        source = (
            "FROM pg_class WHERE oid = "
            f"to_regclass({literal('public.' + identifier(name))}) AND relkind = 'v'"
        )
        getter = "pg_get_viewdef(oid)"
        ddl = f"CREATE VIEW public.{identifier(name)} AS {definition}"
    else:
        raise ValueError(f"Unrecognized catalog object: {kind}")

    # These operations are for a fresh, unpublished baseline only. A check
    # constraint may reject existing data; don't use this as a live repair.
    return {
        "id": f"preserve.{kind}.{relation}.{name}",
        "label": f"Preserve {kind} {relation} {name}",
        "operationClass": "additive",
        "target": {"id": "postgres"},
        "precheck": [
            {
                "description": "object absent",
                "sql": f"SELECT NOT EXISTS (SELECT 1 {source})",
            }
        ],
        "execute": [{"description": "create original object", "sql": ddl}],
        "postcheck": [
            {
                "description": "exact catalog definition present",
                "sql": f"SELECT EXISTS (SELECT 1 {source} AND {getter} = {literal(definition)})",
            }
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inventory", help="CSV from prisma8-schema-parity.sql")
    args = parser.parse_args()
    with open(args.inventory, encoding="utf-8", newline="") as source:
        reader = csv.DictReader(source)
        if reader.fieldnames != ["kind", "relation", "name", "definition"]:
            raise ValueError("Unexpected catalog inventory columns")
        rows = list(reader)
    if any(row["kind"] not in (*ORDER, "enum") for row in rows):
        raise ValueError("Unknown catalog object kind; review before generating")
    # Enums are handled by the canonical schema, not re-created through rawSql.
    candidates = sorted(
        (row for row in rows if row["kind"] != "enum"),
        key=lambda row: (ORDER[row["kind"]], row["relation"], row["name"]),
    )
    operations = [build_operation(row) for row in candidates]
    if len({op["id"] for op in operations}) != len(operations):
        raise ValueError("Duplicate catalog operation IDs")
    print(json.dumps(operations, indent=2))


if __name__ == "__main__":
    main()
