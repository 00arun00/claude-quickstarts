# Architecture Diagram - Autonomous Coding System

## System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                          USER BROWSER                                │
│                                                                       │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │                     React Frontend (UI)                       │  │
│  │                                                                │  │
│  │  ┌────────────┐  ┌────────────┐  ┌────────────────────────┐ │  │
│  │  │  Describe  │→ │   Plan     │→ │      Execute Screen     │ │  │
│  │  │  Screen    │  │  Review    │  │                         │ │  │
│  │  └────────────┘  └────────────┘  │  ┌──────────────────┐  │ │  │
│  │                                   │  │  Plan Mode Bar   │  │ │  │
│  │  ┌──────────────────────────┐   │  │  (AI Task Gen)   │  │ │  │
│  │  │   Zustand Store          │   │  └──────────────────┘  │ │  │
│  │  │  - Tasks                 │   │  ┌──────────────────┐  │ │  │
│  │  │  - Project               │   │  │  Kanban Board    │  │ │  │
│  │  │  - Logs                  │   │  │  (Drag & Drop)   │  │ │  │
│  │  │  - Agent State           │   │  └──────────────────┘  │ │  │
│  │  └──────────────────────────┘   │  ┌──────────────────┐  │ │  │
│  │                                   │  │   Logs Panel     │  │ │  │
│  │  ┌──────────────────────────┐   │  └──────────────────┘  │ │  │
│  │  │   WebSocket Hook         │   │  ┌──────────────────┐  │ │  │
│  │  │  - Auto-connect          │   │  │  Detail Modal    │  │ │  │
│  │  │  - Event routing         │   │  └──────────────────┘  │ │  │
│  │  │  - Reconnection          │   └────────────────────────┘ │  │
│  │  └──────────────────────────┘                              │  │
│  └──────────────────────────────────────────────────────────────┘  │
│                                                                       │
│                    ↕ HTTP/REST + WebSocket                          │
└───────────────────────────────────────────────────────────────────────┘
                                 ↕
┌─────────────────────────────────────────────────────────────────────┐
│                      BACKEND SERVER (Python)                         │
│                                                                       │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │               FastAPI Application (task_server.py)            │  │
│  │                                                                │  │
│  │  REST Endpoints:                                              │  │
│  │  ┌────────────────────────────────────────────────────────┐  │  │
│  │  │  Tasks API      Project API    Agent API    Logs API   │  │  │
│  │  │  - GET /tasks   - GET /project - /start     - /logs    │  │  │
│  │  │  - POST /tasks  - POST /project- /pause     - /clear   │  │  │
│  │  │  - PATCH /:id   - /config      - /stop                 │  │  │
│  │  │  - DELETE /:id                 - /plan (AI) ← Claude   │  │  │
│  │  │  - /reorder                    - /state                │  │  │
│  │  │  - /progress                                            │  │  │
│  │  │  - /recover                                             │  │  │
│  │  └────────────────────────────────────────────────────────┘  │  │
│  │                                                                │  │
│  │  ┌────────────────────────────────────────────────────────┐  │  │
│  │  │          WebSocket Handler (/ws)                       │  │  │
│  │  │  - Broadcasts: task:*, agent:*, log:*, project:*      │  │  │
│  │  │  - Initial state sync on connect                       │  │  │
│  │  │  - Heartbeat (ping/pong)                               │  │  │
│  │  └────────────────────────────────────────────────────────┘  │  │
│  │                                                                │  │
│  │  ┌────────────────────────────────────────────────────────┐  │  │
│  │  │              Data Store (DataStore)                    │  │  │
│  │  │  - tasks.json (persistent)                             │  │  │
│  │  │  - project.json (persistent)                           │  │  │
│  │  │  - logs.json (circular buffer)                         │  │  │
│  │  │  - agent_state (in-memory)                             │  │  │
│  │  └────────────────────────────────────────────────────────┘  │  │
│  │                                                                │  │
│  │  ┌────────────────────────────────────────────────────────┐  │  │
│  │  │      Agent Process Manager (subprocess control)        │  │  │
│  │  │  - Start/stop task_agent.py subprocess                 │  │  │
│  │  │  - Monitor process health                              │  │  │
│  │  │  - Graceful shutdown                                   │  │  │
│  │  └────────────────────────────────────────────────────────┘  │  │
│  └──────────────────────────────────────────────────────────────┘  │
│                                                                       │
│                              ↕ Subprocess                            │
│                                                                       │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │             Task Agent (task_agent.py)                        │  │
│  │                                                                │  │
│  │  ┌──────────────┐                                             │  │
│  │  │  Main Loop   │                                             │  │
│  │  │  - Poll for  │                                             │  │
│  │  │    tasks     │                                             │  │
│  │  │  - Execute   │                                             │  │
│  │  │  - Report    │                                             │  │
│  │  └──────────────┘                                             │  │
│  │         ↕                                                      │  │
│  │  ┌──────────────────────────────────────────────────────┐    │  │
│  │  │        Claude Agent SDK Integration                  │    │  │
│  │  │  - Create client for task execution                  │    │  │
│  │  │  - Send task prompt                                  │    │  │
│  │  │  - Process tool use blocks                           │    │  │
│  │  │  - Track progress (planning→coding→testing→done)     │    │  │
│  │  └──────────────────────────────────────────────────────┘    │  │
│  │         ↕                                                      │  │
│  │  ┌──────────────────────────────────────────────────────┐    │  │
│  │  │       Progress Reporting (via HTTP to server)        │    │  │
│  │  │  - POST /api/tasks/:id/progress                      │    │  │
│  │  │  - POST /api/logs (tool usage, errors, etc.)         │    │  │
│  │  │  - PATCH /api/tasks/:id (status updates)             │    │  │
│  │  └──────────────────────────────────────────────────────┘    │  │
│  └──────────────────────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────────────────────────┘
                                 ↕
