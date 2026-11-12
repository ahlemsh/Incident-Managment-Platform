#!/usr/bin/env bash
# =============================================================================
# Smart City — Migrations Alembic (dev local)
# Lance les migrations pour tous les services
# =============================================================================
set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

GREEN='\033[0;32m'; RED='\033[0;31m'; CYAN='\033[0;36m'; NC='\033[0m'
log() { echo -e "${GREEN}[migrate]${NC} $1"; }
err() { echo -e "${RED}[error]${NC} $1"; exit 1; }

# shellcheck source=load-env.sh
. "$ROOT/scripts/load-env.sh"
[ -f "$ROOT/.env" ] && load_env_file "$ROOT/.env"

export POSTGRES_HOST=${POSTGRES_HOST:-localhost}
export POSTGRES_PORT=${POSTGRES_PORT:-5432}
export POSTGRES_USER=${POSTGRES_USER:-postgres}
export POSTGRES_PASSWORD=${POSTGRES_PASSWORD:-}
export POSTGRES_DB=${POSTGRES_DB:-smartcity_db}

SERVICES=(
  "user-service"
  "incident-service"
  "dispatch-service"
  "notification-service"
)

ACTION=${1:-upgrade}   # upgrade | downgrade | revision | current | history

for svc in "${SERVICES[@]}"; do
  dir="$ROOT/services/$svc"
  venv="$dir/.venv"

  # Créer venv si absent
  if [ ! -d "$venv" ]; then
    log "Création du venv pour $svc..."
    python3.12 -m venv "$venv"
    "$venv/bin/pip" install --quiet --upgrade pip
    "$venv/bin/pip" install --quiet -r "$dir/requirements.txt"
  fi

  alembic_args=("$ACTION")
  if [ -n "${2:-}" ]; then
    alembic_args+=("$2")
  fi

  log "[$svc] alembic ${alembic_args[*]}..."
  (cd "$dir" && "$venv/bin/alembic" "${alembic_args[@]}") \
    && log "${CYAN}$svc${NC} ✅" \
    || err "$svc a échoué"
done

log "Toutes les migrations terminées ✅"
