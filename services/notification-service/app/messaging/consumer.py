import json
import logging

import aio_pika
from aio_pika import IncomingMessage

from app.messaging.connection import get_channel

logger = logging.getLogger(__name__)
EXCHANGE_NAME = "smartcity.events"
MAX_RETRIES = 3


async def start_consumer(queue_name: str, handler, routing_key: str | None = None) -> None:
    """Start a RabbitMQ consumer.

    Args:
        queue_name: Durable queue name (e.g. 'notifications.incident_created').
        handler: Async callable that receives the decoded payload dict.
        routing_key: Topic routing key to bind the queue to. Defaults to queue_name
                     for backwards compatibility.
    """
    if routing_key is None:
        routing_key = queue_name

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
    await queue.bind(exchange, routing_key=routing_key)

    async def _process(message: IncomingMessage) -> None:
        retry_count = int(message.headers.get("x-retry-count", 0))
        try:
            body = json.loads(message.body)
            payload = body.get("payload", body)   # unwrap envelope {"event_id":..., "payload":{...}}
            await handler(payload)
            await message.ack()
        except Exception as exc:
            logger.error("Error processing '%s': %s", queue_name, exc)
            await message.nack(requeue=(retry_count < MAX_RETRIES))

    await queue.consume(_process)
