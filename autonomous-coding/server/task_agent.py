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
from datetime import datetime
from pathlib import Path
from typing import Optional

# Add parent directory to path for imports
sys.path.insert(0, str(Path(__file__).parent.parent))

from claude_code_sdk import ClaudeCodeOptions, ClaudeSDKClient

from client import create_client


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

    async def execute_task(self, task: dict) -> bool:
        """
        Execute a single task using Claude Agent SDK.

        Returns True if task completed successfully, False otherwise.
        """
        task_id = task["id"]
        description = task["description"]
        steps = task.get("steps", [])
        self.current_task_id = task_id
        self.tool_count = 0

        await self.log(f"Starting task: {description[:50]}...", "info")
        await self.update_task(task_id, "in_progress")

        # Phase 1: Planning (0-20% overall)
        await self.update_progress(
            task_id,
            phase="planning",
            phase_progress=0,
            overall_progress=0,
            message="Analyzing task requirements..."
        )

        try:
            # Create client for this task
            client = create_client(self.project_dir, self.model)

            # Build prompt for the task
            prompt = self._build_task_prompt(task)

            # Update planning progress
            await self.update_progress(
                task_id,
                phase="planning",
                phase_progress=50,
                overall_progress=10,
                message="Creating execution plan..."
            )

            async with client:
                # Send query
                await client.query(prompt)

                # Planning complete, move to coding phase (20-90% overall)
                await self.update_progress(
                    task_id,
                    phase="coding",
                    phase_progress=0,
                    overall_progress=20,
                    message="Starting implementation..."
                )

                # Process response
                async for msg in client.receive_response():
                    # Check for pause/stop
                    state = await self.get_agent_state()
                    if state["status"] == "stopped":
                        await self.log("Received stop signal, aborting task", "info")
                        await self.update_progress(
                            task_id,
                            phase="idle",
                            overall_progress=0,
                            message="Stopped by user"
                        )
                        await self.update_task(task_id, "planned")
                        return False
                    if state["status"] == "paused":
                        await self.log("Paused during task execution", "info")
                        await self.update_progress(
                            task_id,
                            phase="coding",
                            message="Paused..."
                        )
                        # Wait for resume or stop
                        while True:
                            await asyncio.sleep(PAUSE_CHECK_INTERVAL)
                            state = await self.get_agent_state()
                            if state["status"] == "running":
                                await self.log("Resumed", "info")
                                await self.update_progress(
                                    task_id,
                                    phase="coding",
                                    message="Resuming..."
                                )
                                break
                            if state["status"] == "stopped":
                                await self.update_task(task_id, "planned")
                                return False

                    # Process message and update progress
                    msg_type = type(msg).__name__
                    if msg_type == "AssistantMessage" and hasattr(msg, "content"):
                        for block in msg.content:
                            block_type = type(block).__name__

                            # Log text responses from Claude (summarized)
                            if block_type == "TextBlock" and hasattr(block, "text"):
                                text = block.text
                                if len(text) > 100:
                                    # Log first 100 chars + indicator of more
                                    summary = text[:100].replace('\n', ' ') + f"... ({len(text)} chars)"
                                else:
                                    summary = text.replace('\n', ' ')
                                await self.log(f"💬 {summary}", "info")

                            if block_type == "ToolUseBlock" and hasattr(block, "name"):
                                tool_name = block.name
                                self.tool_count += 1

                                # Extract file being worked on from tool input
                                current_file = None
                                tool_detail = ""
                                if hasattr(block, "input") and isinstance(block.input, dict):
                                    inp = block.input
                                    # Try to get file path from common tool parameters
                                    current_file = (
                                        inp.get("file_path") or
                                        inp.get("path") or
                                        inp.get("file") or
                                        inp.get("filename")
                                    )

                                    # Build detailed log message based on tool type
                                    if tool_name == "Read":
                                        tool_detail = f"📖 Reading: {current_file or 'file'}"
                                    elif tool_name == "Write":
                                        content_preview = str(inp.get("content", ""))[:50]
                                        tool_detail = f"📝 Writing: {current_file or 'file'} ({len(str(inp.get('content', '')))} chars)"
                                    elif tool_name == "Edit":
                                        old_str = str(inp.get("old_string", ""))[:30]
                                        new_str = str(inp.get("new_string", ""))[:30]
                                        tool_detail = f"✏️ Editing: {current_file or 'file'} - replacing '{old_str}...' with '{new_str}...'"
                                    elif tool_name == "Bash":
                                        cmd = str(inp.get("command", ""))[:60]
                                        tool_detail = f"💻 Running: {cmd}"
                                    elif tool_name == "Glob":
                                        pattern = inp.get("pattern", "")
                                        tool_detail = f"🔍 Searching: {pattern}"
                                    elif tool_name == "Grep":
                                        pattern = inp.get("pattern", "")
                                        tool_detail = f"🔎 Grep: {pattern}"
                                    else:
                                        # Generic tool log
                                        tool_detail = f"🔧 {tool_name}"
                                        if current_file:
                                            tool_detail += f": {current_file}"

                                    if current_file and "/" in str(current_file):
                                        # Extract just the filename for display
                                        current_file = str(current_file).split("/")[-1]

                                # Log the detailed tool usage
                                await self.log(tool_detail or f"🔧 {tool_name}", "tool", tool_name)

                                # Calculate progress based on tool usage
                                # Assume average task uses ~20-50 tools
                                estimated_progress = min(90, 20 + (self.tool_count * 2))

                                # Build activity message for progress bar
                                activity_msg = tool_detail or f"Using {tool_name}"
                                if len(activity_msg) > 50:
                                    activity_msg = activity_msg[:47] + "..."

                                await self.update_progress(
                                    task_id,
                                    phase="coding",
                                    phase_progress=min(100, self.tool_count * 3),
                                    overall_progress=estimated_progress,
                                    message=activity_msg,
                                    current_file=current_file
                                )

                    # Log tool results too
                    if msg_type == "ToolResultMessage" and hasattr(msg, "content"):
                        for result in msg.content:
                            if hasattr(result, "content"):
                                content = str(result.content)
                                if "error" in content.lower() or "failed" in content.lower():
                                    # Log errors from tool results
                                    error_preview = content[:150].replace('\n', ' ')
                                    await self.log(f"⚠️ Tool output: {error_preview}...", "error")

            # Phase 3: Complete (90-100% overall)
            await self.update_progress(
                task_id,
                phase="complete",
                phase_progress=100,
                overall_progress=100,
                message="Task completed successfully"
            )

            await self.log(f"Completed: {description[:50]}...", "success")
            await self.update_task(task_id, "done")
            return True

        except Exception as e:
            error_msg = str(e)[:100]
            await self.log(f"Task failed: {error_msg}", "error")
            await self.update_progress(
                task_id,
                phase="failed",
                overall_progress=0,
                message="Task failed",
                error_summary=error_msg
            )
            await self.update_task(task_id, "failed")
            return False
        finally:
            self.current_task_id = None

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
        await self.log("Task agent started", "info")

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
