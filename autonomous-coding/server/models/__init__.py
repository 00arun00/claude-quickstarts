"""
Models package for the autonomous coding server.

This package contains all Pydantic models for:
- Workflows and phases
- Tasks and todos
- Project and agent state
"""

from .workflow import (
    PhaseDefinition,
    WorkflowDefinition,
    WorkflowRegistry,
    load_workflows,
)
from .task import (
    Todo,
    TodoStatus,
    TaskContext,
    Task,
    TaskCreate,
    TaskUpdate,
    ExecutionProgress,
    ExecutionProgressUpdate,
)
from .project import Project, ProjectCreate
from .common import LogEntry, AgentState

__all__ = [
    # Workflow
    "PhaseDefinition",
    "WorkflowDefinition",
    "WorkflowRegistry",
    "load_workflows",
    # Task
    "Todo",
    "TodoStatus",
    "TaskContext",
    "Task",
    "TaskCreate",
    "TaskUpdate",
    "ExecutionProgress",
    "ExecutionProgressUpdate",
    # Project
    "Project",
    "ProjectCreate",
    # Common
    "LogEntry",
    "AgentState",
]
