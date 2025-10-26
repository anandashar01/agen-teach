"""Logging configuration for Executor Agent"""
import logging
import sys


def init_logger(name: str = "executor_agent") -> logging.Logger:
    """Initialize and configure logger with consistent formatting"""
    logger = logging.getLogger(name)
    logger.setLevel(logging.INFO)

    # Avoid duplicate handlers
    if logger.handlers:
        return logger

    handler = logging.StreamHandler(sys.stdout)
    formatter = logging.Formatter(
        "%(levelname)s - %(message)s"
    )
    handler.setFormatter(formatter)
    logger.addHandler(handler)

    return logger
