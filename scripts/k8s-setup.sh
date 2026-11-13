#!/usr/bin/env bash
# =============================================================================
# Smart City — Setup cluster k3d + déploiement Helm
# Usage: ./scripts/k8s-setup.sh [--reset]
#
# Ce script:
#   1. Crée le cluster k3d
#   2. Installe nginx ingress
#   3. Crée le namespace + secrets
#   4. Installe le chart Helm
# =============================================================================
set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CLUSTER_NAME="incident-management-platform"
NAMESPACE="incident-management"
CHART_DIR="$ROOT/k8s/helm/smartcity-chart"
VALUES_DEV="$CHART_DIR/values-dev.yaml"

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; NC='\033[0m'
log()  { echo -e "${GREEN}[k8s]${NC} $1"; }
warn() { echo -e "${YELLOW}[warn]${NC} $1"; }
err()  { echo -e "${RED}[error]${NC} $1"; exit 1; }

# Charger .env
[ -f "$ROOT/.env" ] && set -o allexport && source "$ROOT/.env" && set +o allexport

# ── Vérifier les dépendances ─────────────────────────────────────────────────
for cmd in k3d kubectl helm docker; do
  command -v "$cmd" &>/dev/null || err "$cmd n'est pas installé. Installez-le d'abord."
done
log "Dépendances OK (k3d, kubectl, helm, docker) ✅"

# ── Reset si demandé ─────────────────────────────────────────────────────────
if [ "${1:-}" = "--reset" ]; then
  warn "Suppression du cluster existant..."
  k3d cluster delete "$CLUSTER_NAME" 2>/dev/null || true
fi

# ── 1. Créer le cluster k3d ──────────────────────────────────────────────────
if k3d cluster list | grep -q "$CLUSTER_NAME"; then
  log "Cluster '$CLUSTER_NAME' déjà existant — skip création"
else
  log "Création du cluster k3d '$CLUSTER_NAME' (1 server + 2 agents)..."
  k3d cluster create --config "$ROOT/k8s/cluster/k3d-config.yaml"
  log "Cluster créé ✅"
fi

kubectl config use-context "k3d-$CLUSTER_NAME"

# ── 2. Installer nginx ingress ───────────────────────────────────────────────
log "Installation de nginx ingress controller..."
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/controller-v1.10.1/deploy/static/provider/cloud/deploy.yaml

log "Attente du démarrage d'ingress-nginx..."
kubectl wait --namespace ingress-nginx \
  --for=condition=ready pod \
  --selector=app.kubernetes.io/component=controller \
  --timeout=120s
log "Ingress nginx prêt ✅"

# ── 3. Namespace ─────────────────────────────────────────────────────────────
kubectl get namespace "$NAMESPACE" &>/dev/null || kubectl create namespace "$NAMESPACE"
log "Namespace '$NAMESPACE' prêt ✅"

# ── 4. Créer le Secret (depuis .env) ─────────────────────────────────────────
log "Création des secrets Kubernetes..."
kubectl create secret generic incident-secrets \
  --namespace "$NAMESPACE" \
  --from-literal=POSTGRES_USER="${POSTGRES_USER:-postgres}" \
  --from-literal=POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-change_me}" \
  --from-literal=RABBITMQ_USER="${RABBITMQ_USER:-smartcity}" \
  --from-literal=RABBITMQ_PASSWORD="${RABBITMQ_PASSWORD:-change_me}" \
  --from-literal=JWT_SECRET_KEY="${JWT_SECRET_KEY:-change_me}" \
  --from-literal=JWT_ALGORITHM="HS256" \
  --from-literal=JWT_ACCESS_TOKEN_EXPIRE_MINUTES="60" \
  --from-literal=JWT_REFRESH_TOKEN_EXPIRE_DAYS="30" \
  --from-literal=SMTP_USERNAME="${SMTP_USERNAME:-}" \
  --from-literal=SMTP_PASSWORD="${SMTP_PASSWORD:-}" \
  --from-literal=SMTP_FROM_EMAIL="${SMTP_FROM_EMAIL:-}" \
  --from-literal=GOOGLE_CLIENT_ID="${GOOGLE_CLIENT_ID:-}" \
  --from-literal=GOOGLE_CLIENT_SECRET="${GOOGLE_CLIENT_SECRET:-}" \
  --from-literal=SUPABASE_URL="${SUPABASE_URL:-}" \
  --from-literal=SUPABASE_SERVICE_KEY="${SUPABASE_SERVICE_KEY:-}" \
  --dry-run=client -o yaml | kubectl apply -f -
