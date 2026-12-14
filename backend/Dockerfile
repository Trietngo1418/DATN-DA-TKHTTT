FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:0.13.10 /uv /uvx /bin/

ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /srv/backend

COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev

COPY alembic.ini start.sh ./
COPY migrations ./migrations
COPY app ./app
# Prompt AI có số phiên bản (AD-20).
COPY prompts ./prompts
ENV PATH="/srv/backend/.venv/bin:$PATH"
EXPOSE 8000
# start.sh: alembic upgrade head rồi uvicorn đúng 1 worker (AD-1).
CMD ["sh", "start.sh"]
