"""
Workflow Executor
=================

Executes tasks by running workflow phases sequentially.
Each phase uses its own agent_prompt from the workflow definition.

Key features:
- Single client across all phases (context preserved)
- Phase-specific prompts from workflow YAML
- Todo tracking with [T#] format
- Context accumulation between phases
"""

import asyncio
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Optional

# Add parent directory for imports
sys.path.insert(0, str(Path(__file__).parent.parent))

from client import create_client
from models.task import Task, Todo
from models.workflow import PhaseDefinition, WorkflowDefinition

from agent_instructions import AGENT_INSTRUCTIONS


@dataclass
class PhaseOutput:
    """Output from a single phase execution."""

    phase_id: str
    phase_name: str
    summary: str = ""
    files_touched: list[str] = field(default_factory=list)
    todos_completed: list[str] = field(default_factory=list)
    tool_count: int = 0
    raw_response: str = ""

    def to_dict(self) -> dict:
        return {
            "phase_id": self.phase_id,
            "phase_name": self.phase_name,
            "summary": self.summary,
            "files_touched": self.files_touched,
            "todos_completed": self.todos_completed,
            "tool_count": self.tool_count,
        }


@dataclass
class ExecutionResult:
    """Result of executing an entire workflow."""

    success: bool
    phases_completed: list[str] = field(default_factory=list)
    context: dict = field(default_factory=dict)
    error: Optional[str] = None
    failed_phase: Optional[str] = None

    def to_dict(self) -> dict:
        return {
            "success": self.success,
            "phases_completed": self.phases_completed,
            "context": self.context,
            "error": self.error,
            "failed_phase": self.failed_phase,
        }


# Type aliases for callbacks
ProgressCallback = Callable[[str, int, int, str], Any]  # phase, phase_progress, overall_progress, message
LogCallback = Callable[[str, str, Optional[str]], Any]  # message, level, tool
PhaseCallback = Callable[[str, str], Any]  # task_id, phase_id
TodoCallback = Callable[[str, str, str], Any]  # task_id, todo_id, status


