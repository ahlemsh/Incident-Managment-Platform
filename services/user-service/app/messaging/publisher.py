import json
import logging
import uuid
from datetime import datetime, timezone

import aio_pika

from app.messaging.connection import get_channel

logger = logging.getLogger(__name__)

EXCHANGE_NAME = "smartcity.events"


async def publish_event(routing_key: str, payload: dict) -> None:
    """Publish a persistent event to the smartcity.events exchange."""
    channel = await get_channel()
    exchange = await channel.declare_exchange(
        EXCHANGE_NAME,
        aio_pika.ExchangeType.TOPIC,
        durable=True,
    )

    envelope = {
        "event_id": str(uuid.uuid4()),
        "event_type": routing_key,
        "version": "1.0",
        "occurred_at": datetime.now(timezone.utc).isoformat(),
        "correlation_id": str(uuid.uuid4()),
        "payload": payload,
    }

    message = aio_pika.Message(
        body=json.dumps(envelope).encode(),
        delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
        content_type="application/json",
    )

    await exchange.publish(message, routing_key=routing_key)
    logger.debug("Published event '%s': %s", routing_key, envelope["event_id"])
