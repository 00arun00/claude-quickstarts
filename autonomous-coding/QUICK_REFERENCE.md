# Quick Reference Card - Autonomous Coding System

**One-Page Cheat Sheet**

---

## 🚀 Quick Start

```bash
# Backend (Terminal 1)
cd autonomous-coding/server
uv sync
uv run task_server.py

# Frontend (Terminal 2)
cd autonomous-coding/ui
npm install
npm run dev

# Open browser: http://localhost:5173
```

---

## 📋 Core Features

| Feature | What It Does | Where |
|---------|--------------|-------|
| **AI Planning** | Natural language → Tasks | Plan Mode Bar |
| **Real-time Progress** | Live execution updates | Task cards |
| **Stuck Detection** | Auto-detect & recover | Orange bar |
| **Drag & Drop** | Reorder tasks | Kanban board |
| **Task Details** | Full task info | Click any task |
| **Logs** | Agent activity feed | Bottom panel |

---

## 🎯 Main UI Sections

```
┌─────────────────────────────────────────────────┐
│ Header: Project | Status | Progress | Controls  │
├─────────────────────────────────────────────────┤
│ Plan Mode: [Type description...] [Generate]    │
├─────────────────────────────────────────────────┤
│                                                  │
│ Kanban: [Backlog] [Planned] [Progress] [Done]  │
│                                                  │
├─────────────────────────────────────────────────┤
│ Logs: [Terminal output] [timestamps] [tools]   │
└─────────────────────────────────────────────────┘
```

---

## 🔌 API Endpoints

### Tasks
- `GET /api/tasks` - List
- `POST /api/tasks` - Create
- `PATCH /api/tasks/:id` - Update
- `DELETE /api/tasks/:id` - Delete
- `POST /api/tasks/reorder` - Reorder
- `POST /api/tasks/:id/recover` - Recover

### Agent
- `POST /api/agent/start` - Start
- `POST /api/agent/pause` - Pause
- `POST /api/agent/stop` - Stop
- `POST /api/agent/plan` - AI Generate

### WebSocket
- `WS /ws` - Real-time updates

---

## 🎨 Task Statuses

```
backlog → planned → in_progress → done/failed
  ↑          ↓           ↑
  └──────────┴───────────┘ (reorder/recover)
```

---

## 📊 Execution Phases

```
idle → planning → coding → testing → complete
                                  └→ failed
```

---

## 🎯 Common Workflows

### 1. AI-Powered Task Creation
```
1. Type: "Add user authentication"
2. Click "Generate Tasks"
3. Review 3-5 generated tasks
4. Drag to "Planned"
5. Click "Start Agent"
```

### 2. Manual Task Creation
```
1. Click "+" in Backlog
2. Enter description
3. Press Enter
4. Drag to "Planned"
5. Agent picks up automatically
```

### 3. Prioritize Task
```
1. Drag task to top of Planned
2. It becomes order: 0
3. Agent executes next
```

### 4. Recover Stuck Task
```
1. Wait for orange bar (60s)
2. Click "Recover"
3. Task moves to Planned
4. Agent retries
```

---

## 🔧 Agent Controls

| Button | Action | When |
|--------|--------|------|
| **▶ Play** | Start agent | Stopped |
| **⏸ Pause** | Pause execution | Running |
| **⏹ Stop** | Stop agent | Running/Paused |

---

## 📈 Progress Indicators

| Indicator | Meaning |
|-----------|---------|
| **Cyan badge** | Current phase |
| **Progress bar** | 0-100% complete |
| **Timer** | MM:SS elapsed |
| **File name** | Current file |
| **Dots** | Step completion |
| **Orange bar** | Stuck (60+ sec) |

---

## 🎨 Color Coding

| Color | Meaning |
|-------|---------|
| **Cyan** | In progress / Active |
| **Emerald** | Completed / Success |
| **Red** | Failed / Error |
| **Orange** | Stuck / Warning |
| **Violet** | AI-generated |
| **Amber** | Paused |

---

## 📝 Log Levels

