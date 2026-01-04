#!/usr/bin/env python3
"""
Task Server for Autonomous Coding UI
=====================================

REST API + WebSocket server for managing tasks across multiple Claude instances.

Endpoints:
- GET    /api/tasks          - List all tasks
- POST   /api/tasks          - Add a new task
- PATCH  /api/tasks/:id      - Update task (status, priority, etc.)
- DELETE /api/tasks/:id      - Delete a task
- GET    /api/project        - Get project info
- POST   /api/project        - Create/update project
- POST   /api/agent/start    - Start agent execution
- POST   /api/agent/pause    - Pause agent
- POST   /api/agent/stop     - Stop agent
- POST   /api/logs           - Add a log entry (for agents)
- WS     /ws                 - WebSocket for real-time updates

Usage:
    uv run task_server.py
    # Or: uv run uvicorn task_server:app --reload --port 8080
"""

import asyncio
import json
import subprocess
import signal
import sys
import uuid
from datetime import datetime
from pathlib import Path
from typing import Optional, Any
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, computed_field, field_validator

# Import workflow models
from models.workflow import (
    WorkflowDefinition,
    PhaseDefinition,
    WorkflowRegistry,
    load_workflows,
    get_registry,
)
from models.task import Todo, TodoStatus, TaskContext, TaskPriority, VALID_PRIORITIES

# =============================================================================
# Data Models
# =============================================================================

class ExecutionProgress(BaseModel):
    """Real-time execution progress for a task."""
    phase: str = "idle"  # idle, planning, coding, testing, complete, failed
    phase_progress: int = 0  # 0-100 within current phase
    overall_progress: int = 0  # 0-100 overall
    current_file: Optional[str] = None  # Current file being worked on
    message: Optional[str] = None  # Current activity description
    started_at: Optional[str] = None  # When execution started
    last_activity_at: Optional[str] = None  # Last activity timestamp (for stuck detection)
    current_step_index: Optional[int] = None  # DEPRECATED: Use todos instead
    error_summary: Optional[str] = None  # Brief error description if failed


