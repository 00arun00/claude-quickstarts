"""
Task and Todo models.

Tasks are the primary unit of work. They flow through workflows
and accumulate context as phases complete.

Todos are fine-grained work items within phases, providing
real-time observability into agent progress.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, computed_field, field_validator


# =============================================================================
# Todo Model
# =============================================================================

TodoStatus = Literal["pending", "in_progress", "done", "skipped", "unknown"]


class Todo(BaseModel):
    """
    A fine-grained work item within a task phase.

    Todos provide:
    - Real-time progress visibility (what is agent doing now?)
    - Controllability (can pause/resume at todo boundaries)
    - History (what was done in each phase?)
    """
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    content: str  # What needs to be done
    status: TodoStatus = "pending"

    # Phase association
    source_phase: str  # Phase that created this todo
    target_phase: str  # Phase that should execute this todo (often same as source)

    # Timestamps
    created_at: str = Field(default_factory=lambda: datetime.now().isoformat())
    started_at: Optional[str] = None
    completed_at: Optional[str] = None

    # Results
    output: Optional[str] = None  # Result or summary when done

    def start(self) -> None:
        """Mark todo as in progress."""
        self.status = "in_progress"
        self.started_at = datetime.now().isoformat()

    def complete(self, output: str | None = None) -> None:
        """Mark todo as done."""
        self.status = "done"
        self.completed_at = datetime.now().isoformat()
        if output:
            self.output = output

    def skip(self, reason: str | None = None) -> None:
        """Mark todo as skipped."""
        self.status = "skipped"
        self.completed_at = datetime.now().isoformat()
        if reason:
            self.output = f"Skipped: {reason}"


# =============================================================================
# Task Context Model
# =============================================================================

class TaskContext(BaseModel):
    """
    Accumulated understanding that grows through workflow phases.

    Each phase reads from context, adds to it, and passes it forward.
    This is the shared state that enables phase-to-phase communication.
    """
    # From enhance phase
    enhanced_description: Optional[str] = None
    requirements: list[str] = Field(default_factory=list)
    scope: Optional[str] = None
    constraints: list[str] = Field(default_factory=list)

    # From explore phase
    relevant_files: list[str] = Field(default_factory=list)
    codebase_notes: Optional[str] = None
    existing_patterns: list[str] = Field(default_factory=list)

    # From plan phase
    implementation_plan: Optional[str] = None
    estimated_complexity: Optional[str] = None  # low, medium, high

    # From verify phase
    verification_results: Optional[str] = None
    issues_found: list[str] = Field(default_factory=list)

    # Extensible - phases can store arbitrary data
    extra: dict[str, Any] = Field(default_factory=dict)

    def get(self, path: str, default: Any = None) -> Any:
        """Get a value by dot-notation path (e.g., 'extra.custom_field')."""
        parts = path.split(".")
        obj: Any = self
        for part in parts:
            if hasattr(obj, part):
                obj = getattr(obj, part)
            elif isinstance(obj, dict) and part in obj:
                obj = obj[part]
            else:
                return default
        return obj

    def set(self, path: str, value: Any) -> None:
        """Set a value by dot-notation path."""
        parts = path.split(".")
        if len(parts) == 1:
            setattr(self, parts[0], value)
        else:
            # Navigate to parent
            obj: Any = self
            for part in parts[:-1]:
                if hasattr(obj, part):
                    obj = getattr(obj, part)
                elif isinstance(obj, dict):
                    if part not in obj:
                        obj[part] = {}
                    obj = obj[part]
            # Set final value
            final_part = parts[-1]
            if isinstance(obj, dict):
                obj[final_part] = value
            else:
                setattr(obj, final_part, value)


# =============================================================================
# Execution Progress Model
# =============================================================================

class ExecutionProgress(BaseModel):
    """
    Real-time execution progress for a task.

    Combines phase-level progress (coarse) with todo-level progress (fine)
    for accurate progress reporting.
    """
    # Current state
    phase: str = "idle"  # Current phase ID or "idle", "complete", "failed"
    phase_index: int = 0  # 0-based index of current phase
    total_phases: int = 0  # Total number of phases

    # Progress percentages
    phase_progress: int = 0  # 0-100 within current phase
    overall_progress: int = 0  # 0-100 overall

    # Current activity
    current_file: Optional[str] = None
    message: Optional[str] = None
    current_todo_id: Optional[str] = None
    current_step_index: Optional[int] = None  # DEPRECATED: Use todos instead

    # Timestamps
    started_at: Optional[str] = None
    last_activity_at: Optional[str] = None

    # Error info
    error_summary: Optional[str] = None


class ExecutionProgressUpdate(BaseModel):
    """Request to update task execution progress."""
    phase: Optional[str] = None
    phase_progress: Optional[int] = None
    overall_progress: Optional[int] = None
    current_file: Optional[str] = None
    message: Optional[str] = None
    current_todo_id: Optional[str] = None
    current_step_index: Optional[int] = None  # DEPRECATED: Use todos instead
    error_summary: Optional[str] = None


# =============================================================================
# Task Model
# =============================================================================

TaskStatus = Literal["backlog", "planned", "in_progress", "ready_for_review", "done", "failed"]
TaskPriority = Literal["urgent", "high", "normal", "low"]

# Valid priority values for validation
VALID_PRIORITIES = ("urgent", "high", "normal", "low")


class Task(BaseModel):
    """
    A task is the primary unit of work.

    Tasks flow through workflows, accumulating context as phases complete.
    The original description is immutable; enhanced understanding goes in context.
    """
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: Optional[str] = None  # Short title for display (optional for backward compat)
    description: str  # Original user input (immutable)

    # Categorization
    category: str = "functional"  # functional, style, infra, bug, refactor
    priority: TaskPriority = "normal"  # urgent, high, normal, low
    order: int = 0  # Order within column

    @field_validator("priority")
    @classmethod
    def validate_priority(cls, v: str) -> str:
        """Validate priority is one of the allowed values."""
        if v not in VALID_PRIORITIES:
            raise ValueError(f"priority must be one of {VALID_PRIORITIES}, got '{v}'")
        return v

    # Workflow execution
    workflow_id: Optional[str] = None
    current_phase_id: Optional[str] = None
    phase_status: dict[str, str] = Field(default_factory=dict)  # {phase_id: "pending"|"in_progress"|"done"|"skipped"}

    # Accumulated context (mutable, grows through phases)
    context: TaskContext = Field(default_factory=TaskContext)

    # Work items (todos from all phases)
    todos: list[Todo] = Field(default_factory=list)

    # Computed field for backward compatibility
    @computed_field
    @property
    def steps(self) -> list[str]:
        """Computed from todos for backward compatibility."""
        return [todo.content for todo in self.todos]

    # Legacy fields (kept for backward compatibility)
    execution_progress: Optional[ExecutionProgress] = None

    # Metadata
    status: TaskStatus = "backlog"
    source: str = "user"  # user, agent, planner
    created_at: str = Field(default_factory=lambda: datetime.now().isoformat())
    completed_at: Optional[str] = None
    session_id: Optional[int] = None

    # ==========================================================================
    # Todo Management
    # ==========================================================================

    def add_todo(
        self,
        content: str,
        source_phase: str,
        target_phase: str | None = None,
    ) -> Todo:
        """Add a new todo to this task."""
        todo = Todo(
            content=content,
            source_phase=source_phase,
            target_phase=target_phase or source_phase,
        )
        self.todos.append(todo)
        return todo

    def get_todo(self, todo_id: str) -> Todo | None:
        """Get a todo by ID."""
        for todo in self.todos:
            if todo.id == todo_id:
                return todo
        return None

    def get_todos_for_phase(self, phase_id: str) -> list[Todo]:
        """Get all todos that should be executed in a phase."""
        return [t for t in self.todos if t.target_phase == phase_id]

    def get_pending_todos_for_phase(self, phase_id: str) -> list[Todo]:
        """Get pending todos for a phase."""
        return [
            t for t in self.todos
            if t.target_phase == phase_id and t.status == "pending"
        ]

    def get_active_todo(self) -> Todo | None:
        """Get the currently in-progress todo."""
        for todo in self.todos:
            if todo.status == "in_progress":
                return todo
        return None

    # ==========================================================================
    # Progress Calculation
    # ==========================================================================

    def calculate_phase_progress(self, phase_id: str) -> int:
        """Calculate progress within a phase based on todo completion."""
        todos = self.get_todos_for_phase(phase_id)
        if not todos:
            return 0

        completed = sum(1 for t in todos if t.status in ("done", "skipped"))
        return int((completed / len(todos)) * 100)

    def calculate_overall_progress(self, workflow_phases: list) -> int:
        """
        Calculate overall progress based on phase weights and todo completion.

        Args:
            workflow_phases: List of PhaseDefinition objects
        """
        if not workflow_phases:
            return 0

        total_weight = sum(p.weight for p in workflow_phases)
        if total_weight == 0:
            return 0

        progress = 0.0

        for phase in workflow_phases:
            phase_status = self.phase_status.get(phase.id, "pending")

            if phase_status == "done":
                # Completed phase contributes full weight
                progress += phase.weight
            elif phase_status == "skipped":
                # Skipped phases don't contribute
                pass
            elif phase_status == "in_progress":
                # In-progress phase contributes partial weight based on todos
                phase_progress = self.calculate_phase_progress(phase.id)
                progress += phase.weight * (phase_progress / 100)
            # pending phases contribute nothing

        return int((progress / total_weight) * 100)


class TaskCreate(BaseModel):
    """Request to create a new task."""
    title: Optional[str] = None  # Short title for display
    description: str
    category: str = "functional"
    steps: list[str] = Field(default_factory=list)  # Converted to todos on creation
    priority: TaskPriority = "normal"  # urgent, high, normal, low
    source: str = "user"
    workflow_id: Optional[str] = None

    @field_validator("priority")
    @classmethod
    def validate_priority(cls, v: str) -> str:
        """Validate priority is one of the allowed values."""
        if v not in VALID_PRIORITIES:
            raise ValueError(f"priority must be one of {VALID_PRIORITIES}, got '{v}'")
        return v


class TaskUpdate(BaseModel):
    """Request to update an existing task."""
    title: Optional[str] = None  # Short title for display
    description: Optional[str] = None
    category: Optional[str] = None
    # Note: steps is read-only (computed from todos), use todo endpoints to modify
    status: Optional[str] = None
    priority: Optional[TaskPriority] = None  # urgent, high, normal, low
    order: Optional[int] = None
    workflow_id: Optional[str] = None
    current_phase_id: Optional[str] = None

    @field_validator("priority")
    @classmethod
    def validate_priority(cls, v: Optional[str]) -> Optional[str]:
        """Validate priority is one of the allowed values."""
        if v is not None and v not in VALID_PRIORITIES:
            raise ValueError(f"priority must be one of {VALID_PRIORITIES}, got '{v}'")
        return v
