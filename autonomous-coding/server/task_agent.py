#!/usr/bin/env python3
"""
Task Agent - Claude agent that integrates with Task Server
==========================================================

This agent:
1. Polls for tasks from the task server
2. Picks up planned tasks and moves them to in_progress
3. Executes tasks using Claude Agent SDK
4. Updates task status via API
5. Reports logs via API
6. Respects pause/stop signals from the server

Usage:
    uv run task_agent.py --project-dir ./my_project
"""

import asyncio
import httpx
import json
import sys
import uuid
from datetime import datetime
from pathlib import Path
from typing import Optional

# Add parent directory to path for imports
sys.path.insert(0, str(Path(__file__).parent.parent))

from claude_code_sdk import ClaudeCodeOptions, ClaudeSDKClient

from client import create_client
from workflow_executor import WorkflowExecutor, ExecutionResult
from models.workflow import get_registry, load_workflows, WorkflowDefinition
from models.task import Task, Todo


# Configuration
API_BASE = "http://localhost:8080/api"
POLL_INTERVAL = 2.0  # seconds between task checks
PAUSE_CHECK_INTERVAL = 0.5  # seconds between pause checks during execution


class TaskAgent:
    """Agent that executes tasks from the task server."""

    def __init__(self, project_dir: Path, model: str = "sonnet"):
        self.project_dir = project_dir
        self.model = model
        self.http_client = httpx.AsyncClient(base_url=API_BASE, timeout=30.0)
        self.running = False
        self.current_task_id: Optional[str] = None
        self.tool_count = 0  # Track tool usage for progress estimation

    async def log(self, message: str, level: str = "info", tool: str = None, task_id: str = None):
        """Send log entry to the task server."""
        try:
            payload = {
                "timestamp": datetime.now().strftime("%H:%M:%S"),
                "message": message,
                "level": level,
                "tool": tool,
                "source": "task-agent",
            }
            # Use provided task_id or fall back to current_task_id
            effective_task_id = task_id or self.current_task_id
            if effective_task_id:
                payload["task_id"] = effective_task_id

            await self.http_client.post("/logs", json=payload)
        except Exception as e:
            print(f"[LOG ERROR] {e}")

    async def update_progress(
        self,
        task_id: str,
        phase: str,
        phase_progress: int = 0,
        overall_progress: int = 0,
        message: Optional[str] = None,
        current_file: Optional[str] = None,
        current_step_index: Optional[int] = None,
        error_summary: Optional[str] = None,
    ):
        """Update task execution progress on the server."""
        try:
            payload = {
                "phase": phase,
                "phase_progress": phase_progress,
                "overall_progress": overall_progress,
            }
            if message:
                payload["message"] = message
            if current_file:
                payload["current_file"] = current_file
            if current_step_index is not None:
                payload["current_step_index"] = current_step_index
            if error_summary:
                payload["error_summary"] = error_summary

            await self.http_client.post(f"/tasks/{task_id}/progress", json=payload)
        except Exception as e:
            print(f"[PROGRESS ERROR] {e}")

    async def get_agent_state(self) -> dict:
        """Get current agent state from server."""
        try:
            resp = await self.http_client.get("/agent/state")
            return resp.json()
        except Exception:
            return {"status": "stopped"}

    async def get_next_task(self) -> Optional[dict]:
        """Get the next task from planned column (highest priority first, ordered by order field)."""
        try:
            resp = await self.http_client.get("/tasks")
            tasks = resp.json()

            # Find planned tasks sorted by order (lower = first in queue)
            planned = [t for t in tasks if t["status"] == "planned"]
            if not planned:
                return None

            # Sort by order field (tasks are executed in the order they appear in the planned column)
            planned.sort(key=lambda t: t.get("order", 0))
            return planned[0]
        except Exception as e:
            await self.log(f"Error fetching tasks: {e}", "error")
            return None

    async def update_task(self, task_id: str, status: str):
        """Update task status via API."""
        try:
            await self.http_client.patch(f"/tasks/{task_id}", json={"status": status})
        except Exception as e:
            await self.log(f"Error updating task: {e}", "error")

    async def update_todo(self, task_id: str, todo_id: str, status: str, output: Optional[str] = None):
        """Update a todo's status via API."""
        try:
            payload = {"status": status}
            if output:
                payload["output"] = output
            await self.http_client.patch(f"/tasks/{task_id}/todos/{todo_id}", json=payload)
        except Exception as e:
            await self.log(f"Error updating todo: {e}", "error")

    async def start_next_phase(self, task_id: str):
        """Start the next workflow phase."""
        try:
            resp = await self.http_client.post(f"/tasks/{task_id}/phase/start")
            if resp.status_code == 200:
                data = resp.json()
                phase_name = data.get("phase", {}).get("name", "unknown")
                await self.log(f"🔄 Phase started: {phase_name}", "info")
                return True
            return False
        except Exception as e:
            await self.log(f"Error starting phase: {e}", "error")
            return False

    async def complete_current_phase(self, task_id: str):
        """Complete the current workflow phase."""
        try:
            resp = await self.http_client.post(f"/tasks/{task_id}/phase/complete")
            if resp.status_code == 200:
                await self.log(f"✅ Phase completed", "success")
                return True
            return False
        except Exception as e:
            await self.log(f"Error completing phase: {e}", "error")
            return False

    async def execute_task(self, task: dict) -> bool:
        """
        Execute a single task using WorkflowExecutor.

        Returns True if task completed successfully, False otherwise.
        """
        task_id = task["id"]
        description = task["description"]
        self.current_task_id = task_id
        self.tool_count = 0

        await self.log(f"Starting task: {description[:50]}...", "info")
        await self.update_task(task_id, "in_progress")

        try:
            # Convert dict to Task model
            task_model = self._dict_to_task(task)

            # Load workflow from registry
            workflow = self._get_workflow_for_task(task_model)
            if not workflow:
                await self.log(f"No workflow found for task, using default", "warning")
                workflow = self._get_default_workflow()

            if not workflow:
                raise RuntimeError("No workflow available for task execution")

            await self.log(f"Using workflow: {workflow.name}", "info")

            # Create callback wrappers
            async def on_progress(phase: str, phase_progress: int, overall_progress: int, message: str):
                await self.update_progress(
                    task_id,
                    phase=phase,
                    phase_progress=phase_progress,
                    overall_progress=overall_progress,
                    message=message
                )

            async def on_log(message: str, level: str, tool: Optional[str] = None):
                await self.log(message, level, tool, task_id)

            async def on_phase_start(tid: str, phase_id: str):
                await self.start_next_phase(tid)
                # Check for pause/stop between phases
                state = await self.get_agent_state()
                if state["status"] == "stopped":
                    raise InterruptedError("Stopped by user")
                if state["status"] == "paused":
                    await self.log("Paused between phases", "info")
                    await self._wait_for_resume_or_stop()

            async def on_phase_complete(tid: str, phase_id: str):
                await self.complete_current_phase(tid)

            async def on_todo_update(tid: str, todo_id: str, status: str):
                await self.update_todo(tid, todo_id, status)

            # Create and run executor
            executor = WorkflowExecutor(
                task=task_model,
                workflow=workflow,
                project_dir=self.project_dir,
                model=self.model,
                on_progress=on_progress,
                on_log=on_log,
                on_phase_start=on_phase_start,
                on_phase_complete=on_phase_complete,
                on_todo_update=on_todo_update,
            )

            result: ExecutionResult = await executor.execute()

            if result.success:
                await self.update_progress(
                    task_id,
                    phase="complete",
                    phase_progress=100,
                    overall_progress=100,
                    message="Task completed successfully"
                )
                await self.log(f"Completed: {description[:50]}...", "success")
                await self.update_task(task_id, "ready_for_review")
                return True
            else:
                # Keep task in_progress for user decision
                error_msg = result.error or "Unknown error"
                await self.log(f"Task execution failed: {error_msg[:100]}", "error")
                await self.update_progress(
                    task_id,
                    phase=result.failed_phase or "failed",
                    overall_progress=self._calculate_partial_progress(result),
                    message="Execution failed - awaiting user decision",
                    error_summary=error_msg[:200]
                )
                # Don't change status - let user decide what to do
                return False

        except InterruptedError as e:
            # User stopped execution
            await self.log("Received stop signal, aborting task", "info")
            await self.update_progress(
                task_id,
                phase="idle",
                overall_progress=0,
                message="Stopped by user"
            )
            await self.update_task(task_id, "planned")
            return False

        except Exception as e:
            error_msg = str(e)[:200]
            await self.log(f"Task failed: {error_msg}", "error")
            await self.update_progress(
                task_id,
                phase="failed",
                overall_progress=0,
                message="Task failed",
                error_summary=error_msg
            )
            # Keep in_progress for user to review
            return False

        finally:
            self.current_task_id = None

    def _dict_to_task(self, task_dict: dict) -> Task:
        """Convert API task dict to Task model."""
        # Extract todos from dict format to Todo models
        todos = []
        for todo_dict in task_dict.get("todos", []):
            todo = Todo(
                id=todo_dict.get("id", str(uuid.uuid4())),
                content=todo_dict.get("content", ""),
                status=todo_dict.get("status", "pending"),
                source_phase=todo_dict.get("source_phase", "execute"),
                target_phase=todo_dict.get("target_phase", "execute"),
            )
            todos.append(todo)

        return Task(
            id=task_dict["id"],
            description=task_dict["description"],
            category=task_dict.get("category", "functional"),
            priority=task_dict.get("priority", 2),
            order=task_dict.get("order", 0),
            workflow_id=task_dict.get("workflow_id"),
            current_phase_id=task_dict.get("current_phase_id"),
            status=task_dict.get("status", "planned"),
            todos=todos,
        )

    def _get_workflow_for_task(self, task: Task) -> Optional[WorkflowDefinition]:
        """Get workflow for a task from registry."""
        registry = get_registry()

        # If task has explicit workflow_id, use that
        if task.workflow_id:
            workflow = registry.get(task.workflow_id)
            if workflow:
                return workflow

        # Try to find workflow by category
        category_workflow_id = f"{task.category}_workflow"
        workflow = registry.get(category_workflow_id)
        if workflow:
            return workflow

        # Fall back to default workflow
        return registry.get("default") or registry.get("standard")

    def _get_default_workflow(self) -> Optional[WorkflowDefinition]:
        """Get the default workflow."""
        registry = get_registry()
        # Try common default names
        for name in ["default", "standard", "basic"]:
            workflow = registry.get(name)
            if workflow:
                return workflow
        # Return first available workflow
        workflows = registry.list()
        return workflows[0] if workflows else None

    def _calculate_partial_progress(self, result: ExecutionResult) -> int:
        """Calculate progress based on completed phases."""
        if not result.phases_completed:
            return 0
        # Rough estimate: each phase is roughly equal
        # This could be improved by looking at phase weights
        return min(90, len(result.phases_completed) * 25)

    async def _wait_for_resume_or_stop(self):
        """Wait until agent is resumed or stopped."""
        while True:
            await asyncio.sleep(PAUSE_CHECK_INTERVAL)
            state = await self.get_agent_state()
            if state["status"] == "running":
                await self.log("Resumed", "info")
                return
            if state["status"] == "stopped":
                raise InterruptedError("Stopped by user")

    def _build_task_prompt(self, task: dict) -> str:
        """Build a prompt for executing a task."""
        description = task["description"]
        steps = task.get("steps", [])
        category = task.get("category", "functional")

        prompt = f"""You are working on an autonomous coding project.

## Current Task
{description}

## Category
{category}

"""
        if steps:
            prompt += "## Steps\n"
            for i, step in enumerate(steps, 1):
                prompt += f"{i}. {step}\n"
            prompt += "\n"

        prompt += """## Instructions
1. Analyze what needs to be done for this task
2. Implement the necessary changes
3. Test your changes if applicable
4. Ensure code quality and no regressions

Work autonomously to complete this task. Use the available tools (Read, Write, Edit, Bash, etc.) as needed.
"""
        return prompt

    async def run(self):
        """Main agent loop."""
        self.running = True

        # Load workflows from YAML files
        load_workflows()
        registry = get_registry()
        workflow_count = len(registry.list())
        await self.log(f"Task agent started (loaded {workflow_count} workflows)", "info")

        while self.running:
            try:
                # Check agent state
                state = await self.get_agent_state()

                if state["status"] == "stopped":
                    await self.log("Agent stopped", "info")
                    break

                if state["status"] == "paused":
                    await asyncio.sleep(POLL_INTERVAL)
                    continue

                # Get next task
                task = await self.get_next_task()
                if not task:
                    await asyncio.sleep(POLL_INTERVAL)
                    continue

                # Execute task
                await self.execute_task(task)

                # Small delay between tasks
                await asyncio.sleep(1.0)

            except Exception as e:
                await self.log(f"Agent error: {str(e)[:100]}", "error")
                await asyncio.sleep(POLL_INTERVAL)

        self.running = False
        await self.http_client.aclose()
        await self.log("Task agent shutdown", "info")

    async def stop(self):
        """Stop the agent gracefully."""
        self.running = False


async def main():
    import argparse

    parser = argparse.ArgumentParser(description="Task Agent for autonomous coding")
    parser.add_argument(
        "--project-dir",
        type=Path,
        default=Path("./project"),
        help="Project directory to work in",
    )
    parser.add_argument(
        "--model",
        type=str,
        default="sonnet",
        help="Claude model to use",
    )
    args = parser.parse_args()

    # Ensure project directory exists
    args.project_dir.mkdir(parents=True, exist_ok=True)

    print(f"Starting Task Agent")
    print(f"  Project: {args.project_dir.resolve()}")
    print(f"  Model: {args.model}")
    print(f"  API: {API_BASE}")
    print()

    agent = TaskAgent(args.project_dir, args.model)

    try:
        await agent.run()
    except KeyboardInterrupt:
        print("\nShutting down...")
        await agent.stop()


if __name__ == "__main__":
    asyncio.run(main())