┌─────────────────────────────────────────────────────────────────────┐
│                      EXTERNAL SERVICES                               │
│                                                                       │
│  ┌────────────────────────────────┐                                 │
│  │      Claude API (Anthropic)    │                                 │
│  │  - Task planning (Sonnet 4)    │                                 │
│  │  - Task execution (SDK)        │                                 │
│  └────────────────────────────────┘                                 │
└───────────────────────────────────────────────────────────────────────┘
```

---

## Data Flow Diagrams

### 1. Task Creation Flow (AI-Powered)

```
User enters prompt
       ↓
┌──────────────────┐
│  Frontend        │
│  Plan Mode Bar   │
└──────────────────┘
       ↓ POST /api/agent/plan
┌──────────────────────────────────┐
│  Backend                         │
│  task_server.py                  │
│  - Receive prompt                │
│  - Call Claude API               │
│  - Parse JSON response           │
│  - Create 2-5 tasks              │
└──────────────────────────────────┘
       ↓ WebSocket: task:added (x5)
┌──────────────────────────────────┐
│  Frontend                         │
│  - Receive tasks                 │
│  - Add to Zustand store          │
│  - Render in Backlog column      │
└──────────────────────────────────┘
       ↓
Tasks appear in UI
```

### 2. Task Execution Flow

```
User clicks "Start Agent"
       ↓
┌──────────────────┐
│  Frontend        │
│  Execute Screen  │
└──────────────────┘
       ↓ POST /api/agent/start
┌──────────────────────────────────┐
│  Backend                         │
│  task_server.py                  │
│  - Update agent state: running   │
│  - Spawn task_agent subprocess   │
└──────────────────────────────────┘
       ↓ WebSocket: agent:started
┌──────────────────────────────────┐
│  Task Agent (subprocess)          │
│  - Poll GET /api/tasks           │
│  - Find next planned task        │
│  - PATCH status: in_progress     │
└──────────────────────────────────┘
       ↓
