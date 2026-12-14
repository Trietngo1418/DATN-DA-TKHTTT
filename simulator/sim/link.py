"""Kết nối MQTT của Trình giả lập (paho, mỗi client một luồng mạng, tự nối lại).

- `DeviceLink`: một Xe ảo, username và client id là Mã thiết bị, mật khẩu là khóa HMAC.
- `ControlLink`: tài khoản dịch vụ `sim`, nghe `sim/control/#`, báo `sim/status`.

Callback của paho chạy trên luồng mạng: lớp này chuyển chúng về vòng asyncio bằng
`call_soon_threadsafe`, nên phần còn lại của Trình giả lập chỉ chạy trên một luồng.
"""

import asyncio
import threading
from collections.abc import Callable
from typing import Any

import paho.mqtt.client as mqtt
from paho.mqtt.enums import CallbackAPIVersion

from sim import contract
from sim.log import log


class _Link:
    def __init__(
        self,
        loop: asyncio.AbstractEventLoop,
        *,
        host: str,
        port: int,
        client_id: str,
        username: str,
        password: str,
        subscribe: str,
        on_message: Callable[[str, bytes], None],
        on_connect: Callable[[], None] | None = None,
    ) -> None:
        self._loop = loop
        self._host, self._port = host, port
        self._subscribe = subscribe
        self._on_message = on_message
        self._on_connect = on_connect
        self._connected = threading.Event()
        self._running = False
        self.refused = 0
        c = mqtt.Client(CallbackAPIVersion.VERSION2, client_id=client_id, clean_session=True)
        c.username_pw_set(username, password)
        c.reconnect_delay_set(min_delay=1, max_delay=30)
        c.on_connect = self._paho_connect
        c.on_disconnect = self._paho_disconnect
        c.on_message = self._paho_message
        self._client = c
        self.name = client_id

    @property
    def connected(self) -> bool:
        return self._connected.is_set()

    @property
    def running(self) -> bool:
        return self._running

    def start(self) -> None:
        if self._running:
            return
        self._running = True
        self._client.connect_async(self._host, self._port, keepalive=30)
        self._client.loop_start()

    def stop(self) -> None:
        """Ngắt hẳn (chặn tới khi luồng mạng dừng): gọi qua `asyncio.to_thread`."""
        if not self._running:
            return
        self._running = False
        self._client.disconnect()
        self._client.loop_stop()
        self._connected.clear()

    def publish(self, topic: str, payload: dict[str, Any], *, qos: int = 0) -> bool:
        if not self.connected:
            return False
        info = self._client.publish(topic, contract.encode(payload), qos=qos)
        return info.rc == mqtt.MQTT_ERR_SUCCESS

    # --- luồng paho ---

    def _paho_connect(self, client, userdata, flags, reason_code, properties) -> None:
        if reason_code.is_failure:
            self.refused += 1
            if self.refused in (1, 10) or self.refused % 100 == 0:
                log("mqtt bị từ chối", client=self.name, reason=str(reason_code), lan=self.refused)
            return
        self.refused = 0
        client.subscribe(self._subscribe, qos=1)
        self._connected.set()
        if self._on_connect is not None:
            self._loop.call_soon_threadsafe(self._on_connect)

    def _paho_disconnect(self, client, userdata, flags, reason_code, properties) -> None:
        self._connected.clear()

    def _paho_message(self, client, userdata, msg: mqtt.MQTTMessage) -> None:
        self._loop.call_soon_threadsafe(self._on_message, msg.topic, bytes(msg.payload))


class DeviceLink(_Link):
    def __init__(
        self,
        loop: asyncio.AbstractEventLoop,
        *,
        host: str,
        port: int,
        device_code: str,
        secret: str,
        on_cmd: Callable[[bytes], None],
        on_connect: Callable[[], None],
    ) -> None:
        super().__init__(
            loop,
            host=host,
            port=port,
            client_id=device_code,
            username=device_code,
            password=secret,
            subscribe=contract.cmd_topic(device_code),
            on_message=lambda _topic, payload: on_cmd(payload),
            on_connect=on_connect,
        )


class ControlLink(_Link):
    def __init__(
        self,
        loop: asyncio.AbstractEventLoop,
        *,
        host: str,
        port: int,
        username: str,
        password: str,
        on_message: Callable[[str, bytes], None],
    ) -> None:
        super().__init__(
            loop,
            host=host,
            port=port,
            client_id="ueh-sim",
            username=username,
            password=password,
            subscribe=contract.CONTROL_FILTER,
            on_message=on_message,
        )
