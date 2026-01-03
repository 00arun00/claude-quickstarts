# Autonomous Coding Agent - Vision Document

> This document captures the aligned design vision for the autonomous coding agent system.

---

## Core Concept

An autonomous coding agent that executes tasks by following structured workflows. Each workflow is a sequence of prompts that guide the agent through a defined process.

```
workflow = [phase1, phase2, phase3, ...]
         = [prompt1, prompt2, prompt3, ...]
```

The agent doesn't just receive a task and freestyle—it follows a workflow that forces a specific process. Each phase's `agent_prompt` is actually executed, not just labeled cosmetically.

---

## Architecture Decisions

### Client/Session Model

| Decision | Choice |
|----------|--------|
| Client per phase | **Single client, multiple queries** |
| Future extension | Multi-agent: spawn sub-tasks, wait for completion |

Context accumulates and flows between phases within the same client session.

### Phase Transitions

| Decision | Choice |
|----------|--------|
| Transition style | **Bracketed instructions**: `[PHASE: name]` |
| Context handling | Prepended at start of each phase prompt |

Phases flow as a natural conversation with tagged boundaries.

### Context Shape

| Decision | Choice |
|----------|--------|
| Structure | **Namespaced by phase** |
| Access pattern | `context.planning.todos`, `context.execute.files` |

Benefits:
- Clear ownership of data
- No key collisions between phases
- Scales to multi-agent (nested namespaces)

### Output Capture

| Decision | Choice |
|----------|--------|
| Mechanism | **Schema-validated responses** |
| Schema style | Base + extensions (no generic "artifacts" bag) |

Core fields (all phases):
- `summary`: What was accomplished
- `files_touched`: Files read/modified

Optional fields:
- `todos`: List of work items (planning phase)
- `issues`: Problems encountered (verify phase)
- `next_steps`: Suggestions for follow-up

### Error Handling

| Decision | Choice |
|----------|--------|
| On phase failure | **Pause for user decision** |
| Options | Retry / Skip / Abort |

---

## MVP Decisions (Extensible Later)

These decisions prioritize simplicity for MVP. All are designed to be tightened/extended without architectural changes.

### Phase Completion (MVP)

| Aspect | MVP Choice | Future Enhancement |
|--------|------------|-------------------|
| Completion signal | **Implicit** - Claude's response stream ends | Schema-validated output block |
| Success criteria | **Not validated** - phases complete regardless | Validate against `success_criteria` in YAML |
| Input validation | **Best-effort** - pass whatever context exists | Fail if required inputs missing |
| Output validation | **None** - no enforcement | Require outputs before phase complete |

**Rationale**: Completion detection is local to the phase executor. Adding validation later is purely additive—check criteria, fail if not met. No architectural change needed.

### Task Status State Machine

```
                    ┌─────────────────────────────────────────────────────────┐
                    │                                                         │
┌─────────┐    ┌────▼────┐    ┌─────────────┐    ┌──────────────────┐    ┌────▼───┐
│ backlog │ →  │ planned │ →  │ in_progress │ →  │ ready_for_review │ →  │  done  │
└─────────┘    └─────────┘    └──────┬──────┘    └──────────────────┘    └────────┘
                                     │
                                     │ (on failure)
                                     ▼
                              ┌────────────┐
                              │  (paused)  │ → User decides: retry/skip/abort
                              └────────────┘
```

| Transition | Trigger | Notes |
|------------|---------|-------|
| backlog → planned | Manual (user) | User queues task for execution |
| planned → in_progress | Automatic | Agent picks up task, starts first phase |
| in_progress → in_progress | Phase completes | Next phase starts (same task status) |
| in_progress → ready_for_review | All phases done | Auto-transition on last phase complete |
| in_progress → (paused) | Phase failure | SDK exception triggers pause |
| ready_for_review → done | Manual (user) | Human approves completed work |
| (paused) → in_progress | User: retry | Retry failed phase |
| (paused) → in_progress | User: skip | Skip to next phase |
| (paused) → failed | User: abort | Mark task as failed |

