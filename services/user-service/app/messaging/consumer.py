import json
import logging

import aio_pika
from aio_pika import IncomingMessage

from app.messaging.connection import get_channel

logger = logging.getLogger(__name__)

EXCHANGE_NAME = "smartcity.events"
MAX_RETRIES = 3


async def start_consumer(queue_name: str, handler) -> None:
    """Start consuming messages from a durable queue with manual ack and DLQ support."""
    channel = await get_channel()

    exchange = await channel.declare_exchange(
        EXCHANGE_NAME,
        aio_pika.ExchangeType.TOPIC,
        durable=True,
    )

    queue = await channel.declare_queue(
        queue_name,
        durable=True,
        arguments={
            "x-dead-letter-exchange": "smartcity.dlx",
            "x-dead-letter-routing-key": f"{queue_name}.dead",
        },
    )

    await queue.bind(exchange, routing_key=queue_name)

    async def _process(message: IncomingMessage) -> None:
        retry_count = int(message.headers.get("x-retry-count", 0))
        try:
            body = json.loads(message.body)
            await handler(body)
            await message.ack()
        except Exception as exc:
            logger.error("Error processing message from '%s': %s", queue_name, exc)
            if retry_count < MAX_RETRIES:
                await message.nack(requeue=True)
            else:
                logger.warning(
                    "Message from '%s' exceeded max retries, sending to DLQ.", queue_name
                )
                await message.nack(requeue=False)

    await queue.consume(_process)
    logger.info("Consumer started for queue '%s'.", queue_name)
