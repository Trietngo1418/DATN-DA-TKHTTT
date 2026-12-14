"""Bộ nhận MQTT của api chạy trong `lifespan` (AD-1, AD-6): một cầu nối dùng tài khoản dịch vụ
`backend`, mỗi mô-đun gắn chủ đề của mình (`fleet`, `simcontrol`), rồi gắn cổng publish chung.
"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from app.core.config import get_settings
from app.core.db import get_sessionmaker
from app.integrations import mqtt as mqtt_port
from app.integrations.mqtt.bridge import MqttBridge
from app.modules.fleet import mqtt as fleet_mqtt
from app.modules.simcontrol import mqtt as sim_mqtt

log = logging.getLogger(__name__)


@asynccontextmanager
async def run() -> AsyncIterator[MqttBridge | None]:
    """Khởi động cầu nối nếu `MQTT_ENABLED`; thiếu mật khẩu thì ghi lỗi và bỏ qua."""
    st = get_settings()
    if not st.mqtt_enabled:
        yield None
        return
    if not st.mqtt_backend_password:
        log.error("MQTT_ENABLED nhưng thiếu MQTT_BACKEND_PASSWORD: không nối broker")
        yield None
        return
    bridge = MqttBridge(
        host=st.mqtt_host,
        port=st.mqtt_port,
        username=st.mqtt_backend_username,
        password=st.mqtt_backend_password,
        client_id="ueh-api",
    )
    sm = get_sessionmaker()
    fleet_mqtt.install(bridge, sm)
    sim_mqtt.install(bridge, sm)
    mqtt_port.set_publisher(bridge)
    await bridge.start()
    try:
        yield bridge
    finally:
        sim_mqtt.uninstall()
        fleet_mqtt.uninstall()
        mqtt_port.set_publisher(None)
        await bridge.stop()
