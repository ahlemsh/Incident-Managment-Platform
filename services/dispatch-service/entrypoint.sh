#!/bin/sh
set -e
echo "Running Alembic migrations for dispatch-service..."
alembic upgrade head
echo "Starting dispatch-service..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8005 --reload
