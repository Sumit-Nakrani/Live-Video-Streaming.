import logging
import os

import watchtower
from pythonjsonlogger import jsonlogger

from app.config import settings


def _base_logger() -> logging.Logger:
    logger = logging.getLogger(settings.app_name)
    if logger.handlers:
        return logger

    logger.setLevel(logging.INFO)

    stream = logging.StreamHandler()
    stream.setLevel(logging.INFO)
    stream.setFormatter(
        jsonlogger.JsonFormatter(
            "%(asctime)s %(levelname)s %(name)s %(message)s %(filename)s %(lineno)d"
        )
    )
    logger.addHandler(stream)

    return logger


def get_logger() -> logging.Logger:
    logger = _base_logger()

    # Only enable CloudWatch if configured; keep local dev friction low.
    if settings.cloudwatch_log_group and not any(
        isinstance(h, watchtower.CloudWatchLogHandler) for h in logger.handlers
    ):
        try:
            cw = watchtower.CloudWatchLogHandler(
                log_group=settings.cloudwatch_log_group,
                stream_name=settings.cloudwatch_log_stream
                or f"{settings.app_name}-{settings.env}-{os.getpid()}",
                create_log_group=True,
            )
            cw.setLevel(logging.INFO)
            cw.setFormatter(
                jsonlogger.JsonFormatter(
                    "%(asctime)s %(levelname)s %(name)s %(message)s %(filename)s %(lineno)d"
                )
            )
            logger.addHandler(cw)
        except Exception:
            # CloudWatch should never break the API server startup.
            logger.exception("cloudwatch_handler_init_failed")

    return logger


log = get_logger()