log "Secrets créés ✅"

# ── 5. Déployer avec Helm ────────────────────────────────────────────────────
log "Déploiement du chart Helm..."

# Récupérer le GITHUB_USERNAME depuis values-dev.yaml ou demander
REGISTRY=$(grep "registry:" "$VALUES_DEV" | awk '{print $2}')
if echo "$REGISTRY" | grep -q "YOUR_GITHUB"; then
  read -p "Entrez votre GitHub username: " GH_USER
  sed -i.bak "s|registry: ghcr.io/YOUR_GITHUB_USERNAME|registry: ghcr.io/$GH_USER|" "$VALUES_DEV"
  rm -f "$VALUES_DEV.bak"
  log "Registry mis à jour: ghcr.io/$GH_USER"
fi

# Pour dev local: utiliser les images locales avec k3d image import
# ou des images depuis GHCR après le premier push CI
if helm list -n "$NAMESPACE" | grep -q "smartcity"; then
  log "Mise à jour du chart..."
  helm upgrade smartcity "$CHART_DIR" \
    --namespace "$NAMESPACE" \
    --values "$VALUES_DEV" \
    --set "secrets.postgresUser=${POSTGRES_USER:-postgres}" \
    --set "secrets.postgresPassword=${POSTGRES_PASSWORD:-change_me}" \
    --set "secrets.rabbitmqUser=${RABBITMQ_USER:-smartcity}" \
    --set "secrets.rabbitmqPassword=${RABBITMQ_PASSWORD:-change_me}" \
    --set "secrets.jwtSecretKey=${JWT_SECRET_KEY:-change_me}" \
    --wait --timeout=5m
else
  log "Installation initiale du chart..."
  helm install smartcity "$CHART_DIR" \
    --namespace "$NAMESPACE" \
    --values "$VALUES_DEV" \
    --set "secrets.postgresUser=${POSTGRES_USER:-postgres}" \
    --set "secrets.postgresPassword=${POSTGRES_PASSWORD:-change_me}" \
    --set "secrets.rabbitmqUser=${RABBITMQ_USER:-smartcity}" \
    --set "secrets.rabbitmqPassword=${RABBITMQ_PASSWORD:-change_me}" \
    --set "secrets.jwtSecretKey=${JWT_SECRET_KEY:-change_me}" \
    --wait --timeout=5m
fi

log "Déploiement Helm terminé ✅"

# ── Status ───────────────────────────────────────────────────────────────────
echo ""
log "═══════════════════════════════════════════"
log "   Smart City — Cluster k3d opérationnel"
log "═══════════════════════════════════════════"
kubectl get pods -n "$NAMESPACE"
echo ""
log "URLs d'accès:"
echo -e "  ${CYAN}Frontend${NC}  → http://smartcity.localtest.me"
echo -e "  ${CYAN}API${NC}       → http://smartcity.localtest.me/api/docs"
echo ""
log "Commandes utiles:"
echo "  kubectl get pods -n smartcity"
echo "  kubectl logs -f deploy/api-gateway -n smartcity"
echo "  helm upgrade smartcity ./k8s/helm/smartcity-chart -n smartcity -f k8s/helm/smartcity-chart/values-dev.yaml"
