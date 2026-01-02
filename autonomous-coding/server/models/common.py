"""
Common models shared across the application.
"""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class LogEntry(BaseModel):
    """A log entry from the agent or system."""
    timestamp: str = Field(
        default_factory=lambda: datetime.now().strftime("%H:%M:%S")
    )
    message: str
    level: str = "info"  # info, tool, error, success, phase
    tool: Optional[str] = None
    source: str = "agent"
    task_id: Optional[str] = None
    phase_id: Optional[str] = None  # NEW: Associate with workflow phase


class AgentState(BaseModel):
    """Current state of the agent process."""
    status: str = "stopped"  # stopped, running, paused
    current_task_id: Optional[str] = None
    current_phase_id: Optional[str] = None  # NEW: Current workflow phase
    session_id: int = 0