| Level | Icon | Color |
|-------|------|-------|
| **info** | ℹ️ | Gray |
| **tool** | 🔧 | Cyan |
| **success** | ✅ | Green |
| **error** | ❌ | Red |

---

## 🎯 Keyboard Shortcuts

| Key | Action | Where |
|-----|--------|-------|
| **Enter** | Submit | Plan Mode / Add Task |
| **Escape** | Close | Task Modal |
| **Drag** | Reorder | Any task |

---

## 📊 WebSocket Events

### Server → Client
- `init` - Initial sync
- `task:added` - New task
- `task:updated` - Task changed
- `task:progress` - Progress update
- `agent:started/paused/stopped` - Agent state
- `log:added` - New log

---

## 🔍 Task Card Info

```
┌────────────────────────────┐
│ [Phase] [Timer]            │ ← Phase & Duration
│ Description text here      │ ← Task description
│ [Progress bar] [File]      │ ← Progress & current file
│ [Activity message]         │ ← What's happening
│ [●●○○○] functional P2      │ ← Steps, category, priority
└────────────────────────────┘
```

---

## 🎯 Task Detail Modal

**Tabs**:
- **Overview**: Progress, metadata, timing
- **Steps**: Step-by-step breakdown
- **Logs**: Task-specific logs

**Actions**:
- **Recover**: Reset stuck task
- **Delete**: Remove task
- **Close**: Exit modal

---

## 📁 File Structure

```
autonomous-coding/
├── server/
│   ├── task_server.py    (API server)
│   ├── task_agent.py     (Executor)
│   └── data/             (JSON storage)
├── ui/
│   └── src/
│       ├── screens/      (UI pages)
│       ├── stores/       (State)
│       └── lib/          (API client)
└── test_*.py             (Tests)
```

---

## 🐛 Troubleshooting

| Issue | Fix |
|-------|-----|
| **Can't connect** | Check server running on :8080 |
| **No tasks** | Use Plan Mode or + button |
| **Agent not starting** | Check project_dir configured |
| **Stuck task** | Click Recover button |
| **AI planning fails** | Check ANTHROPIC_API_KEY set |

---

## 🔧 Configuration

### Backend
```bash
export ANTHROPIC_API_KEY='your-key'
```

### Ports
- Backend: `localhost:8080`
- Frontend: `localhost:5173`
- WebSocket: `ws://localhost:8080/ws`

---

## 📚 Documentation

| Document | Purpose |
|----------|---------|
| **FEATURES_SUMMARY.md** | Quick overview |
| **ARCHITECTURE_DIAGRAM.md** | System design |
| **UNCOMMITTED_FEATURES_CATALOG.md** | Complete reference |
| **INDEX_DOCUMENTATION.md** | Doc navigation |

---

## 💡 Pro Tips

1. **Use AI Planning** for complex features
2. **Drag to reorder** by priority
3. **Click tasks** for detailed progress
4. **Watch logs** for debugging
5. **Recover stuck tasks** immediately
6. **Pause** to review mid-execution

---

## 🎯 Example Prompts

**Good**:
- ✅ "Add user login with email validation"
- ✅ "Create dark mode with theme persistence"
- ✅ "Build dashboard with 3 charts"

**Bad**:
- ❌ "Make it better"
- ❌ "Fix bugs"
- ❌ "Update UI"

---

## 📊 Stats

- **API Endpoints**: 20+
- **WebSocket Events**: 12+
- **Task Statuses**: 5
- **Execution Phases**: 6
- **UI Screens**: 3
- **Code**: ~4,900 lines

---

## 🔗 Quick Links

- **Start Backend**: `cd server && uv run task_server.py`
- **Start Frontend**: `cd ui && npm run dev`
- **Run Tests**: `python test_plan_endpoint.py`
- **View Logs**: Bottom panel in UI
- **API Docs**: `http://localhost:8080/docs`

---

**Version**: 1.0.0 (uncommitted)
**Last Updated**: 2025-01-02

---

*For detailed information, see UNCOMMITTED_FEATURES_CATALOG.md*