┌──────────────────────────────────┐
│  Claude Agent SDK                 │
│  - Send task prompt              │
│  - Receive tool use blocks       │
│  - Execute Read/Write/Edit/Bash  │
└──────────────────────────────────┘
       ↓ (every tool use)
┌──────────────────────────────────┐
│  Task Agent                       │
│  - POST /api/tasks/:id/progress  │
│  - POST /api/logs                │
└──────────────────────────────────┘
       ↓ WebSocket: task:progress, log:added
┌──────────────────────────────────┐
│  Frontend                         │
│  - Update progress bar           │
│  - Update phase badge            │
│  - Show current file             │
│  - Add log entry                 │
└──────────────────────────────────┘
       ↓ (on completion)
┌──────────────────────────────────┐
│  Task Agent                       │
│  - PATCH status: done            │
│  - Move to next task             │
└──────────────────────────────────┘
       ↓ WebSocket: task:updated
Frontend shows task in Done column
```

### 3. Stuck Task Detection & Recovery Flow

```
Task in progress for 60+ seconds
       ↓
┌──────────────────────────────────┐
│  Frontend                         │
│  - useStuckDetection hook        │
│  - Check last_activity_at        │
│  - Calculate duration            │
│  - Set isStuck = true            │
└──────────────────────────────────┘
       ↓
UI shows orange pulsing bar
       ↓
User clicks "Recover"
       ↓
┌──────────────────┐
│  Frontend        │
└──────────────────┘
       ↓ POST /api/tasks/:id/recover
┌──────────────────────────────────┐
│  Backend                         │
│  - Reset execution_progress      │
│  - Set status: planned           │
│  - Log recovery action           │
└──────────────────────────────────┘
       ↓ WebSocket: task:updated, log:added
┌──────────────────────────────────┐
│  Frontend                         │
│  - Move task back to Planned     │
│  - Clear stuck indicators        │
│  - Show success message          │
└──────────────────────────────────┘
       ↓
Task queued for retry
```

### 4. Drag-and-Drop Reorder Flow

```
User drags task from position 2 to position 0
       ↓
┌──────────────────────────────────┐
│  Frontend                         │
│  - onDragStart (set draggedTask) │
│  - onDragOver (show indicators)  │
│  - onDrop (call API)             │
└──────────────────────────────────┘
       ↓ POST /api/tasks/reorder
       {task_id, new_order: 0, status}
┌──────────────────────────────────┐
│  Backend                         │
│  - Find task by ID               │
│  - Update task.order = 0         │
│  - Reindex other tasks:          │
│    * Old position 0 → 1          │
│    * Old position 1 → 2          │
│    * Old position 2 → (deleted)  │
│  - Save to tasks.json            │
└──────────────────────────────────┘
       ↓ WebSocket: tasks:reordered
       [all affected tasks]
┌──────────────────────────────────┐
│  Frontend                         │
│  - Bulk update store.tasks       │
│  - Re-sort by order field        │
│  - Re-render columns             │
└──────────────────────────────────┘
       ↓
UI shows updated order
```

### 5. WebSocket Event Flow

```
Server Event Occurs
(task created, agent started, log added, etc.)
       ↓
┌──────────────────────────────────┐
│  Backend                         │
│  ConnectionManager.broadcast()   │
│  - Serialize event + data        │
│  - Send to all connected clients │
└──────────────────────────────────┘
       ↓ JSON over WebSocket
┌──────────────────────────────────┐
│  Frontend (each client)           │
│  useWebSocket hook               │
│  - ws.onmessage                  │
│  - JSON.parse(event.data)        │
│  - Switch on event type          │
└──────────────────────────────────┘
       ↓ (based on event type)
┌──────────────────────────────────┐
│  Zustand Store                    │
│  - addTask()                     │
│  - updateTask()                  │
│  - addLog()                      │
│  - setAgentState()               │
│  etc.                            │
└──────────────────────────────────┘
       ↓
