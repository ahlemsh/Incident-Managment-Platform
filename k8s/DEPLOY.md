# Déploiement Kubernetes — Smart City (Helm)

Le projet utilise **Helm** pour déployer sur Kubernetes (k3d en local).  
Un seul script gère tout : `scripts/helm-local.sh`

---

## Prérequis

Installez ces outils une seule fois :

```bash
brew install k3d kubectl helm
# Docker doit être installé et lancé (OrbStack ou Docker Desktop)
```

---

## Démarrage rapide

### 1. Cloner et configurer

```bash
git clone https://github.com/VOTRE_ORG/smart_city.git
cd smart_city
cp .env.example .env
# Éditer .env et renseigner au minimum SMTP_USERNAME, SMTP_PASSWORD, SMTP_FROM_EMAIL
```

### 2. Créer le cluster k3d

```bash
./scripts/k8s-setup.sh
```

Ce script crée le cluster `smartcity` avec les ports `8880:80` et `8843:443`,
installe nginx ingress, le namespace et les secrets depuis votre `.env`.

### 3. Construire les images et déployer

**Premier lancement — build + déploiement :**

```bash
./scripts/helm-local.sh --build
```

**Lancements suivants (images déjà construites) :**

```bash
./scripts/helm-local.sh
```

### 4. Accéder à l'application

Ajoutez cette ligne dans `/etc/hosts` si elle n'y est pas :

```
127.0.0.1 smartcity.localtest.me
```

Puis ouvrez dans le navigateur :

| Page | URL |
|------|-----|
| Frontend citoyen | http://smartcity.localtest.me:8880/citizen/ |
| Frontend technicien | http://smartcity.localtest.me:8880/technician/ |
| Frontend admin | http://smartcity.localtest.me:8880/admin/ |
| API Docs (Swagger) | http://smartcity.localtest.me:8880/api/docs |

> Le port `8880` est nécessaire car le port `80` est utilisé par OrbStack/Docker sur macOS.

---

## Commandes du quotidien

### Voir l'état des pods

```bash
kubectl get pods -n smartcity
```

### Logs d'un service

```bash
kubectl logs -f deploy/api-gateway -n smartcity
kubectl logs -f deploy/user-service -n smartcity
kubectl logs -f deploy/incident-service -n smartcity
```

### Reconstruire un seul service après modification du code

```bash
./scripts/helm-local.sh --service user-service
./scripts/helm-local.sh --service incident-service
./scripts/helm-local.sh --service frontend
# etc.
```

### Redémarrer un service sans rebuild

```bash
kubectl rollout restart deployment/incident-service -n smartcity
```

### Accès RabbitMQ (interface de management)

```bash
kubectl port-forward svc/rabbitmq 15672:15672 -n smartcity
```
→ http://localhost:15672 (login : `smartcity` / `smartcity123`)

### Tout supprimer et recommencer

```bash
./scripts/helm-local.sh --reset --build
```

---

## Structure du chart Helm

```
k8s/helm/smartcity-chart/
├── Chart.yaml            ← métadonnées du chart
├── values.yaml           ← valeurs par défaut (production)
├── values-dev.yaml       ← surcharges pour le dev local
├── values-https.yaml     ← surcharges pour HTTPS/DuckDNS
└── templates/
    ├── configmap.yaml    ← ConfigMap app + postgres init SQL + RabbitMQ config
    ├── secret.yaml       ← Secret (mots de passe, tokens)
    ├── database.yaml     ← PostgreSQL StatefulSet + Service
    ├── broker.yaml       ← RabbitMQ StatefulSet + Service
    ├── app.yaml          ← Deployments + Services (tous les microservices + frontend)
    ├── ingress.yaml      ← Ingress nginx (HTTP + HTTPS optionnel)
    └── hpa.yaml          ← Horizontal Pod Autoscaler
```

---

## Résolution de problèmes

### `Error: another operation (install/upgrade/rollback) is in progress`

Helm est bloqué sur une release en état `pending`. Le script `helm-local.sh` le gère
automatiquement. Si vous lancez Helm manuellement :

```bash
# Trouver la dernière révision stable
helm history smartcity -n smartcity

# Rollback vers cette révision (ex: révision 5)
helm rollback smartcity 5 -n smartcity
```

### Pods en `ImagePullBackOff`

Les images locales ne sont pas dans k3d. Relancez avec `--build` :

```bash
./scripts/helm-local.sh --build
```

### Pods en `CrashLoopBackOff`

Vérifiez les logs :

```bash
kubectl logs deploy/user-service -n smartcity --tail=30
```

Cause fréquente : mauvais mot de passe PostgreSQL dans le secret.
Le script `helm-local.sh` utilise `postgres` / `smartcity123` — assurez-vous
que le volume PostgreSQL a été initialisé avec ces mêmes credentials.
En cas de doute, faites un reset complet : `./scripts/helm-local.sh --reset --build`

### L'email de confirmation n'arrive pas

Vérifiez que votre `.env` contient un **App Password Gmail** (pas votre mot de passe normal) :

```
SMTP_USERNAME=votre.email@gmail.com
SMTP_PASSWORD=xxxx xxxx xxxx xxxx   # 16 caractères, généré dans Google Account → Sécurité → Mots de passe d'application
SMTP_FROM_EMAIL=votre.email@gmail.com
```

Puis relancez `./scripts/helm-local.sh` pour mettre à jour le secret.

---

## CI/CD (GitHub Actions)

Le pipeline `.github/workflows/ci.yml` se déclenche sur chaque push sur `main` :

1. **Tests** — pytest sur chaque service (en parallèle)
2. **Build & Push** — images Docker vers Docker Hub
3. **Deploy** — `helm upgrade` sur le cluster via le runner self-hosted

### Secrets GitHub requis

| Secret | Description |
|--------|-------------|
| `DOCKERHUB_USERNAME` | Username Docker Hub |
| `DOCKERHUB_TOKEN` | Token Docker Hub |
| `DUCKDNS_TOKEN` | Token DuckDNS (https://www.duckdns.org) |
| `LETSENCRYPT_EMAIL` | Email pour Let's Encrypt |
| `SONAR_TOKEN` | Token SonarQube (Settings → Security → Tokens) |
| `SONAR_HOST_URL` | URL de votre instance SonarQube (ex: http://192.168.x.x:9000) |
| `GRAFANA_PASSWORD` | Mot de passe admin Grafana |
| `POSTGRES_USER` | Utilisateur PostgreSQL |
| `POSTGRES_PASSWORD` | Mot de passe PostgreSQL |
| `RABBITMQ_USER` | Utilisateur RabbitMQ |
| `RABBITMQ_PASSWORD` | Mot de passe RabbitMQ |
| `JWT_SECRET_KEY` | Clé secrète JWT |
| `SMTP_USERNAME` | Email SMTP |
| `SMTP_PASSWORD` | App Password Gmail |
| `SMTP_FROM_EMAIL` | Email expéditeur |
| `SUPABASE_URL` | URL Supabase |
| `SUPABASE_SERVICE_KEY` | Clé Supabase |
