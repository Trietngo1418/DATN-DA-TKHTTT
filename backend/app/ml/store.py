"""Lưu và nạp tệp mô hình (AD-22): `<ML_MODELS_DIR>/<mô hình>/<run_id>.joblib`."""

import re
from pathlib import Path
from typing import Any

import joblib

from app.core.config import get_settings


def models_dir() -> Path:
    return get_settings().ml_models_dir


def relative_path(model: str, run_id: str) -> str:
    """Đường dẫn tương đối ghi vào `model_run.artifact`; ký tự lạ (":" trên Windows) thành "_"."""
    safe = re.sub(r"[^A-Za-z0-9._-]", "_", run_id)
    return f"{model}/{safe}.joblib"


def save(obj: Any, relative: str, root: Path | None = None) -> Path:
    path = (root or models_dir()) / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    joblib.dump(obj, tmp)
    tmp.replace(path)  # ghi xong mới thay, job chạy lại không để lại tệp dở
    return path


def load(relative: str, root: Path | None = None) -> Any:
    return joblib.load((root or models_dir()) / relative)