### Phase Failure Definition (MVP)

| Failure Type | MVP Behavior | Future Enhancement |
|--------------|--------------|-------------------|
| SDK exception | ✓ **Triggers pause** | - |
| Success criteria not met | ✗ Ignored | Validate and fail |
| Timeout exceeded | ✗ No timeout | Add configurable timeout |
| Output missing | ✗ Ignored | Require outputs |

**Rationale**: Start with hard failures only (exceptions). Softer failure modes (criteria, timeout) can be added as additional triggers without changing the pause/retry/skip/abort flow.

---

## Todo Tracking System

### Format

Each todo includes ID + text + phase:

```
[T1] Create LoginForm.tsx          (phase: execute)
[T2] Add form validation           (phase: execute)
[T3] Write unit tests              (phase: verify)
```

### Injection

Static `AGENT_INSTRUCTIONS` defined once, included in every prompt:

```python
AGENT_INSTRUCTIONS = """
## Todo Tracking Protocol
When working with todos, preserve the [T#] prefix format.
- Input: "[T1] Create component"
- Output: "[T1] Create component" (keep prefix when updating)
"""
```

### Matching Logic

Two-tier matching for reliability:

```python
def match_todo(claude_text: str, our_todos: list) -> Todo | None:
    # 1. ID prefix match: "[T1] ..." → find T1
    if match := re.match(r'\[(T\d+)\]', claude_text):
        if found := find_by_id(match.group(1)):
            return found

    # 2. Full text match (with or without prefix)
    for todo in our_todos:
        if claude_text in [todo.text, f"[{todo.id}] {todo.text}"]:
            return todo

    return None  # Unmatched = "discovered" todo
```

### Phase Transition Cleanup

When a phase completes:
1. Check all todos assigned to that phase
2. Mark any still-pending as `status: "unknown"`
3. Surface in UI as warning (incomplete work)

---

## Prompt Structure

Every phase prompt follows this structure:

```
┌─────────────────────────────────────────────────────────────┐
│ AGENT_INSTRUCTIONS (static, defined once)                   │
│ - Todo tracking protocol                                    │
│ - Output format requirements                                │
├─────────────────────────────────────────────────────────────┤
│ CURRENT TODOS                                               │
│ - [T1] First task item                                      │
│ - [T2] Second task item                                     │
├─────────────────────────────────────────────────────────────┤
│ [PHASE: {phase_name}]                                       │
│ {phase.agent_prompt from workflow YAML}                     │
├─────────────────────────────────────────────────────────────┤
│ CONTEXT FROM PREVIOUS PHASES                                │
│ - context.planning: {...}                                   │
│ - context.execute: {...}                                    │
└─────────────────────────────────────────────────────────────┘
```

---

## Task Flow & Columns

### Kanban Columns

```
┌──────────┐    ┌──────────┐    ┌─────────────┐    ┌─────────────────────┐    ┌──────────┐
│ Backlog  │ →  │ Planned  │ →  │ In Progress │ →  │ Ready for Review    │ →  │   Done   │
└──────────┘    └──────────┘    └─────────────┘    └─────────────────────┘    └──────────┘
     │               │                │                      │                     │
   Manual        Agent picks      Workflow            Workflow complete      Human approves
   queue         up task          executing           (auto-transition)      (manual)
```

### Key Behaviors

- **Backlog → Planned**: Manual (user queues task)
- **Planned → In Progress**: Automatic (agent picks up)
- **In Progress → Ready for Review**: Automatic (workflow completes)
- **Ready for Review → Done**: Manual (human approves)

Future: Add review and commit flows before Done.

---

## Observability

### Required Signals

| Signal | Source | Real-time? |
|--------|--------|------------|
| Todo updates | Observe TodoWrite tool calls | Yes |
| Phase transitions | Workflow executor events | Yes |
| Current activity | Tool usage observation | Yes |