React re-renders with new data
```

---

## Component Hierarchy

### Frontend Component Tree

```
App
├── Routes
│   ├── DescribeScreen
│   │   ├── ProjectForm
│   │   └── TechStackSelector
│   │
│   ├── PlanReviewScreen
│   │   ├── SpecPanel
│   │   │   └── MarkdownViewer
│   │   └── TasksPanel
│   │       └── TaskList
│   │           └── TaskItem (expandable)
│   │
│   └── ExecuteScreen
│       ├── Header
│       │   ├── Navigation
│       │   ├── ProjectInfo
│       │   ├── ConnectionStatus
│       │   ├── ProgressBar
│       │   └── AgentControls
│       │
│       ├── PlanModeBar
│       │   ├── Input
│       │   └── GenerateButton
│       │
│       ├── KanbanBoard
│       │   └── Column (x5)
│       │       ├── ColumnHeader
│       │       │   ├── StatusIndicator
│       │       │   ├── TaskCount
│       │       │   └── AddButton (backlog only)
│       │       │
│       │       └── TaskCard (multiple)
│       │           ├── GripHandle
│       │           ├── PhaseBadge
│       │           ├── Timer
│       │           ├── Description
│       │           ├── ProgressIndicator
│       │           │   ├── ProgressBar
│       │           │   ├── ActivityMessage
│       │           │   └── CurrentFile
│       │           ├── StuckIndicator (conditional)
│       │           │   ├── OrangePulsingBar
│       │           │   ├── Duration
│       │           │   └── RecoverButton
│       │           ├── ErrorSummary (conditional)
│       │           ├── MetadataRow
│       │           │   ├── CategoryBadge
│       │           │   ├── PriorityBadge
│       │           │   ├── SourceTag
│       │           │   └── SubtaskDots
│       │           └── DeleteButton
│       │
│       ├── ResizeHandle
│       │
│       ├── LogsPanel
│       │   ├── Header
│       │   │   ├── Title
│       │   │   ├── Count
│       │   │   └── ClearButton
│       │   └── LogList
│       │       └── LogEntry (multiple)
│       │           ├── Timestamp
│       │           ├── ToolName (conditional)
│       │           └── Message
│       │
│       └── TaskDetailModal (conditional)
│           ├── Header
│           │   ├── PhaseBadge
│           │   ├── StuckBadge (conditional)
│           │   ├── Title
│           │   ├── Metadata
│           │   └── CloseButton
│           │
│           ├── TabNav
│           │   ├── OverviewTab
│           │   ├── StepsTab
│           │   └── LogsTab
│           │
│           ├── TabContent
│           │   ├── OverviewTab
│           │   │   ├── ProgressSection
│           │   │   ├── ErrorSection (conditional)
│           │   │   ├── MetadataGrid
│           │   │   └── TimingInfo
│           │   │
│           │   ├── StepsTab
│           │   │   └── StepList
│           │   │       └── StepItem (multiple)
│           │   │           ├── StatusIcon
│           │   │           ├── Description
│           │   │           └── StepNumber
│           │   │
│           │   └── LogsTab
│           │       └── FilteredLogList
│           │
│           └── Footer
│               ├── RecoverButton (conditional)
│               ├── DeleteButton
│               └── CloseButton
│
└── Providers
    ├── Zustand Store (global state)
    └── WebSocket Connection (global)
```

---

## State Management Flow

```
┌───────────────────────────────────────────────────────────┐
│                    Zustand Store                           │
│                                                             │
│  State:                                                    │
│  ┌─────────────────────────────────────────────────────┐  │
│  │  project: Project | null                            │  │
│  │  tasks: Task[]                                      │  │
│  │  logs: LogEntry[]                                   │  │
│  │  agentState: AgentState                             │  │
│  │  isConnected: boolean                               │  │
│  │  connectionError: string | null                     │  │
│  └─────────────────────────────────────────────────────┘  │
│                                                             │
│  Actions:                                                  │
│  ┌─────────────────────────────────────────────────────┐  │
│  │  setProject()         - Update project              │  │
│  │  addTask()            - Add new task (no dups)      │  │
│  │  updateTask()         - Update single task          │  │
│  │  updateTasks()        - Bulk update                 │  │
│  │  updateTaskProgress() - Real-time progress          │  │
│  │  removeTask()         - Delete task                 │  │
│  │  addLog()             - Append log (circular)       │  │
│  │  clearLogs()          - Clear all logs              │  │
│  │  setAgentState()      - Update agent status         │  │
│  │  setConnected()       - Connection status           │  │
│  │  initFromServer()     - Bulk init from WS           │  │
│  └─────────────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────────────┘
                           ↑
                           │ Updates from
                           │
    ┌──────────────────────┴────────────────────────┐
    │                                                │
