#!/bin/sh
set -e
echo "Running Alembic migrations for notification-service..."
alembic upgrade head
echo "Starting notification-service..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8006 --reload