### Nice-to-Have Signals

| Signal | Source | Notes |
|--------|--------|-------|
| Files touched | Model-provided for now | Future: detect from git |
| Issues | Phase output schema | UI: color change on card |

### UI Treatment

- **Issues detected**: Card color change (e.g., amber for "stuck")
- **Unknown todos**: Warning indicator
- **Phase progress**: Show current phase, completed phases

---

## System Components

### Workflow Definition (YAML)

```yaml
name: default
phases:
  - name: planning
    agent_prompt: |
      Analyze the task and create an execution plan.
      Break down into concrete todos.
    inputs: [task]
    outputs: [plan, todos]

  - name: execute
    agent_prompt: |
      Execute the plan. Implement the required changes.
      Mark todos complete as you finish them.
    inputs: [task, planning]
    outputs: [summary, files_touched]

  - name: verify
    agent_prompt: |
      Verify the implementation works correctly.
      Run tests if applicable. Report any issues.
    inputs: [task, execute]
    outputs: [result, issues]
```

### Workflow Executor (Python)

```python
class WorkflowExecutor:
    def __init__(self, workflow: Workflow, task: Task):
        self.workflow = workflow
        self.task = task
        self.context = {"task": task.to_dict()}
        self.todos = []

    async def execute(self):
        async with create_client() as client:
            for phase in self.workflow.phases:
                # Build prompt with context
                prompt = self.build_prompt(phase)

                # Execute phase
                await client.query(prompt)
                phase_output = await self.process_response(client, phase)

                # Update context
                self.context[phase.name] = phase_output

                # Cleanup todos for this phase
                self.cleanup_phase_todos(phase.name)

                # Emit completion event
                await self.emit_phase_complete(phase)

    def build_prompt(self, phase: Phase) -> str:
        return f"""
{AGENT_INSTRUCTIONS}

## Current Todos
{self.format_todos()}

[PHASE: {phase.name}]
{phase.agent_prompt}

## Context
{self.format_context(phase.inputs)}
"""
```

### Task Agent

The orchestrator that:
1. Polls for planned tasks
2. Loads workflow for task
3. Creates WorkflowExecutor
4. Handles pause/stop signals
5. Reports progress via API
6. Transitions task to "Ready for Review" on completion

### Server

- Manages task state and transitions
- Provides REST API for task/todo management
- Broadcasts events via SSE
- Stores task history and logs

### UI

- Kanban board with columns
- Task cards showing phase progress
- Todo list with status indicators
- Execution logs panel
- Issue/warning highlighting

---

## Current System Problems (To Fix)

These are the issues in the existing implementation:

1. **Phases are cosmetic**: `agent_prompt` fields exist in YAML but are never sent to Claude
2. **Single prompt**: Task agent builds one prompt from task description, ignores workflow phases
3. **Fake transitions**: Phase updates are API calls without actual execution boundaries
4. **Arbitrary progress**: Todo completion based on tool count heuristics
5. **No context flow**: No mechanism for passing phase outputs to subsequent phases

---

## Implementation Plan

### Phase 1: Core Refactor
- [ ] Refactor `task_agent.py` into `WorkflowExecutor`
- [ ] Implement real phase-by-phase execution
- [ ] Add prompt building with AGENT_INSTRUCTIONS
- [ ] Implement context accumulation

### Phase 2: Todo Tracking
- [ ] Add `[T#]` format to todo injection
- [ ] Implement TodoWrite observation and matching
- [ ] Add phase transition cleanup logic

### Phase 3: UI Updates
- [ ] Add "Ready for Review" column
- [ ] Implement issue/warning indicators
- [ ] Update phase progress display

### Phase 4: Error Handling
- [ ] Implement pause-on-failure
- [ ] Add retry/skip/abort UI controls

---

*Last updated: Alignment session complete*
