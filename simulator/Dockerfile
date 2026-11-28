FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:0.13.10 /uv /uvx /bin/

ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never PYTHONUNBUFFERED=1
WORKDIR /srv/simulator

COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev

COPY sim ./sim
ENV PATH="/srv/simulator/.venv/bin:$PATH"
CMD ["python", "-m", "sim"]
