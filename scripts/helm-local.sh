
set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CLUSTER="incident-management-platform"
NAMESPACE="incident-management"
REGISTRY="ahlemsh"
TAG="local"

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'
log()  { echo -e "${GREEN}[helm-local]${NC} $1"; }
warn() { echo -e "${YELLOW}[warn]${NC} $1"; }
err()  { echo -e "${RED}[error]${NC} $1"; exit 1; }

BUILD_ALL=false
BUILD_SVC=""
RESET=false

# Charger le .env local pour les credentials (SMTP, Supabase, etc.)
[ -f "$ROOT/.env" ] && set -o allexport && source "$ROOT/.env" && set +o allexport

while [[ $# -gt 0 ]]; do
  case $1 in
    --build)   BUILD_ALL=true; shift ;;
    --service) BUILD_SVC="$2"; shift 2 ;;
    --reset)   RESET=true; shift ;;
    *) err "Argument inconnu: $1" ;;
  esac
done

# ── Reset ─────────────────────────────────────────────────────────────────────
if [ "$RESET" = true ]; then
  warn "Suppression du cluster et recréation..."
  k3d cluster delete "$CLUSTER" 2>/dev/null || true
  bash "$ROOT/scripts/k8s-setup.sh"
fi

# ── Vérifier le cluster ───────────────────────────────────────────────────────
kubectl config use-context "k3d-$CLUSTER" &>/dev/null || \
  err "Cluster k3d-$CLUSTER introuvable. Lancez: ./scripts/k8s-setup.sh"
kubectl get nodes &>/dev/null || err "Cluster non accessible."
log "Cluster k3d-$CLUSTER accessible ✅"

# ── Build images ───────────────────────────────────────────────────────────────
SERVICES=(api-gateway user-service incident-service dispatch-service notification-service)

build_and_import() {
  local svc=$1
  local ctx="$ROOT/services/$svc"
  [ "$svc" = "frontend" ] && ctx="$ROOT/frontend"
  local img="$REGISTRY/smartcity-$svc:$TAG"

  log "Build $img..."
  docker build -t "$img" "$ctx" --quiet
  log "Import $img dans k3d..."
  k3d image import "$img" -c "$CLUSTER" 2>&1 | grep -E "Successfully|Error" || true
  log "$svc ✅"
}

if [ "$BUILD_ALL" = true ]; then
  log "Build de toutes les images..."
  for svc in "${SERVICES[@]}" frontend; do
    build_and_import "$svc"
  done
elif [ -n "$BUILD_SVC" ]; then
  log "Build du service: $BUILD_SVC"
  build_and_import "$BUILD_SVC"
  kubectl rollout restart deployment/"$BUILD_SVC" -n "$NAMESPACE" 2>/dev/null || true
  log "Redémarrage de $BUILD_SVC ✅"
  echo ""
  kubectl get pods -n "$NAMESPACE" -l "app=$BUILD_SVC" 2>&1
  exit 0
fi

# ── Débloquer Helm si pending ─────────────────────────────────────────────────
HELM_STATUS=$(helm status smartcity -n "$NAMESPACE" -o json 2>/dev/null \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['info']['status'])" 2>/dev/null || echo "none")

if echo "$HELM_STATUS" | grep -q "pending"; then
  warn "Release bloquée ($HELM_STATUS) — rollback automatique..."
  LAST_OK=$(helm history smartcity -n "$NAMESPACE" -o json 2>/dev/null \
    | python3 -c "
import sys, json
revs = [r for r in json.load(sys.stdin) if r['status'] == 'deployed']
print(revs[-1]['revision'] if revs else 0)" 2>/dev/null || echo "0")

  if [ "$LAST_OK" != "0" ]; then
    helm rollback smartcity "$LAST_OK" -n "$NAMESPACE"
    log "Rollback vers révision $LAST_OK ✅"
  else
    helm uninstall smartcity -n "$NAMESPACE" 2>/dev/null || true
  fi
fi

# ── Helm upgrade ──────────────────────────────────────────────────────────────
log "Déploiement Helm (tag=$TAG, registry=$REGISTRY)..."

helm upgrade --install smartcity "$ROOT/k8s/helm/smartcity-chart" \
  --namespace "$NAMESPACE" \
  --create-namespace \
  --values "$ROOT/k8s/helm/smartcity-chart/values-dev.yaml" \
  --set imageTag="$TAG" \
  --set imagePullPolicy=Never \
  --set registry="$REGISTRY" \
  --set ingress.host=smartcity.localtest.me \
  --set ingress.frontendPort=8880 \
  --set ingress.tls.enabled=false \
  --set secrets.postgresUser=postgres \
  --set secrets.postgresPassword=smartcity123 \
  --set secrets.rabbitmqUser=smartcity \
  --set secrets.rabbitmqPassword=smartcity123 \
  --set secrets.jwtSecretKey=local_dev_secret_key \
  --set "secrets.smtpUsername=${SMTP_USERNAME:-}" \
  --set "secrets.smtpPassword=${SMTP_PASSWORD:-}" \
  --set "secrets.smtpFromEmail=${SMTP_FROM_EMAIL:-}" \
  --set "secrets.googleClientId=${GOOGLE_CLIENT_ID:-}" \
  --set "secrets.googleClientSecret=${GOOGLE_CLIENT_SECRET:-}" \
  --set "secrets.supabaseUrl=${SUPABASE_URL:-}" \
  --set "secrets.supabaseServiceKey=${SUPABASE_SERVICE_KEY:-}" \
  --timeout=5m

log "Déploiement Helm ✅"

# ── Attente des pods ──────────────────────────────────────────────────────────
log "Attente des pods..."
sleep 10
for svc in api-gateway frontend; do
  kubectl rollout status deployment/$svc -n "$NAMESPACE" --timeout=2m 2>/dev/null || \
    warn "$svc pas encore prêt"
done

# ── Status ────────────────────────────────────────────────────────────────────
echo ""
log "═══════════════════════════════════════"
log "   Smart City — Helm local"
log "═══════════════════════════════════════"
kubectl get pods -n "$NAMESPACE"
echo ""
echo -e "  ${CYAN}Frontend${NC}  → http://smartcity.localtest.me:8880/citizen/"
echo -e "  ${CYAN}API Docs${NC}  → http://smartcity.localtest.me:8880/api/docs"
echo ""
log "Reconstruire un service après modification du code :"
echo "  ./scripts/helm-local.sh --service incident-service"
