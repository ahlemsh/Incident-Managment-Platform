#!/bin/sh
set -e
echo "Running Alembic migrations for incident-service..."
alembic upgrade head
echo "Starting incident-service..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8002 --reload
