"""Convenience entry point allowing `uvicorn main:app --reload`."""

from app.main import app

__all__ = ["app"]
