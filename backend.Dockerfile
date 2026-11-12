FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    bash \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY services/api-gateway/requirements.txt /tmp/api-gateway-requirements.txt
COPY services/user-service/requirements.txt /tmp/user-service-requirements.txt
COPY services/incident-service/requirements.txt /tmp/incident-service-requirements.txt
COPY services/dispatch-service/requirements.txt /tmp/dispatch-service-requirements.txt
COPY services/notification-service/requirements.txt /tmp/notification-service-requirements.txt

RUN pip install --no-cache-dir \
    -r /tmp/api-gateway-requirements.txt \
    -r /tmp/user-service-requirements.txt \
    -r /tmp/incident-service-requirements.txt \
    -r /tmp/dispatch-service-requirements.txt \
    -r /tmp/notification-service-requirements.txt

COPY services ./services
COPY infrastructure ./infrastructure
COPY scripts/backend-entrypoint.sh /usr/local/bin/backend-entrypoint
RUN chmod +x /usr/local/bin/backend-entrypoint \
    services/user-service/entrypoint.sh \
    services/incident-service/entrypoint.sh \
    services/dispatch-service/entrypoint.sh \
    services/notification-service/entrypoint.sh \
    && sed -i 's/\r$//' /usr/local/bin/backend-entrypoint \
    services/user-service/entrypoint.sh \
    services/incident-service/entrypoint.sh \
    services/dispatch-service/entrypoint.sh \
    services/notification-service/entrypoint.sh

EXPOSE 8000 8001 8002 8005 8006

CMD ["backend-entrypoint"]
