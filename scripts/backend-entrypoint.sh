#!/bin/bash
set -eu

cleanup() {
    kill "$gateway_pid" "$user_pid" "$incident_pid" "$dispatch_pid" "$notification_pid" 2>/dev/null || true
}

trap cleanup INT TERM EXIT

(
    cd /app/services/user-service
    ./entrypoint.sh
) &
user_pid=$!

(
    cd /app/services/incident-service
    ./entrypoint.sh
) &
incident_pid=$!

(
    cd /app/services/dispatch-service
    ./entrypoint.sh
) &
dispatch_pid=$!

(
    cd /app/services/notification-service
    ./entrypoint.sh
) &
notification_pid=$!

(
    cd /app/services/api-gateway
    exec uvicorn app.main:app --host 0.0.0.0 --port 8000
) &
gateway_pid=$!

wait -n "$gateway_pid" "$user_pid" "$incident_pid" "$dispatch_pid" "$notification_pid"
exit 1
