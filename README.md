# Smart City — Incident Management Platform

A production-ready microservices platform for urban incident reporting, prioritization, and technician dispatch.

![CI/CD](https://github.com/ahlemsh/Incident-Managment-Platform/actions/workflows/ci.yml/badge.svg)

---

## Overview

Citizens report urban incidents (broken streetlights, potholes, water leaks, etc.) through a web app. The platform automatically detects duplicates, scores priorities, dispatches the nearest available technician, and sends real-time notifications.

---

## Application Architecture (Docker Compose)

```
Browser
   ↓
http://localhost:3000
   ↓
┌─────────────────────────────────┐
│         Frontend (nginx)        │
│            :3000                │
│                                 │
│  /api/* ───────────────────────►│──► API Gateway :8000
│  /citizen/   → citizen app      │
│  /technician/→ technician app   │
│  /admin/     → admin app        │
└─────────────────────────────────┘
                                        ↓
                        ┌───────────────┼───────────────┐
                        ▼               ▼               ▼
               user-service    incident-service  dispatch-service
                  :8001             :8002             :8005
                    │                 │                 │
                    └────────┬────────┘                 │
                             ▼                          ▼
                        PostgreSQL              notification-service
                        (schemas)                    :8006
                             ▲                          │
                             └──────────────────────────┘
                                        │
                                   RabbitMQ
                                   (events)
```

---

## Kubernetes Architecture (k3d + Helm)

```
Browser
   ↓
http://smartcity.localtest.me:8880
   ↓
┌─────────────────────────────────────┐
│         k3d LoadBalancer            │
│         Windows:8880 → cluster:80   │
└──────────────┬──────────────────────┘
               ↓
┌─────────────────────────────────────┐
│       NGINX Ingress Controller      │
│              (pod)                  │
│                                     │
│  /api/* ───────────────────────────►│──► Service: api-gateway:8000
│  /*     ───────────────────────────►│──► Service: frontend:3000
└─────────────────────────────────────┘

namespace: smartcity
┌────────────────────────────────────────────────────┐
│                                                    │
│  Deployment: api-gateway      (2 replicas + HPA)  │
│  Deployment: user-service     (2 replicas)         │
│  Deployment: incident-service (2 replicas + HPA)  │
│  Deployment: dispatch-service (2 replicas)         │
│  Deployment: notification-service (2 replicas)     │
│  Deployment: frontend         (2 replicas)         │
│                                                    │
│  StatefulSet: postgres-0  ← PersistentVolume 5Gi  │
│  StatefulSet: rabbitmq-0  ← PersistentVolume 1Gi  │
│                                                    │
└────────────────────────────────────────────────────┘

namespace: monitoring
┌────────────────────────────────────────────────────┐
│  Prometheus  ← scrape metrics from all pods        │
│  Grafana     ← dashboards                          │
│  Alertmanager← email alerts                        │
└────────────────────────────────────────────────────┘

namespace: argocd
┌────────────────────────────────────────────────────┐
│  ArgoCD ← watches Git repo → auto helm upgrade     │
└────────────────────────────────────────────────────┘
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Language | Python 3.12 |
| Framework | FastAPI + Pydantic v2 |
| ORM | SQLAlchemy 2.0 (async) |
| Migrations | Alembic |
| Database | PostgreSQL 16 (multi-schema) |
| Message Broker | RabbitMQ 3.13 |
| Frontend | React + TypeScript + Tailwind CSS |
| Containerization | Docker + Docker Compose |
| Orchestration | Kubernetes (k3d local) |
| Package Manager | Helm |
| CI/CD | GitHub Actions |
| Security | OWASP, SonarCloud, Trivy |
| Monitoring | Prometheus + Grafana |
| GitOps | ArgoCD |
| Testing | pytest + httpx |

---

## Services

| Service | Port | Description |
|---|---|---|
| api-gateway | 8000 | Single entry point — JWT auth, routing |
| user-service | 8001 | User accounts, roles, technician profiles |
| incident-service | 8002 | Incident lifecycle, duplicate detection, priority scoring |
| dispatch-service | 8005 | Technician assignment with GPS matching |
| notification-service | 8006 | Email notifications via RabbitMQ events |
| frontend | 3000 | Citizen, Technician, Admin web apps |

---

## Key Features

- **Duplicate detection** — 200m radius + 1-hour window using Haversine formula
- **Priority scoring** — weighted algorithm based on category, location density, report count
- **GPS dispatch** — assigns nearest available technician by specialization
- **Event-driven** — RabbitMQ with Dead Letter Exchange for reliability
- **Zero-downtime deployments** — Kubernetes RollingUpdate strategy
- **Auto-scaling** — HPA on api-gateway and incident-service (CPU-based)

---

## Quick Start — Docker Compose

```bash
cp .env.example .env
# Edit .env with your credentials

docker compose up --build
```

Apps available at:
- Citizen: http://localhost:3000/citizen/
- Technician: http://localhost:3000/technician/
- Admin: http://localhost:3000/admin/
- API Docs: http://localhost:8000/docs

---

## Quick Start — Kubernetes (k3d)

```bash
# Prerequisites: k3d, kubectl, helm, docker

./scripts/k8s-setup.sh
./scripts/helm-local.sh --build
```

Apps available at:
- http://smartcity.localtest.me:8880/citizen/
- http://smartcity.localtest.me:8880/admin/
- http://smartcity.localtest.me:8880/api/docs

---

## CI/CD Pipeline

```
git push
    ↓
1. Tests (pytest — 4 services in parallel)
    ↓
2. OWASP Dependency Check
    ↓
3. SonarCloud SAST Analysis
    ↓
4. Docker Build & Push → Docker Hub
    + Trivy CVE scan per image
    ↓
5. ArgoCD GitOps sync → Kubernetes cluster
    ↓
6. Prometheus + Grafana monitoring
    ↓
7. Smoke tests
```

---

## Project Structure

```
├── services/
│   ├── api-gateway/
│   ├── user-service/
│   ├── incident-service/
│   ├── dispatch-service/
│   └── notification-service/
├── frontend/
│   ├── apps/citizen/
│   ├── apps/technician/
│   ├── apps/admin/
│   └── packages/        ← shared libs (api-client, ui, types, auth-ui)
├── k8s/
│   ├── app/             ← raw Kubernetes manifests
│   ├── helm/            ← Helm chart
│   ├── cluster/         ← k3d config
│   └── argocd/          ← ArgoCD application
├── scripts/
│   ├── k8s-setup.sh
│   └── helm-local.sh
└── .github/workflows/
    └── ci.yml           ← DevSecOps pipeline
```

---

## Monitoring

```bash
# Grafana dashboard
kubectl port-forward svc/kube-prometheus-stack-grafana -n monitoring 3001:80
# → http://localhost:3001 (admin / admin123)

# RabbitMQ management
kubectl port-forward svc/rabbitmq 15672:15672 -n smartcity
# → http://localhost:15672
```

---

## Environment Variables

See [.env.example](.env.example) for the full list of required variables.

Required secrets for CI/CD — configure in GitHub Settings → Secrets:

`DOCKERHUB_USERNAME` `DOCKERHUB_TOKEN` `POSTGRES_PASSWORD` `RABBITMQ_PASSWORD` `JWT_SECRET_KEY` `SMTP_USERNAME` `SMTP_PASSWORD` `SMTP_FROM_EMAIL` `SUPABASE_URL` `SUPABASE_SERVICE_KEY` `GH_PAT`
