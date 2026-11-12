# Smart City — Kubernetes avec k3d + Helm

## Prérequis

Installez ces outils sur votre machine :

```bash
# k3d
brew install k3d          # macOS
# ou: curl -s https://raw.githubusercontent.com/k3d-io/k3d/main/install.sh | bash

# kubectl
brew install kubectl

# helm
brew install helm
```

---

## Démarrage rapide (membres du groupe)

### 1. Cloner et configurer

```bash
git clone https://github.com/VOTRE_ORG/smart_city.git
cd smart_city
cp .env.example .env
# Remplir les valeurs dans .env
```

### 2. Lancer le cluster et déployer

```bash
./scripts/k8s-setup.sh
```

Ce script :
- Crée le cluster k3d (1 control-plane + 2 workers)
- Installe nginx ingress
- Crée le namespace `smartcity`
- Crée les secrets depuis votre `.env`
- Déploie tout le chart Helm

### 3. Accéder à l'application

| App | URL |
|-----|-----|
| Frontend citoyen | http://smartcity.localtest.me/citizen/ |
| Frontend technicien | http://smartcity.localtest.me/technician/ |
| Frontend admin | http://smartcity.localtest.me/admin/ |
| API Gateway | http://smartcity.localtest.me/api/ |
| API Docs | http://smartcity.localtest.me/api/docs |

> `smartcity.localtest.me` se résout automatiquement vers `127.0.0.1` — pas besoin de modifier `/etc/hosts`.

---

## Commandes utiles

```bash
# Voir tous les pods
kubectl get pods -n smartcity

# Logs d'un service
kubectl logs -f deploy/api-gateway -n smartcity
kubectl logs -f deploy/incident-service -n smartcity

# Redémarrer un service
kubectl rollout restart deploy/dispatch-service -n smartcity

# Voir les events (debug)
kubectl get events -n smartcity --sort-by='.lastTimestamp'

# Accès RabbitMQ management UI
kubectl port-forward svc/rabbitmq 15672:15672 -n smartcity
# → http://localhost:15672

# Mettre à jour le chart après un changement
helm upgrade smartcity ./k8s/helm/smartcity-chart \
  -n smartcity \
  -f ./k8s/helm/smartcity-chart/values-dev.yaml

# Supprimer et recréer le cluster
./scripts/k8s-setup.sh --reset
```

---

## CI/CD — GitHub Actions

Les images sont nommées : `VOTRE_USERNAME/smartcity-api-gateway`, `VOTRE_USERNAME/smartcity-frontend`, etc.

Le pipeline CI se déclenche automatiquement sur chaque push sur `main` :

1. **Tests** — pytest sur chaque service (en parallèle)
2. **Build & Push** — images Docker vers **Docker Hub**
3. **Deploy** — `helm upgrade` sur le cluster via self-hosted runner

### Configurer les secrets GitHub

Dans votre repo GitHub → **Settings → Secrets and variables → Actions** :

| Secret | Description |
|--------|-------------|
| `DOCKERHUB_USERNAME` | Votre username Docker Hub |
| `DOCKERHUB_TOKEN` | Token Docker Hub (Account Settings → Security → New Access Token) |
| `POSTGRES_USER` | Utilisateur PostgreSQL |
| `POSTGRES_PASSWORD` | Mot de passe PostgreSQL |
| `RABBITMQ_USER` | Utilisateur RabbitMQ |
| `RABBITMQ_PASSWORD` | Mot de passe RabbitMQ |
| `JWT_SECRET_KEY` | Clé secrète JWT |
| `SMTP_USERNAME` | Email SMTP |
| `SMTP_PASSWORD` | Mot de passe SMTP |
| `SMTP_FROM_EMAIL` | Email expéditeur |
| `SUPABASE_URL` | URL Supabase |
| `SUPABASE_SERVICE_KEY` | Clé Supabase |

### Installer le self-hosted runner sur la VM

```bash
# Sur la VM (récupérer le token sur GitHub → Settings → Actions → Runners → New runner)
./scripts/install-gh-runner.sh https://github.com/VOTRE_ORG/smart_city VOTRE_TOKEN
```

---

## Structure des fichiers

```
k8s/
  cluster/
    k3d-config.yaml          ← Configuration du cluster k3d
  helm/
    smartcity-chart/
      Chart.yaml             ← Métadonnées du chart
      values.yaml            ← Valeurs par défaut (production)
      values-dev.yaml        ← Valeurs développement local
      templates/
        configmap.yaml       ← ConfigMap + init SQL + RabbitMQ config
        secret.yaml          ← Secret (mots de passe)
        postgres-statefulset.yaml
        rabbitmq-statefulset.yaml
        deployments.yaml     ← Tous les microservices + frontend
        ingress.yaml         ← Ingress NGINX
        hpa.yaml             ← Horizontal Pod Autoscaler
.github/
  workflows/
    ci.yml                   ← Pipeline GitHub Actions
scripts/
  k8s-setup.sh              ← Setup cluster + déploiement
  install-gh-runner.sh      ← Installation runner CI sur VM
```