class Task(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    description: str
    category: str = "functional"  # functional, style, infra
    status: str = "backlog"  # backlog, planned, in_progress, ready_for_review, done, failed
    priority: int = 2  # 0=urgent, 1=high, 2=normal, 3=low
    order: int = 0  # Order within column (lower = higher priority)
    source: str = "user"  # Who created: user, agent, claude-xxx
    created_at: str = Field(default_factory=lambda: datetime.now().isoformat())
    completed_at: Optional[str] = None
    session_id: Optional[int] = None
    # Execution progress (real-time updates)
    execution_progress: Optional[ExecutionProgress] = None

    # Workflow execution
    workflow_id: Optional[str] = None  # Which workflow to use
    current_phase_id: Optional[str] = None  # Current phase
    phase_status: dict[str, str] = Field(default_factory=dict)  # {phase_id: status}
    context: TaskContext = Field(default_factory=TaskContext)  # Accumulated context
    todos: list[Todo] = Field(default_factory=list)  # Phase-tagged todos

    @computed_field
    @property
    def steps(self) -> list[str]:
        """Computed from todos for backward compatibility."""
        return [todo.content for todo in self.todos]


class TaskCreate(BaseModel):
    description: str
    category: str = "functional"
    steps: list[str] = Field(default_factory=list)  # Converted to todos on creation
    priority: int = 2
    source: str = "user"
    workflow_id: Optional[str] = None  # Optionally assign a workflow


class TaskUpdate(BaseModel):
    description: Optional[str] = None
    category: Optional[str] = None
    # Note: steps is read-only (computed from todos), use todo endpoints to modify
    status: Optional[str] = None
    priority: Optional[int] = None
    order: Optional[int] = None


class ExecutionProgressUpdate(BaseModel):
    """Request to update task execution progress."""
    phase: Optional[str] = None
    phase_progress: Optional[int] = None
    overall_progress: Optional[int] = None
    current_file: Optional[str] = None
    message: Optional[str] = None
    current_step_index: Optional[int] = None  # DEPRECATED: Use todos instead
    error_summary: Optional[str] = None


class Project(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    description: str
    tech_stack: dict = Field(default_factory=lambda: {"frontend": "React + Vite", "backend": "Node.js + Express"})
    spec: Optional[str] = None
    status: str = "ready"  # describing, planning, ready, running, paused, completed
    current_session: int = 0
    created_at: str = Field(default_factory=lambda: datetime.now().isoformat())


class ProjectCreate(BaseModel):
    name: str
    description: str
    tech_stack: dict = Field(default_factory=lambda: {"frontend": "React + Vite", "backend": "Node.js + Express"})
    spec: Optional[str] = None


class LogEntry(BaseModel):
    timestamp: str = Field(default_factory=lambda: datetime.now().strftime("%H:%M:%S"))
    message: str
    level: str = "info"  # info, tool, error, success, phase
    tool: Optional[str] = None
    source: str = "agent"
    task_id: Optional[str] = None  # Associate log with specific task
    phase_id: Optional[str] = None  # Associate log with workflow phase


class AgentState(BaseModel):
    status: str = "stopped"  # stopped, running, paused
    current_task_id: Optional[str] = None
    current_phase_id: Optional[str] = None  # Current workflow phase
    session_id: int = 0


# =============================================================================
# Data Store (File-based persistence)
# =============================================================================

DATA_DIR = Path(__file__).parent / "data"
TASKS_FILE = DATA_DIR / "tasks.json"
PROJECT_FILE = DATA_DIR / "project.json"
LOGS_FILE = DATA_DIR / "logs.json"

class DataStore:
    def __init__(self):
        DATA_DIR.mkdir(exist_ok=True)
        self.tasks: list[Task] = []
        self.project: Optional[Project] = None
        self.logs: list[LogEntry] = []
        self.agent_state = AgentState()
        self._load()

    def _load(self):
        """Load data from files."""
        if TASKS_FILE.exists():
            data = json.loads(TASKS_FILE.read_text())
            self.tasks = [Task(**t) for t in data]

        if PROJECT_FILE.exists():
            data = json.loads(PROJECT_FILE.read_text())
            self.project = Project(**data)

        if LOGS_FILE.exists():
            data = json.loads(LOGS_FILE.read_text())
            self.logs = [LogEntry(**l) for l in data[-500:]]  # Keep last 500 logs

    def _save_tasks(self):
        """Persist tasks to file."""
        TASKS_FILE.write_text(json.dumps([t.model_dump() for t in self.tasks], indent=2))

    def _save_project(self):
        """Persist project to file."""
        if self.project:
            PROJECT_FILE.write_text(json.dumps(self.project.model_dump(), indent=2))

    def _save_logs(self):
        """Persist logs to file."""
        LOGS_FILE.write_text(json.dumps([l.model_dump() for l in self.logs[-500:]], indent=2))

    # Tasks
    def get_tasks(self) -> list[Task]:
        return self.tasks

    def get_task(self, task_id: str) -> Optional[Task]:
        return next((t for t in self.tasks if t.id == task_id), None)

    def add_task(self, task: Task) -> Task:
        # Auto-assign order based on existing tasks in same status
        if task.order == 0:  # Default order, auto-assign
            same_status_tasks = [t for t in self.tasks if t.status == task.status]
            task.order = max([t.order for t in same_status_tasks], default=-1) + 1
        self.tasks.append(task)
        self._save_tasks()
        return task

    def update_task(self, task_id: str, update: TaskUpdate) -> Optional[Task]:
        task = self.get_task(task_id)
        if not task:
            return None

        update_data = update.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(task, key, value)

        if update.status == "done":
            task.completed_at = datetime.now().isoformat()
            # Auto-complete all phases when task is marked done
            for phase_id in task.phase_status:
                task.phase_status[phase_id] = "done"
            # Auto-complete all pending todos
            for todo in task.todos:
                if todo.status in ("pending", "in_progress"):
                    todo.status = "done"
                    todo.completed_at = datetime.now().isoformat()

        self._save_tasks()
        return task

    def delete_task(self, task_id: str) -> bool:
        task = self.get_task(task_id)
        if task:
            self.tasks.remove(task)
            self._save_tasks()
            return True
        return False

    # Project
    def get_project(self) -> Optional[Project]:
        return self.project

    def set_project(self, project: Project) -> Project:
        self.project = project
        self._save_project()
        return project

    def update_project_status(self, status: str) -> Optional[Project]:
        if self.project:
            self.project.status = status
            self._save_project()
        return self.project

    # Logs
    def get_logs(self, limit: int = 100) -> list[LogEntry]:
        return self.logs[-limit:]

    def add_log(self, log: LogEntry) -> LogEntry:
        self.logs.append(log)
        if len(self.logs) > 1000:
            self.logs = self.logs[-500:]
        self._save_logs()
        return log

    def clear_logs(self):
        self.logs = []
        self._save_logs()


# Global store instance
store = DataStore()


# =============================================================================
# Agent Process Manager
# =============================================================================

class AgentProcessManager:
    """Manages the task agent subprocess."""

    def __init__(self):
        self.process: Optional[subprocess.Popen] = None
        self.project_dir: Optional[Path] = None
        self.model: str = "sonnet"

    def set_project(self, project_dir: Path, model: str = "sonnet"):
        """Set the project directory for the agent."""
        self.project_dir = project_dir
        self.model = model

    def start(self) -> bool:
        """Start the task agent subprocess."""
        if self.process is not None and self.process.poll() is None:
            return True  # Already running

        if self.project_dir is None:
            print("[Agent] No project directory set")
            return False

        try:
            # Run the task agent
            agent_script = Path(__file__).parent / "task_agent.py"

            self.process = subprocess.Popen(
                [
                    sys.executable,
                    str(agent_script),
                    "--project-dir", str(self.project_dir),
                    "--model", self.model,
                ],
                cwd=str(Path(__file__).parent.parent),  # autonomous-coding dir
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
            )
            print(f"[Agent] Started subprocess (PID: {self.process.pid})")
            return True
        except Exception as e:
            print(f"[Agent] Failed to start: {e}")
            return False

    def stop(self):
        """Stop the task agent subprocess."""
        if self.process is None:
            return

        if self.process.poll() is None:  # Still running
            print(f"[Agent] Stopping subprocess (PID: {self.process.pid})")
            self.process.terminate()
            try:
                self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                print("[Agent] Force killing subprocess")
                self.process.kill()
                self.process.wait()

        self.process = None
        print("[Agent] Subprocess stopped")

    def is_running(self) -> bool:
        """Check if agent is running."""
        return self.process is not None and self.process.poll() is None


agent_manager = AgentProcessManager()


# =============================================================================
# WebSocket Manager
# =============================================================================

class ConnectionManager:
    def __init__(self):
        self.active_connections: list[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        print(f"[WS] Client connected. Total: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
        print(f"[WS] Client disconnected. Total: {len(self.active_connections)}")

    async def broadcast(self, event: str, data: dict):
        """Broadcast event to all connected clients."""
        message = json.dumps({"event": event, "data": data})
        disconnected = []
        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except Exception:
                disconnected.append(connection)

        for conn in disconnected:
            self.disconnect(conn)


manager = ConnectionManager()


# =============================================================================
# FastAPI App
# =============================================================================

@asynccontextmanager
async def lifespan(app: FastAPI):
    print("🚀 Task Server starting...")
    print(f"   Data directory: {DATA_DIR}")
    print(f"   Tasks loaded: {len(store.tasks)}")
    print(f"   Project: {store.project.name if store.project else 'None'}")

    # Load workflows from YAML files
    workflows_dir = Path(__file__).parent / "workflows"
    registry = load_workflows(workflows_dir)
    print(f"   Workflows loaded: {len(registry.list())}")
    for w in registry.list():
        print(f"      - {w.id}: {w.name} ({len(w.phases)} phases)")

    yield
    print("👋 Task Server shutting down...")
    # Clean up agent subprocess
    agent_manager.stop()


app = FastAPI(
    title="Autonomous Coding Task Server",
    description="REST API + WebSocket for managing autonomous coding tasks",
    version="0.1.0",
    lifespan=lifespan,
)

# CORS for local development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =============================================================================
# REST Endpoints
# =============================================================================

@app.get("/api/health")
async def health_check():
    return {"status": "ok", "tasks": len(store.tasks), "agent": store.agent_state.status}


# --- Tasks ---

@app.get("/api/tasks")
async def list_tasks():
    return store.get_tasks()


@app.post("/api/tasks")
async def create_task(task_data: TaskCreate):
    # Extract steps before creating task (steps is now computed, not stored)
    incoming_steps = task_data.steps
    task_dict = task_data.model_dump(exclude={"steps"})
    task = Task(**task_dict)

    # Auto-assign default workflow if none specified
    if not task.workflow_id:
        task.workflow_id = "default"

    # Initialize phase_status for the workflow
    registry = get_registry()
    workflow = registry.get(task.workflow_id)
    if workflow:
        task.phase_status = {phase.id: "pending" for phase in workflow.phases}

    # Convert incoming steps to todos (for backward compatibility)
    if incoming_steps:
        for step_content in incoming_steps:
            todo = Todo(
                content=step_content,
                source_phase="input",  # Created at task input time
                target_phase="execute",  # Default: execute during execute phase
            )
            task.todos.append(todo)

    store.add_task(task)
    await manager.broadcast("task:added", task.model_dump())
    return task


@app.get("/api/tasks/{task_id}")
async def get_task(task_id: str):
    task = store.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


@app.patch("/api/tasks/{task_id}")
async def update_task(task_id: str, update: TaskUpdate):
    task = store.update_task(task_id, update)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    await manager.broadcast("task:updated", task.model_dump())
    return task


@app.delete("/api/tasks/{task_id}")
async def delete_task(task_id: str):
    if not store.delete_task(task_id):
        raise HTTPException(status_code=404, detail="Task not found")
    await manager.broadcast("task:deleted", {"id": task_id})
    return {"deleted": True}


@app.post("/api/tasks/{task_id}/progress")
async def update_task_progress(task_id: str, progress: ExecutionProgressUpdate):
    """Update task execution progress - used by agents to report real-time progress."""
    task = store.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    # Initialize execution_progress if not exists
    if task.execution_progress is None:
        task.execution_progress = ExecutionProgress(
            started_at=datetime.now().isoformat()
        )

    # Update fields from the progress update
    update_data = progress.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(task.execution_progress, key, value)

    # Always update last_activity_at
    task.execution_progress.last_activity_at = datetime.now().isoformat()

    store._save_tasks()

    # Broadcast the progress update
    await manager.broadcast("task:progress", {
        "task_id": task_id,
        "execution_progress": task.execution_progress.model_dump()
    })

    return task.execution_progress


class RecoverRequest(BaseModel):
    """Request to recover a stuck task."""
    auto_restart: bool = False  # Whether to automatically restart the task


@app.post("/api/tasks/{task_id}/recover")
async def recover_stuck_task(task_id: str, request: RecoverRequest):
    """
    Recover a stuck task by resetting its state.

    - Resets execution progress
    - Optionally moves back to 'planned' status for restart
    - Logs the recovery action
    """
    task = store.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    # Reset execution progress
    task.execution_progress = None

    # Move to planned if auto_restart, otherwise back to backlog
    if request.auto_restart:
        task.status = "planned"
        message = f"Task recovered and queued for restart: {task.description[:50]}..."
    else:
        task.status = "backlog"
        message = f"Task recovered and moved to backlog: {task.description[:50]}..."

    store._save_tasks()

    # Broadcast the update
    await manager.broadcast("task:updated", task.model_dump())

    # Log the recovery
    log = LogEntry(message=message, level="info", source="system")
    store.add_log(log)
    await manager.broadcast("log:added", log.model_dump())

    return {"recovered": True, "task": task.model_dump()}


class ReorderRequest(BaseModel):
    task_id: str
    new_order: int
    status: str


@app.post("/api/tasks/reorder")
async def reorder_task(reorder: ReorderRequest):
    """Reorder a task within its column by updating order values."""
    task = store.get_task(reorder.task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    old_status = task.status
    new_order = reorder.new_order
    new_status = reorder.status

    # Track all affected tasks for bulk broadcast
    affected_tasks: list[Task] = [task]

    # Get all tasks in the target column (excluding the dragged task)
    column_tasks = [t for t in store.tasks if t.status == new_status and t.id != task.id]
    column_tasks.sort(key=lambda t: t.order)

    # Update the dragged task
    task.status = new_status
    task.order = new_order

    # Reorder other tasks in the column
    for i, t in enumerate(column_tasks):
        if i < new_order:
            t.order = i
        else:
            t.order = i + 1
        affected_tasks.append(t)

    # If task moved from different status, reorder old column
    if old_status != new_status:
        old_column_tasks = [t for t in store.tasks if t.status == old_status]
        old_column_tasks.sort(key=lambda t: t.order)
        for i, t in enumerate(old_column_tasks):
            t.order = i
            if t not in affected_tasks:
                affected_tasks.append(t)

    store._save_tasks()

    # Broadcast bulk update with all affected tasks
    await manager.broadcast("tasks:reordered", {
        "tasks": [t.model_dump() for t in affected_tasks]
    })

    return task


# --- Workflows ---

@app.get("/api/workflows")
async def list_workflows():
    """List all available workflows with full phase data."""
    registry = get_registry()
    return [w.model_dump() for w in registry.list()]


@app.get("/api/workflows/{workflow_id}")
async def get_workflow(workflow_id: str):
    """Get a workflow by ID with full details."""
    registry = get_registry()
    workflow = registry.get(workflow_id)
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")
    return workflow.model_dump()


@app.post("/api/tasks/{task_id}/workflow/{workflow_id}")
async def assign_workflow_to_task(task_id: str, workflow_id: str):
    """Assign a workflow to a task."""
    task = store.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    registry = get_registry()
    workflow = registry.get(workflow_id)
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")

    # Assign workflow and initialize phase status
    task.workflow_id = workflow_id
    task.current_phase_id = None
    task.phase_status = {phase.id: "pending" for phase in workflow.phases}

    store._save_tasks()
    await manager.broadcast("task:updated", task.model_dump())

    return task


@app.post("/api/tasks/{task_id}/phase/start")
async def start_next_phase(task_id: str):
    """Start the next phase of a task's workflow."""
    task = store.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    if not task.workflow_id:
        raise HTTPException(status_code=400, detail="Task has no workflow assigned")

    registry = get_registry()
    workflow = registry.get(task.workflow_id)
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")

    # Get next phase
    next_phase = workflow.get_next_phase(task.current_phase_id)
    if not next_phase:
        raise HTTPException(status_code=400, detail="No more phases in workflow")

    # Update phase status
    if task.current_phase_id:
        task.phase_status[task.current_phase_id] = "done"
    task.current_phase_id = next_phase.id
    task.phase_status[next_phase.id] = "in_progress"

    store._save_tasks()

    # Broadcast phase start
    await manager.broadcast("task:phase_started", {
        "task_id": task_id,
        "phase_id": next_phase.id,
        "phase": next_phase.model_dump(),
        "task": task.model_dump()
    })
    await manager.broadcast("task:updated", task.model_dump())

    # Log phase start
    log = LogEntry(
        message=f"Phase started: {next_phase.name}",
        level="phase",
        task_id=task_id,
        phase_id=next_phase.id
    )
    store.add_log(log)
    await manager.broadcast("log:added", log.model_dump())

    return {"phase": next_phase.model_dump(), "task": task.model_dump()}


@app.post("/api/tasks/{task_id}/phase/complete")
async def complete_current_phase(task_id: str):
    """Mark the current phase as complete."""
    task = store.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    if not task.current_phase_id:
        raise HTTPException(status_code=400, detail="No phase in progress")

    # Capture phase ID before any modifications
    completed_phase_id = task.current_phase_id

    # Mark current phase as done
    task.phase_status[task.current_phase_id] = "done"

    # Log phase completion
    log = LogEntry(
        message=f"Phase completed: {task.current_phase_id}",
        level="phase",
        task_id=task_id,
        phase_id=task.current_phase_id
    )
    store.add_log(log)
    await manager.broadcast("log:added", log.model_dump())

    # Check if workflow is complete
    registry = get_registry()
    workflow = registry.get(task.workflow_id) if task.workflow_id else None
    if workflow:
        next_phase = workflow.get_next_phase(task.current_phase_id)
        if not next_phase:
            # Workflow complete - transition to ready_for_review (user drags to done)
            task.current_phase_id = None
            task.status = "ready_for_review"
            await manager.broadcast("task:workflow_completed", {"task_id": task_id})

    store._save_tasks()
    await manager.broadcast("task:updated", task.model_dump())
    await manager.broadcast("task:phase_completed", {
        "task_id": task_id,
        "phase_id": completed_phase_id,
        "task": task.model_dump()
    })

    return task


# --- Todos ---

class TodoCreate(BaseModel):
    content: str
    source_phase: str
    target_phase: Optional[str] = None


class TodoUpdate(BaseModel):
    status: Optional[str] = None
    output: Optional[str] = None


@app.post("/api/tasks/{task_id}/todos")
async def add_todo(task_id: str, todo_data: TodoCreate):
    """Add a todo to a task."""
    task = store.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    todo = Todo(
        content=todo_data.content,
        source_phase=todo_data.source_phase,
        target_phase=todo_data.target_phase or todo_data.source_phase
    )
    task.todos.append(todo)
    store._save_tasks()

    await manager.broadcast("task:todo_added", {
        "task_id": task_id,
        "todo": todo.model_dump()
    })

    return todo


@app.patch("/api/tasks/{task_id}/todos/{todo_id}")
async def update_todo(task_id: str, todo_id: str, update: TodoUpdate):
    """Update a todo's status or output."""
    task = store.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    todo = next((t for t in task.todos if t.id == todo_id), None)
    if not todo:
        raise HTTPException(status_code=404, detail="Todo not found")

    # Update status
    if update.status:
        if update.status == "in_progress":
            todo.start()
        elif update.status == "done":
            todo.complete(update.output)
        elif update.status == "skipped":
            todo.skip(update.output)
        else:
            todo.status = update.status

    if update.output and update.status not in ("done", "skipped"):
        todo.output = update.output

    # Update step progress based on completed todos
    # current_step_index = number of completed todos (so steps 0..N-1 are complete, step N is current)
    completed_todos = sum(1 for t in task.todos if t.status in ("done", "skipped"))
    if task.execution_progress is None:
        task.execution_progress = ExecutionProgress()
    task.execution_progress.current_step_index = completed_todos
    task.execution_progress.last_activity_at = datetime.now().isoformat()

    store._save_tasks()

    await manager.broadcast("task:todo_updated", {
        "task_id": task_id,
        "todo_id": todo_id,
        "todo": todo.model_dump()
    })
    # Also broadcast task update so step progress is visible
    await manager.broadcast("task:updated", task.model_dump())

    return todo


@app.get("/api/tasks/{task_id}/todos")
async def list_todos(task_id: str, phase_id: Optional[str] = None):
    """List todos for a task, optionally filtered by phase."""
    task = store.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    todos = task.todos
    if phase_id:
        todos = [t for t in todos if t.target_phase == phase_id]

    return todos


# --- Project ---

@app.get("/api/project")
async def get_project():
    project = store.get_project()
    if not project:
        raise HTTPException(status_code=404, detail="No project configured")
    return project


@app.post("/api/project")
async def create_or_update_project(project_data: ProjectCreate):
    project = Project(**project_data.model_dump())
    store.set_project(project)
    await manager.broadcast("project:updated", project.model_dump())
    return project


# --- Agent Control ---

@app.get("/api/agent/state")
async def get_agent_state():
    return store.agent_state.model_dump()


class AgentConfig(BaseModel):
    project_dir: str
    model: str = "sonnet"


class PlanRequest(BaseModel):
    prompt: str
    category: str = "functional"
    priority: TaskPriority = "normal"

    @field_validator("priority")
    @classmethod
    def validate_priority(cls, v: str) -> str:
        """Validate priority is one of the allowed values."""
        if v not in VALID_PRIORITIES:
            raise ValueError(f"priority must be one of {VALID_PRIORITIES}, got '{v}'")
        return v


@app.post("/api/agent/config")
async def configure_agent(config: AgentConfig):
    """Configure the agent with project directory and model."""
    project_path = Path(config.project_dir).resolve()
    project_path.mkdir(parents=True, exist_ok=True)
    agent_manager.set_project(project_path, config.model)

    log = LogEntry(message=f"Agent configured: {project_path}", level="info")
    store.add_log(log)
    await manager.broadcast("log:added", log.model_dump())

    return {"configured": True, "project_dir": str(project_path), "model": config.model}


@app.post("/api/agent/start")
async def start_agent():
    # Check if project is configured
    if agent_manager.project_dir is None:
        # Try to use a default project directory
        default_dir = Path(__file__).parent.parent / "project"
        default_dir.mkdir(exist_ok=True)
        agent_manager.set_project(default_dir)

    store.agent_state.status = "running"
    store.agent_state.session_id += 1
    if store.project:
        store.project.status = "running"
        store.project.current_session = store.agent_state.session_id
        store._save_project()

    # Start the agent subprocess
    started = agent_manager.start()

    await manager.broadcast("agent:started", {
        "session_id": store.agent_state.session_id,
        "status": "running"
    })

    # Add log entry
    log = LogEntry(
        message=f"Session {store.agent_state.session_id} started" + (" (agent spawned)" if started else " (agent failed to spawn)"),
        level="info" if started else "error"
    )
    store.add_log(log)
    await manager.broadcast("log:added", log.model_dump())

    return store.agent_state


@app.post("/api/agent/pause")
async def pause_agent():
    store.agent_state.status = "paused"
    if store.project:
        store.project.status = "paused"
        store._save_project()

    await manager.broadcast("agent:paused", {"status": "paused"})

    log = LogEntry(message="Agent paused", level="info")
    store.add_log(log)
    await manager.broadcast("log:added", log.model_dump())

    return store.agent_state


@app.post("/api/agent/stop")
async def stop_agent():
    # Stop the agent subprocess
    agent_manager.stop()

    store.agent_state.status = "stopped"
    store.agent_state.current_task_id = None
    if store.project:
        store.project.status = "ready"
        store._save_project()

    await manager.broadcast("agent:stopped", {"status": "stopped"})

    log = LogEntry(message="Agent stopped", level="info")
    store.add_log(log)
    await manager.broadcast("log:added", log.model_dump())

    return store.agent_state


@app.post("/api/agent/plan")
async def plan_tasks(request: PlanRequest):
    """Use a planning agent to generate tasks from a prompt using Claude SDK (subscription-based)."""
    try:
        import re
        import asyncio

        # Import the planning client from our client module
        sys.path.insert(0, str(Path(__file__).parent.parent))
        from client import create_planning_client

        # Add initial log
        log = LogEntry(message=f"Planning: {request.prompt[:50]}...", level="info")
        store.add_log(log)
        await manager.broadcast("log:added", log.model_dump())

        # Create planning client (uses Claude subscription, not API key)
        client = create_planning_client()

        # Collect response text
        response_text = ""

        async with client:
            # Send the planning request
            await client.query(f"Break down this request into atomic development tasks:\n\n{request.prompt}")

            # Collect the full response
            async for msg in client.receive_response():
                msg_type = type(msg).__name__
                if msg_type == "AssistantMessage" and hasattr(msg, "content"):
                    for block in msg.content:
                        block_type = type(block).__name__
                        if block_type == "TextBlock" and hasattr(block, "text"):
                            response_text += block.text

        # Parse JSON from response
        json_match = re.search(r'\[.*\]', response_text, re.DOTALL)
        if json_match:
            response_text = json_match.group(0)

        planned_tasks = json.loads(response_text)

        # Create tasks in the backlog
        created_tasks = []
        for task_data in planned_tasks:
            task = Task(
                description=task_data.get("description", ""),
                category=request.category,
                steps=task_data.get("steps", []),
                priority=request.priority,
                source="planner"
            )
            store.add_task(task)
            await manager.broadcast("task:added", task.model_dump())
            created_tasks.append(task)

        # Add success log entry
        log = LogEntry(
            message=f"Planning agent created {len(created_tasks)} tasks",
            level="success"
        )
        store.add_log(log)
        await manager.broadcast("log:added", log.model_dump())

        return {"tasks": [t.model_dump() for t in created_tasks]}

    except json.JSONDecodeError as e:
        log = LogEntry(
            message=f"Failed to parse planning response: {str(e)}",
            level="error"
        )
        store.add_log(log)
        await manager.broadcast("log:added", log.model_dump())
        raise HTTPException(status_code=500, detail=f"Failed to parse planning response: {str(e)}")
    except Exception as e:
        log = LogEntry(
            message=f"Planning error: {str(e)}",
            level="error"
        )
        store.add_log(log)
        await manager.broadcast("log:added", log.model_dump())
        raise HTTPException(status_code=500, detail=str(e))


# --- Logs ---

@app.get("/api/logs")
async def get_logs(limit: int = 100):
    return store.get_logs(limit)


@app.post("/api/logs")
async def add_log(log_data: LogEntry):
    """Add a log entry - used by agents to report progress."""
    log = store.add_log(log_data)
    await manager.broadcast("log:added", log.model_dump())
    return log


@app.delete("/api/logs")
async def clear_logs():
    store.clear_logs()
    await manager.broadcast("logs:cleared", {})
    return {"cleared": True}


# =============================================================================
# WebSocket
# =============================================================================

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)

    # Send initial state
    registry = get_registry()
    await websocket.send_text(json.dumps({
        "event": "init",
        "data": {
            "tasks": [t.model_dump() for t in store.get_tasks()],
            "project": store.project.model_dump() if store.project else None,
            "agent_state": store.agent_state.model_dump(),
            "logs": [l.model_dump() for l in store.get_logs(100)],
            "workflows": [w.model_dump() for w in registry.list()],  # Full workflow data
        }
    }))

    try:
        while True:
            # Keep connection alive, handle incoming messages if needed
            data = await websocket.receive_text()
            message = json.loads(data)

            # Handle client commands via WebSocket
            if message.get("action") == "ping":
                await websocket.send_text(json.dumps({"event": "pong", "data": {}}))

    except WebSocketDisconnect:
        manager.disconnect(websocket)


# =============================================================================
# Main
# =============================================================================

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8080, log_level="info")
