import asyncio
import logging

import aio_pika
from aio_pika import Connection, Channel, ExchangeType

from app.core.config import settings

logger = logging.getLogger(__name__)

EXCHANGE_NAME = "smartcity.events"
MAX_RETRIES = 5
RETRY_DELAY = 5  # seconds


_connection: Connection | None = None
_channel: Channel | None = None


async def get_connection() -> Connection:
    global _connection
    if _connection is None or _connection.is_closed:
        _connection = await _connect_with_retry()
    return _connection


async def get_channel() -> Channel:
    global _channel
    conn = await get_connection()
    if _channel is None or _channel.is_closed:
        _channel = await conn.channel()
        await _channel.set_qos(prefetch_count=10)
    return _channel


async def _connect_with_retry() -> Connection:
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            logger.info(
                "Connecting to RabbitMQ (attempt %d/%d)...", attempt, MAX_RETRIES
            )
            conn = await aio_pika.connect_robust(settings.rabbitmq_url)
            logger.info("Connected to RabbitMQ successfully.")
            return conn
        except Exception as exc:
            logger.warning("RabbitMQ connection failed: %s", exc)
            if attempt < MAX_RETRIES:
                await asyncio.sleep(RETRY_DELAY)
    raise RuntimeError("Could not connect to RabbitMQ after %d attempts" % MAX_RETRIES)


async def close_connection() -> None:
    global _connection, _channel
    if _channel and not _channel.is_closed:
        await _channel.close()
    if _connection and not _connection.is_closed:
        await _connection.close()
    _channel = None
    _connection = None
