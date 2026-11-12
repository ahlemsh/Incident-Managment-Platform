"""
RabbitMQ consumer helper for the dispatch service.

Queue naming convention: each service uses a service-scoped queue name
(e.g., 'dispatch.incident.created') but binds it to the event's actual
routing key (e.g., 'incident.created') so messages published by other
services are routed here correctly.
"""
import json
import logging
from typing import Callable, Awaitable

import aio_pika
from aio_pika import IncomingMessage

from app.messaging.connection import get_channel

logger = logging.getLogger(__name__)
EXCHANGE_NAME = "smartcity.events"
MAX_RETRIES = 3


async def start_consumer(
    queue_name: str,
    handler: Callable[[dict], Awaitable[None]],
    routing_key: str | None = None,
) -> None:
    """
    Declare a durable queue and bind it to the exchange.

    Args:
        queue_name: Unique queue name for this service (e.g. 'dispatch.incident.created').
        handler: Async callable that receives the decoded payload dict.
        routing_key: Routing key to bind. Defaults to queue_name if not provided.
    """
    binding_key = routing_key if routing_key is not None else queue_name

    channel = await get_channel()
    exchange = await channel.declare_exchange(
        EXCHANGE_NAME, aio_pika.ExchangeType.TOPIC, durable=True
    )
    queue = await channel.declare_queue(
        queue_name,
        durable=True,
        arguments={
            "x-dead-letter-exchange": "smartcity.dlx",
            "x-dead-letter-routing-key": f"{queue_name}.dead",
        },
    )
    await queue.bind(exchange, routing_key=binding_key)
    logger.info("Consumer bound: queue=%s routing_key=%s", queue_name, binding_key)

    async def _process(message: IncomingMessage) -> None:
        retry_count = int(message.headers.get("x-retry-count", 0))
        try:
            body = json.loads(message.body)
            # Support both raw payload and enveloped payload
            payload = body.get("payload", body)
            await handler(payload)
            await message.ack()
        except Exception as exc:
            logger.error("Error processing queue='%s': %s", queue_name, exc)
            await message.nack(requeue=(retry_count < MAX_RETRIES))

    await queue.consume(_process)
