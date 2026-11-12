#!/usr/bin/env bash
# =============================================================================
# Smart City — Script de développement local (sans Docker)
# Lance tous les microservices + le frontend en parallèle
# =============================================================================
set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

# Couleurs pour les logs
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
BLUE='\033[0;34m'; CYAN='\033[0;36m'; NC='\033[0m'

log() { echo -e "${GREEN}[dev]${NC} $1"; }
warn() { echo -e "${YELLOW}[warn]${NC} $1"; }
err() { echo -e "${RED}[error]${NC} $1"; }

# shellcheck source=load-env.sh
. "$ROOT/scripts/load-env.sh"

# Charger .env si présent
if [ -f "$ROOT/.env" ]; then
  load_env_file "$ROOT/.env"
  log "Fichier .env chargé"
else
  warn ".env introuvable — utilisation des valeurs par défaut"
fi

# Valeurs par défaut
export POSTGRES_HOST=${POSTGRES_HOST:-localhost}
export POSTGRES_PORT=${POSTGRES_PORT:-5432}
export POSTGRES_USER=${POSTGRES_USER:-postgres}
export POSTGRES_PASSWORD=${POSTGRES_PASSWORD:-}
export POSTGRES_DB=${POSTGRES_DB:-smartcity_db}
export RABBITMQ_HOST=${RABBITMQ_HOST:-localhost}
export RABBITMQ_PORT=${RABBITMQ_PORT:-5672}
export RABBITMQ_USER=${RABBITMQ_USER:-smartcity}
export RABBITMQ_PASSWORD=${RABBITMQ_PASSWORD:-change_me}
export ENVIRONMENT=${ENVIRONMENT:-development}
export LOG_LEVEL=${LOG_LEVEL:-INFO}

# Tableau des services: "nom:port:dossier"
SERVICES=(
  "api-gateway:8000:services/api-gateway"
  "user-service:8001:services/user-service"
  "incident-service:8002:services/incident-service"
  "dispatch-service:8005:services/dispatch-service"
  "notification-service:8006:services/notification-service"
)

# PIDs pour cleanup
PIDS=()

cleanup() {
  echo ""
  log "Arrêt de tous les services..."
  for pid in "${PIDS[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
  wait
  log "Tous les services arrêtés."
  exit 0
}
trap cleanup SIGINT SIGTERM

# ── Installer les dépendances si nécessaire ──────────────────────────────────
setup_venv() {
  local dir="$1"
  if [ ! -d "$dir/.venv" ]; then
    log "Création du venv pour $dir..."
    python3.12 -m venv "$dir/.venv"
    "$dir/.venv/bin/pip" install --quiet --upgrade pip
    "$dir/.venv/bin/pip" install --quiet -r "$dir/requirements.txt"
  fi
}

# ── Lancer un service ────────────────────────────────────────────────────────
start_service() {
  local name="$1"
  local port="$2"
  local dir="$ROOT/$3"

  setup_venv "$dir"

  if [ "$name" = "incident-service" ]; then
    log "Application des migrations d'incident-service..."
    (cd "$dir" && "$dir/.venv/bin/alembic" upgrade head)
  fi

  log "Démarrage de ${CYAN}$name${NC} sur le port ${BLUE}$port${NC}..."

  (cd "$dir" && "$dir/.venv/bin/uvicorn" app.main:app \
    --host 0.0.0.0 \
    --port "$port" \
    --reload \
    --reload-dir "$dir" \
    --log-level "$(echo "$LOG_LEVEL" | tr '[:upper:]' '[:lower:]')" \
    2>&1 | sed "s/^/[${name}] /") &

  PIDS+=($!)
}

# ── Vérifier PostgreSQL ──────────────────────────────────────────────────────
log "Vérification de PostgreSQL ($POSTGRES_HOST:$POSTGRES_PORT)..."
if ! pg_isready -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -q 2>/dev/null; then
  err "PostgreSQL n'est pas disponible sur $POSTGRES_HOST:$POSTGRES_PORT"
  err "Lance: brew services start postgresql@16"
  exit 1
fi
log "PostgreSQL ✅"

# ── Vérifier RabbitMQ ────────────────────────────────────────────────────────
log "Vérification de RabbitMQ ($RABBITMQ_HOST:$RABBITMQ_PORT)..."
if ! nc -z "$RABBITMQ_HOST" "$RABBITMQ_PORT" 2>/dev/null; then
  warn "RabbitMQ n'est pas disponible — les services démarreront quand même"
  warn "Lance: brew services start rabbitmq"
else
  log "RabbitMQ ✅"
fi

echo ""
log "═══════════════════════════════════════════"
log "   Smart City — Démarrage en mode dev"
log "═══════════════════════════════════════════"

# ── Synchroniser le .env racine vers chaque service ─────────────────────────
for svc in user-service incident-service dispatch-service notification-service api-gateway; do
  cp "$ROOT/.env" "$ROOT/services/$svc/.env" 2>/dev/null || true
done
log ".env synchronisé dans tous les services"

# ── Lancer tous les services backend ────────────────────────────────────────
for entry in "${SERVICES[@]}"; do
  IFS=':' read -r name port dir <<< "$entry"
  start_service "$name" "$port" "$dir"
  sleep 0.3   # léger délai pour éviter les conflits de log
done

# ── Lancer le frontend ───────────────────────────────────────────────────────
FRONTEND_DIR="$ROOT/frontend"
if [ -d "$FRONTEND_DIR" ]; then
  log "Démarrage du ${CYAN}frontend${NC}..."

  # Installer pnpm si absent
  if ! command -v pnpm &>/dev/null; then
    warn "pnpm non trouvé — installation via npm..."
    npm install -g pnpm --silent
  fi

  # Installer les dépendances npm si node_modules absent
  if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
    log "Installation des dépendances frontend (pnpm install)..."
    (cd "$FRONTEND_DIR" && pnpm install --silent)
  fi

  # Lancer les 3 apps en parallèle
  for app in citizen technician admin; do
    local_port=$( [ "$app" = "citizen" ] && echo 3000 || ( [ "$app" = "technician" ] && echo 3001 || echo 3002 ) )
    (cd "$FRONTEND_DIR" && pnpm --filter "@smartcity/$app" dev) \
      2>&1 | sed "s/^/[${app}] /" &
    PIDS+=($!)
  done
fi

echo ""
log "Tous les services sont lancés ! URLs:"
echo -e "  ${CYAN}API Gateway${NC}   → http://localhost:8000"
echo -e "  ${CYAN}API Docs${NC}      → http://localhost:8000/docs"
echo -e "  ${CYAN}Citoyen${NC}       → http://localhost:3000"
echo -e "  ${CYAN}Technicien${NC}    → http://localhost:3001"
echo -e "  ${CYAN}Admin${NC}         → http://localhost:3002"
echo ""
log "Ctrl+C pour tout arrêter"
echo ""

# Attendre
wait

