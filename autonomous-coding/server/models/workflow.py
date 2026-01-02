"""
Workflow and Phase models.

Workflows define structured execution patterns for tasks.
Each workflow consists of phases that guide the agent through
a predictable sequence of steps.
"""

from __future__ import annotations

import yaml
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, Field


class PhaseDefinition(BaseModel):
    """
    A phase is a high-level stage within a workflow.

    Phases provide:
    - Progress bar advancement (weight determines % contribution)
    - Time estimates for user expectations
    - Clear boundaries for pause/resume
    - Structured prompts for agent guidance
    """
    id: str
    name: str
    description: str = ""

    # Progress calculation
    weight: int = Field(default=20, ge=0, le=100)  # % of total progress
    estimated_minutes: int = Field(default=5, ge=1)

    # Data flow
    inputs: list[str] = Field(default_factory=list)   # Context paths read
    outputs: list[str] = Field(default_factory=list)  # Context paths written

    # Todo management
    creates_todos_for: str | None = None  # Phase ID that will execute these todos

    # Agent guidance
    agent_prompt: str = ""  # Injected into agent system prompt
    success_criteria: list[str] = Field(default_factory=list)

    class Config:
        extra = "allow"  # Allow additional fields for extensibility


class WorkflowDefinition(BaseModel):
    """
    A workflow defines how to accomplish a category of tasks.

    Workflows are declarative and loaded from YAML files.
    They can be composed from reusable phase definitions.
    """
    id: str
    name: str
    description: str = ""

    phases: list[PhaseDefinition]

    # Metadata
    estimated_minutes: int | None = None  # Auto-calculated if not set
    tags: list[str] = Field(default_factory=list)

    # Agent configuration
    model: str = "sonnet"  # Default model for this workflow
    system_prompt_prefix: str = ""  # Added to all phase prompts

    class Config:
        extra = "allow"

    def model_post_init(self, __context: Any) -> None:
        """Calculate estimated_minutes from phases if not set."""
        if self.estimated_minutes is None:
            self.estimated_minutes = sum(p.estimated_minutes for p in self.phases)

    @property
    def total_weight(self) -> int:
        """Sum of all phase weights (should be ~100)."""
        return sum(p.weight for p in self.phases)

    def get_phase(self, phase_id: str) -> PhaseDefinition | None:
        """Get a phase by ID."""
        for phase in self.phases:
            if phase.id == phase_id:
                return phase
        return None

    def get_next_phase(self, current_phase_id: str | None) -> PhaseDefinition | None:
        """Get the next phase after the current one."""
        if current_phase_id is None:
            return self.phases[0] if self.phases else None

        for i, phase in enumerate(self.phases):
            if phase.id == current_phase_id:
                if i + 1 < len(self.phases):
                    return self.phases[i + 1]
                return None
        return None

    def get_phase_index(self, phase_id: str) -> int:
        """Get the index of a phase (for progress calculation)."""
        for i, phase in enumerate(self.phases):
            if phase.id == phase_id:
                return i
        return -1


class WorkflowRegistry:
    """
    Registry for loaded workflows.

    Workflows are loaded from YAML files at startup and
    cached for fast access.
    """

    def __init__(self):
        self._workflows: dict[str, WorkflowDefinition] = {}

    def register(self, workflow: WorkflowDefinition) -> None:
        """Register a workflow."""
        self._workflows[workflow.id] = workflow

    def get(self, workflow_id: str) -> WorkflowDefinition | None:
        """Get a workflow by ID."""
        return self._workflows.get(workflow_id)

    def list(self) -> list[WorkflowDefinition]:
        """List all registered workflows."""
        return list(self._workflows.values())

    def list_summary(self) -> list[dict]:
        """List workflows with summary info only."""
        return [
            {
                "id": w.id,
                "name": w.name,
                "description": w.description,
                "phases": len(w.phases),
                "estimated_minutes": w.estimated_minutes,
                "tags": w.tags,
            }
            for w in self._workflows.values()
        ]


# Global registry instance
_registry = WorkflowRegistry()


def get_registry() -> WorkflowRegistry:
    """Get the global workflow registry."""
    return _registry


def load_workflow_from_yaml(path: Path) -> WorkflowDefinition:
    """Load a single workflow from a YAML file."""
    with open(path) as f:
        data = yaml.safe_load(f)
    return WorkflowDefinition(**data)


def load_workflows(workflows_dir: Path | None = None) -> WorkflowRegistry:
    """
    Load all workflows from YAML files.

    Args:
        workflows_dir: Directory containing workflow YAML files.
                      Defaults to ./workflows relative to this file.

    Returns:
        The populated workflow registry.
    """
    if workflows_dir is None:
        workflows_dir = Path(__file__).parent.parent / "workflows"

    registry = get_registry()

    if not workflows_dir.exists():
        return registry

    # Load all .yaml and .yml files
    for path in workflows_dir.glob("*.yaml"):
        if path.name.startswith("_"):  # Skip files starting with _
            continue
        try:
            workflow = load_workflow_from_yaml(path)
            registry.register(workflow)
        except Exception as e:
            print(f"Warning: Failed to load workflow from {path}: {e}")

    for path in workflows_dir.glob("*.yml"):
        if path.name.startswith("_"):
            continue
        try:
            workflow = load_workflow_from_yaml(path)
            registry.register(workflow)
        except Exception as e:
            print(f"Warning: Failed to load workflow from {path}: {e}")

    return registry