class WorkflowExecutor:
    """
    Executes a workflow for a task, phase by phase.

    Each phase:
    1. Builds a prompt using AGENT_INSTRUCTIONS + phase.agent_prompt + context
    2. Sends to Claude via SDK
    3. Processes response, observing tool usage
    4. Accumulates output into context for next phase
    """

    def __init__(
        self,
        task: Task,
        workflow: WorkflowDefinition,
        project_dir: Path,
        model: str = "sonnet",
        # Callbacks for progress reporting
        on_progress: Optional[ProgressCallback] = None,
        on_log: Optional[LogCallback] = None,
        on_phase_start: Optional[PhaseCallback] = None,
        on_phase_complete: Optional[PhaseCallback] = None,
        on_todo_update: Optional[TodoCallback] = None,
    ):
        self.task = task
        self.workflow = workflow
        self.project_dir = project_dir
        self.model = model

        # Callbacks
        self.on_progress = on_progress
        self.on_log = on_log
        self.on_phase_start = on_phase_start
        self.on_phase_complete = on_phase_complete
        self.on_todo_update = on_todo_update

        # Execution state
        self.context: dict[str, Any] = {"task": self._task_to_context()}
        self.current_phase: Optional[PhaseDefinition] = None
        self.tool_count = 0

    def _task_to_context(self) -> dict:
        """Convert task to context dict.

        If task has a title, format as:
            Task: {title}

            Details:
            {description}

        Otherwise, just use description for backward compatibility.
        """
        # Build formatted description with title if present
        title = getattr(self.task, "title", None)
        description = self.task.description

        if title:
            formatted_description = f"Task: {title}\n\nDetails:\n{description}"
        else:
            formatted_description = description

        return {
            "id": self.task.id,
            "title": title,  # Include title separately for structured access
            "description": description,  # Original description
            "formatted_description": formatted_description,  # Title + description combined
            "category": self.task.category,
            "priority": getattr(self.task, "priority", "normal"),
            "steps": getattr(self.task, "steps", []),
        }

    async def execute(self) -> ExecutionResult:
        """
        Execute the entire workflow.

        Returns ExecutionResult with success/failure status.
        """
        phases_completed = []

        await self._log(f"Starting workflow: {self.workflow.name}", "info")

        try:
            # Create client ONCE for entire workflow
            client = create_client(self.project_dir, self.model)

            async with client:
                for phase in self.workflow.phases:
                    self.current_phase = phase

                    # Notify phase start
                    await self._emit_phase_start(phase)
                    await self._log(f"[PHASE: {phase.name}] Starting...", "info")

                    # Execute phase
                    output = await self._execute_phase(client, phase)

                    # Store output in context (namespaced by phase)
                    self.context[phase.id] = output.to_dict()

                    # Cleanup todos for this phase
                    await self._cleanup_phase_todos(phase.id)

                    # Notify phase complete
                    await self._emit_phase_complete(phase)
                    await self._log(f"[PHASE: {phase.name}] Complete", "success")

                    phases_completed.append(phase.id)

            return ExecutionResult(
                success=True,
                phases_completed=phases_completed,
                context=self.context,
            )

        except Exception as e:
            error_msg = str(e)
            await self._log(f"Execution failed: {error_msg}", "error")

            return ExecutionResult(
                success=False,
                phases_completed=phases_completed,
                context=self.context,
                error=error_msg,
                failed_phase=self.current_phase.id if self.current_phase else None,
            )

    async def _execute_phase(self, client, phase: PhaseDefinition) -> PhaseOutput:
        """Execute a single phase."""

        # Build phase-specific prompt
        prompt = self._build_phase_prompt(phase)

        # Send to Claude
        await client.query(prompt)

        # Process response stream
        output = await self._process_response(client, phase)

        return output

    def _build_phase_prompt(self, phase: PhaseDefinition) -> str:
        """
        Build the prompt for a phase.

        Structure:
        1. AGENT_INSTRUCTIONS (static)
        2. Current todos for this phase
        3. [PHASE: name] + agent_prompt
        4. Context from previous phases
        """
        parts = [
            AGENT_INSTRUCTIONS,
            "",
            "## Current Todos",
            self._format_todos_for_phase(phase.id),
            "",
            f"[PHASE: {phase.name}]",
            phase.agent_prompt or f"Execute the {phase.name} phase.",
            "",
            "## Context",
            self._format_context(phase.inputs),
        ]

        return "\n".join(parts)

    def _format_todos_for_phase(self, phase_id: str) -> str:
        """Format todos assigned to this phase with [T#] IDs."""
        phase_todos = [t for t in self.task.todos if t.target_phase == phase_id]

        if not phase_todos:
            return "No specific todos for this phase. Work based on the task description."

        lines = []
        for todo in phase_todos:
            status_mark = "x" if todo.status == "done" else " "
            lines.append(f"- [{status_mark}] [T{todo.id}] {todo.content}")

        return "\n".join(lines)

    def _format_context(self, inputs: list[str]) -> str:
        """Format context from previous phases based on input requirements."""
        if not inputs:
            return "No previous context."

        parts = []

        for input_path in inputs:
            # Parse input path like "task.description" or "planning.todos"
            if "." in input_path:
                namespace, key = input_path.split(".", 1)
                if namespace in self.context:
                    value = self.context[namespace].get(key, "Not available")
                    parts.append(f"### {input_path}\n{value}")
            elif input_path in self.context:
                # Direct namespace access
                parts.append(f"### {input_path}\n{self.context[input_path]}")

        if not parts:
            return "No matching context found."

        return "\n\n".join(parts)

    async def _process_response(self, client, phase: PhaseDefinition) -> PhaseOutput:
        """
        Process streaming response from Claude.

        Observes:
        - Tool usage (especially TodoWrite, file operations)
        - Text responses for summary
        - Progress updates
        """
        output = PhaseOutput(phase_id=phase.id, phase_name=phase.name)
        response_texts = []
        phase_tool_count = 0

        async for msg in client.receive_response():
            msg_type = type(msg).__name__

            if msg_type == "AssistantMessage" and hasattr(msg, "content"):
                for block in msg.content:
                    block_type = type(block).__name__

                    # Collect text for summary
                    if block_type == "TextBlock" and hasattr(block, "text"):
                        response_texts.append(block.text)

                    # Observe tool usage
                    if block_type == "ToolUseBlock" and hasattr(block, "name"):
                        tool_name = block.name
                        phase_tool_count += 1
                        self.tool_count += 1

                        # Handle specific tools
                        await self._handle_tool_use(tool_name, block, output)

                        # Emit progress
                        await self._emit_progress(
                            phase.name,
                            min(100, phase_tool_count * 5),
                            f"Using {tool_name}",
                        )

        # Extract summary from last text block
        if response_texts:
            # Use last substantial text as summary
            for text in reversed(response_texts):
                if len(text.strip()) > 20:
                    output.summary = text[:500]  # Truncate long summaries
                    break

        output.raw_response = "\n".join(response_texts)
        output.tool_count = phase_tool_count

        return output

    async def _handle_tool_use(self, tool_name: str, block, output: PhaseOutput):
        """Handle specific tool usage."""
        if not hasattr(block, "input"):
            return

        inp = block.input if isinstance(block.input, dict) else {}

        # File operations
        if tool_name in ("Read", "Write", "Edit"):
            file_path = inp.get("file_path") or inp.get("path")
            if file_path:
                # Extract just filename for display
                filename = str(file_path).split("/")[-1]
                if filename not in output.files_touched:
                    output.files_touched.append(filename)

        # Todo updates
        if tool_name == "TodoWrite":
            todos = inp.get("todos", [])
            for todo_data in todos:
                content = todo_data.get("content", "")
                status = todo_data.get("status", "")

                # Try to match to our todos
                matched_todo = self._match_todo(content)
                if matched_todo and status == "completed":
                    output.todos_completed.append(matched_todo.id)
                    await self._emit_todo_update(matched_todo.id, "done")

        # Log tool usage
        await self._log(f"Tool: {tool_name}", "tool", tool_name)

    def _match_todo(self, claude_text: str) -> Optional[Todo]:
        """
        Match Claude's todo text to our todos.

        Two-tier matching:
        1. ID prefix match: "[T1] ..." → find todo with id "1"
        2. Full text match: exact content match
        """
        # 1. Try ID prefix match
        match = re.match(r"\[T(\w+)\]", claude_text)
        if match:
            todo_id = match.group(1)
            for todo in self.task.todos:
                if todo.id == todo_id:
                    return todo

        # 2. Try full text match
        for todo in self.task.todos:
            full_with_prefix = f"[T{todo.id}] {todo.content}"
            if claude_text == todo.content or claude_text == full_with_prefix:
                return todo

        return None

    async def _cleanup_phase_todos(self, phase_id: str):
        """Mark unfinished todos for this phase as unknown."""
        for todo in self.task.todos:
            if todo.target_phase == phase_id and todo.status in ("pending", "in_progress"):
                todo.status = "unknown"
                await self._emit_todo_update(todo.id, "unknown")
                await self._log(f"Todo incomplete: [T{todo.id}] {todo.content[:30]}...", "warning")

    # ========== Callback Helpers ==========

    async def _emit_progress(self, phase: str, phase_progress: int, message: str):
        """Emit progress update."""
        if self.on_progress:
            # Calculate overall progress based on phase weights
            overall = self._calculate_overall_progress(phase_progress)
            try:
                result = self.on_progress(phase, phase_progress, overall, message)
                if asyncio.iscoroutine(result):
                    await result
            except Exception:
                pass  # Don't fail execution on progress errors

    def _calculate_overall_progress(self, phase_progress: int) -> int:
        """Calculate overall progress based on phase weights."""
        if not self.current_phase:
            return 0

        total_weight = sum(p.weight for p in self.workflow.phases)
        completed_weight = sum(
            p.weight for p in self.workflow.phases
            if self.context.get(p.id) is not None
        )

        current_weight = self.current_phase.weight
        current_contribution = (phase_progress / 100) * current_weight

        return int(((completed_weight + current_contribution) / total_weight) * 100)

    async def _emit_phase_start(self, phase: PhaseDefinition):
        """Emit phase start event."""
        if self.on_phase_start:
            try:
                result = self.on_phase_start(self.task.id, phase.id)
                if asyncio.iscoroutine(result):
                    await result
            except Exception:
                pass

    async def _emit_phase_complete(self, phase: PhaseDefinition):
        """Emit phase complete event."""
        if self.on_phase_complete:
            try:
                result = self.on_phase_complete(self.task.id, phase.id)
                if asyncio.iscoroutine(result):
                    await result
            except Exception:
                pass

    async def _emit_todo_update(self, todo_id: str, status: str):
        """Emit todo update event."""
        if self.on_todo_update:
            try:
                result = self.on_todo_update(self.task.id, todo_id, status)
                if asyncio.iscoroutine(result):
                    await result
            except Exception:
                pass

    async def _log(self, message: str, level: str = "info", tool: Optional[str] = None):
        """Emit log message."""
        if self.on_log:
            try:
                result = self.on_log(message, level, tool)
                if asyncio.iscoroutine(result):
                    await result
            except Exception:
                pass
        else:
            print(f"[{level.upper()}] {message}")
