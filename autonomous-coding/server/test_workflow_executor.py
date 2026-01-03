#!/usr/bin/env python3
"""
Test: WorkflowExecutor Integration
==================================

Verifies that WorkflowExecutor works end-to-end with the SDK.
Tests the full phase-by-phase execution flow.

Usage:
    cd server
    uv run test_workflow_executor.py
"""

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
sys.path.insert(0, str(Path(__file__).parent.parent))

from models.task import Task, Todo
from models.workflow import load_workflows, get_registry
from workflow_executor import WorkflowExecutor, ExecutionResult


async def test_workflow_executor():
    """Test WorkflowExecutor with a simple task."""

    print("=" * 60)
    print("WorkflowExecutor Integration Test")
    print("=" * 60)
    print()

    # Load workflows
    workflows_dir = Path(__file__).parent / "workflows"
    load_workflows(workflows_dir)
    registry = get_registry()

    print(f"Loaded {len(registry.list())} workflows:")
    for w in registry.list():
        print(f"  - {w.id}: {w.name} ({len(w.phases)} phases)")
    print()

    # Get default workflow
    workflow = registry.get("default")
    if not workflow:
        print("❌ No default workflow found!")
        return False

    print(f"Using workflow: {workflow.name}")
    print(f"Phases: {[p.name for p in workflow.phases]}")
    print()

    # Create test task
    test_dir = Path("/tmp/test_workflow_executor_project")
    test_dir.mkdir(parents=True, exist_ok=True)

    # Add a simple file for context
    (test_dir / "README.md").write_text("# Test Project\n\nThis is a test project.")

    task = Task(
        id="test-task-1",
        description="Create a simple hello world function in Python. Keep it minimal.",
        category="functional",
        status="in_progress",
        workflow_id="default",
        todos=[
            Todo(
                id="1",
                content="Analyze the task requirements",
                status="pending",
                source_phase="plan",
                target_phase="plan",
            ),
            Todo(
                id="2",
                content="Create hello.py with hello_world function",
                status="pending",
                source_phase="plan",
                target_phase="execute",
            ),
        ],
    )

    print(f"Task: {task.description}")
    print(f"Todos: {len(task.todos)}")
    print()

    # Track progress
    progress_updates = []
    log_messages = []

    async def on_progress(phase, phase_progress, overall_progress, message):
        progress_updates.append((phase, overall_progress, message))
        print(f"  Progress: [{phase}] {overall_progress}% - {message}")

    async def on_log(message, level, tool=None):
        log_messages.append((level, message))
        if tool:
            print(f"  [{level.upper()}] [{tool}] {message}")
        else:
            print(f"  [{level.upper()}] {message}")

    async def on_phase_start(task_id, phase_id):
        print(f"\n▶ Phase starting: {phase_id}")

    async def on_phase_complete(task_id, phase_id):
        print(f"✓ Phase complete: {phase_id}\n")

    # Create executor
    executor = WorkflowExecutor(
        task=task,
        workflow=workflow,
        project_dir=test_dir,
        model="haiku",  # Use haiku for faster testing
        on_progress=on_progress,
        on_log=on_log,
        on_phase_start=on_phase_start,
        on_phase_complete=on_phase_complete,
    )

    print("-" * 60)
    print("Starting execution...")
    print("-" * 60)

    # Execute
    result = await executor.execute()

    print()
    print("=" * 60)
    print("RESULTS")
    print("=" * 60)

    print(f"Success: {result.success}")
    print(f"Phases completed: {result.phases_completed}")

    if result.error:
        print(f"Error: {result.error}")

    print()
    print(f"Progress updates: {len(progress_updates)}")
    print(f"Log messages: {len(log_messages)}")

    # Check context accumulated
    print()
    print("Context accumulated:")
    for key, value in result.context.items():
        if isinstance(value, dict):
            print(f"  {key}:")
            for k, v in value.items():
                if isinstance(v, str) and len(v) > 50:
                    v = v[:50] + "..."
                print(f"    {k}: {v}")
        else:
            print(f"  {key}: {value}")

    print()
    if result.success:
        print("🎉 WorkflowExecutor test PASSED!")

        # Check if files were created
        created_files = list(test_dir.glob("*.py"))
        if created_files:
            print(f"\nFiles created: {[f.name for f in created_files]}")
    else:
        print("❌ WorkflowExecutor test FAILED")

    return result.success


if __name__ == "__main__":
    success = asyncio.run(test_workflow_executor())
    sys.exit(0 if success else 1)
