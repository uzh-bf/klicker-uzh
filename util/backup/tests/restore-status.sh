#!/usr/bin/env bash
# The restore scripts use fixed /tmp paths and cleanup traps. Give the test its
# own filesystem and no network, and expose only the tracked script directories.
set -euo pipefail
backup_dir=$(cd "$(dirname "$0")/.." && pwd)
docker run --rm --network none -i \
    -v "$backup_dir/advanced:/scripts:ro" \
    -v "$backup_dir/lib:/libraries:ro" \
    --entrypoint bash postgres:15 -seu <<'CASES'
mkdir -p /test/backup/{advanced,lib} /test/bin
cd /test
cp /scripts/{restore-db-infisical,restore-orchestrator}.sh backup/advanced/
cp /libraries/_restore-common.sh backup/lib/
export PATH="/test/bin:$PATH"
# Supply the external dependencies with synthetic outcomes. The actual database
# command and orchestrator run as shipped, including their exit handling.
for cmd in git jq pg_isready; do ln -s /bin/true "/test/bin/$cmd"; done
cat > bin/infisical <<'SH'
#!/bin/bash
echo synthetic
SH
cat > bin/pg_restore <<'SH'
#!/bin/bash
echo postgres >> /test/events
exit "$PG_STATUS"
SH
cat > backup/advanced/restore-redis-infisical.sh <<'SH'
#!/bin/bash
echo "redis-${2:-main}" >> /test/events
SH
chmod +x bin/{infisical,pg_restore} backup/advanced/restore-redis-infisical.sh
cat > backup/lib/_verify-dump-file.sh <<'SH'
init_restore_environment() { :; }
check_database_tools() { :; }
decrypt_dump_if_needed() { echo "$1"; }
validate_dump_file() { :; }
validate_database_env() { :; }
build_pg_connection_string() { echo synthetic; }
SH
cat > backup/lib/_verify-restore.sh <<'SH'
verify_klicker_database_restore() { echo verify >> /test/events; return "$VERIFY_STATUS"; }
SH
touch synthetic.gpg
export VALIDATED_DB_DUMP=/test/synthetic.gpg VALIDATED_REDIS_DUMP=synthetic VALIDATED_REDIS_ASSESSMENT_DUMP=synthetic
source backup/advanced/restore-orchestrator.sh stg
update_operation_state() { :; }

check_case() {
    export PG_STATUS="$1" VERIFY_STATUS="$2"
    local expected_status="$3" expected_events="$4" status=0
    : > /test/events
    (execute_coordinated_restore /test/state) > /test/output 2>&1 || status=$?
    if [[ "$status" != "$expected_status" || "$(paste -sd, /test/events)" != "$expected_events" ]]; then
        cat /test/output /test/events >&2
        exit 1
    fi
}
check_case 7 0 1 postgres
check_case 0 1 1 postgres,verify
check_case 0 0 0 postgres,verify,redis-main,redis-assessment
echo "All three coordinated restore cases passed."
CASES
