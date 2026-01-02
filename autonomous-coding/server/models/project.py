"""
Project model.

A project is the container for tasks and provides
context for the agent's work.
"""

import uuid
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class Project(BaseModel):
    """Project metadata and configuration."""
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    description: str
    tech_stack: dict = Field(
        default_factory=lambda: {
            "frontend": "React + Vite",
            "backend": "Node.js + Express"
        }
    )
    spec: Optional[str] = None
    status: str = "ready"  # describing, planning, ready, running, paused, completed
    current_session: int = 0
    created_at: str = Field(default_factory=lambda: datetime.now().isoformat())


class ProjectCreate(BaseModel):
    """Request to create/update a project."""
    name: str
    description: str
    tech_stack: dict = Field(
        default_factory=lambda: {
            "frontend": "React + Vite",
            "backend": "Node.js + Express"
        }
    )
    spec: Optional[str] = None
