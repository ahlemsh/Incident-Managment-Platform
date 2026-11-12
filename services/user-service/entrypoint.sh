#!/bin/sh
set -e
echo "Running Alembic migrations for user-service..."
alembic upgrade head
echo "Starting user-service..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