┌───┴────────┐                              ┌──────┴─────┐
│  REST API  │                              │  WebSocket │
│  Responses │                              │   Events   │
└────────────┘                              └────────────┘
    │                                                │
    │ Optimistic updates                            │ Real-time sync
    │                                                │
    ↓                                                ↓
User actions                                  Server broadcasts
(create task, reorder, etc.)                  (task:*, agent:*, log:*)
```

---

## File Structure

```
autonomous-coding/
├── server/
│   ├── task_server.py         (840 lines) - Main FastAPI server
│   ├── task_agent.py          (457 lines) - Autonomous executor
│   ├── pyproject.toml         - Python dependencies
│   ├── uv.lock                - Lock file
│   └── data/                  - Persistent storage
│       ├── tasks.json         - Tasks database
│       ├── project.json       - Project config
│       └── logs.json          - Log history
│
├── ui/
│   ├── src/
│   │   ├── App.tsx            (19 lines)   - Root component
│   │   ├── main.tsx           - React entry
│   │   ├── index.css          - Global styles + animations
│   │   │
│   │   ├── screens/
│   │   │   ├── DescribeScreen.tsx       - Project setup
│   │   │   ├── PlanReviewScreen.tsx     - Review AI plan
│   │   │   └── ExecuteScreen.tsx        (1,356 lines) - Main UI
│   │   │
│   │   ├── stores/
│   │   │   └── projectStore.ts          (129 lines) - Zustand store
│   │   │
│   │   ├── hooks/
│   │   │   └── useWebSocket.ts          (169 lines) - WS connection
│   │   │
│   │   └── lib/
│   │       ├── api.ts                   (208 lines) - API client
│   │       └── utils.ts                 - Helper functions
│   │
│   ├── package.json           - Frontend dependencies
│   ├── vite.config.ts         - Build config
│   └── tsconfig.json          - TypeScript config
│
├── client.py                  - Claude SDK client helpers
├── pyproject.toml             - Root Python config
├── uv.lock                    - Root lock file
│
├── test_plan_endpoint.py      - API testing
├── test_reorder.py            - Reorder testing
└── test_task_agent_workflow.py - Agent testing
```

---

## Technology Stack Summary

### Backend Stack
```
┌────────────────────┐
│   FastAPI          │  Web framework (async Python)
├────────────────────┤
│   Pydantic         │  Data validation & serialization
├────────────────────┤
│   WebSocket        │  Real-time bidirectional comms
├────────────────────┤
│   Claude SDK       │  AI agent execution
├────────────────────┤
│   HTTPx            │  Async HTTP client
├────────────────────┤
│   Uvicorn          │  ASGI server
└────────────────────┘
```

### Frontend Stack
```
┌────────────────────┐
│   React 18         │  UI library
├────────────────────┤
│   TypeScript       │  Type safety
├────────────────────┤
│   Vite             │  Build tool & dev server
├────────────────────┤
│   Zustand          │  State management
├────────────────────┤
│   React Router     │  Client-side routing
├────────────────────┤
│   Tailwind CSS     │  Utility-first styling
├────────────────────┤
│   Lucide React     │  Icon library
├────────────────────┤
│   WebSocket API    │  Real-time connection
└────────────────────┘
```

---

*This diagram represents the complete architecture of the uncommitted autonomous coding system.*
