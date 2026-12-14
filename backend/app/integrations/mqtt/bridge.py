"""Cầu nối paho-mqtt ↔ asyncio cho backend (AD-6).

paho chạy luồng mạng riêng (`loop_start`), tự nối lại có lùi dần khi broker chưa sẵn hay rớt.
Tin nhận được chuyển về vòng asyncio qua `call_soon_threadsafe`, vào một trong vài hàng đợi chia
theo Mã thiết bị: tin của cùng một Xe xử lý đúng thứ tự, Xe khác nhau xử lý song song.
`publish` của paho an toàn đa luồng, không chặn; tin QoS 1 gửi lúc mất kết nối được giữ và gửi
lại khi nối lại.
"""

import asyncio
import logging
import zlib
from collections.abc import Awaitable, Callable
from dataclasses import dataclass

import paho.mqtt.client as mqtt
from paho.mqtt.enums import CallbackAPIVersion

log = logging.getLogger(__name__)

Handler = Callable[[str, bytes], Awaitable[None]]
ConnectHook = Callable[[], Awaitable[None]]


@dataclass(frozen=True, slots=True)
class Route:
    topic_filter: str
    qos: int
    handler: Handler


class MqttBridge:
    def __init__(
        self,
        *,
        host: str,
        port: int,
        username: str,
        password: str,
        client_id: str,
        partitions: int = 4,
        keepalive: int = 30,
    ) -> None:
        self._host, self._port, self._keepalive = host, port, keepalive
        self._routes: list[Route] = []
        self._on_connect_hooks: list[ConnectHook] = []
        self._on_disconnect_hooks: list[Callable[[], None]] = []
        self._queues: list[asyncio.Queue[tuple[Handler, str, bytes]]] = [
            asyncio.Queue(maxsize=10_000) for _ in range(partitions)
        ]
        self._workers: list[asyncio.Task[None]] = []
        self._loop: asyncio.AbstractEventLoop | None = None
        self._connected = False
        c = mqtt.Client(CallbackAPIVersion.VERSION2, client_id=client_id, clean_session=True)
        c.username_pw_set(username, password)
        c.reconnect_delay_set(min_delay=1, max_delay=15)
        c.on_connect = self._paho_connect
        c.on_disconnect = self._paho_disconnect
        c.on_message = self._paho_message
        self._client = c

    # --- cấu hình ---

    def route(self, topic_filter: str, qos: int, handler: Handler) -> None:
        self._routes.append(Route(topic_filter, qos, handler))

    def on_connected(self, hook: ConnectHook) -> None:
        """Chạy mỗi lần nối (lại) thành công, trên vòng asyncio."""
        self._on_connect_hooks.append(hook)

    def on_disconnected(self, hook: Callable[[], None]) -> None:
        self._on_disconnect_hooks.append(hook)

    @property
    def connected(self) -> bool:
        return self._connected

    # --- vòng đời ---

    async def start(self) -> None:
        self._loop = asyncio.get_running_loop()
        self._workers = [asyncio.create_task(self._work(q)) for q in self._queues]
        self._client.connect_async(self._host, self._port, keepalive=self._keepalive)
        self._client.loop_start()
        log.info("mqtt bridge started", extra={"host": self._host, "port": self._port})

    async def stop(self) -> None:
        self._client.disconnect()
        await asyncio.to_thread(self._client.loop_stop)
        for w in self._workers:
            w.cancel()
        await asyncio.gather(*self._workers, return_exceptions=True)
        self._workers = []

    def publish(self, topic: str, payload: bytes, *, qos: int = 0, retain: bool = False) -> None:
        info = self._client.publish(topic, payload, qos=qos, retain=retain)
        if info.rc not in (mqtt.MQTT_ERR_SUCCESS, mqtt.MQTT_ERR_NO_CONN):
            log.warning("mqtt publish failed", extra={"topic": topic, "rc": int(info.rc)})
        elif info.rc == mqtt.MQTT_ERR_NO_CONN and qos == 0:
            log.warning("mqtt not connected, qos0 message dropped", extra={"topic": topic})

    # --- luồng paho ---

    def _paho_connect(self, client, userdata, flags, reason_code, properties) -> None:
        if reason_code.is_failure:
            log.warning("mqtt connect refused", extra={"reason": str(reason_code)})
            return
        self._connected = True
        for r in self._routes:
            client.subscribe(r.topic_filter, qos=r.qos)
        log.info("mqtt connected", extra={"topics": [r.topic_filter for r in self._routes]})
        if self._loop is not None:
            for hook in self._on_connect_hooks:
                asyncio.run_coroutine_threadsafe(self._safe_hook(hook), self._loop)

    def _paho_disconnect(self, client, userdata, flags, reason_code, properties) -> None:
        was = self._connected
        self._connected = False
        if was:
            log.warning("mqtt disconnected", extra={"reason": str(reason_code)})
        if self._loop is not None:
            for hook in self._on_disconnect_hooks:
                self._loop.call_soon_threadsafe(hook)

    def _paho_message(self, client, userdata, msg: mqtt.MQTTMessage) -> None:
        if self._loop is None:
            return
        for r in self._routes:
            if mqtt.topic_matches_sub(r.topic_filter, msg.topic):
                q = self._queues[self._partition(msg.topic)]
                item = (r.handler, msg.topic, bytes(msg.payload))
                self._loop.call_soon_threadsafe(self._enqueue, q, item)
                return

    # --- vòng asyncio ---

    def _partition(self, topic: str) -> int:
        parts = topic.split("/")
        key = parts[2] if len(parts) > 2 else topic
        return zlib.crc32(key.encode()) % len(self._queues)

    @staticmethod
    def _enqueue(q: asyncio.Queue, item: tuple[Handler, str, bytes]) -> None:
        try:
            q.put_nowait(item)
        except asyncio.QueueFull:
            log.error("mqtt inbound queue full, message dropped", extra={"topic": item[1]})

    @staticmethod
    async def _work(q: asyncio.Queue[tuple[Handler, str, bytes]]) -> None:
        while True:
            handler, topic, payload = await q.get()
            try:
                await handler(topic, payload)
            except Exception:
                log.exception("mqtt handler failed", extra={"topic": topic})

    @staticmethod
    async def _safe_hook(hook: ConnectHook) -> None:
        try:
            await hook()
        except Exception:
            log.exception("mqtt on-connect hook failed")
