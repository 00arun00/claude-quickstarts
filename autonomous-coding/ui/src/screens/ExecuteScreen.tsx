import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Play, Pause, Square, ArrowLeft, Plus, Wifi, WifiOff, Trash2, GripVertical, Terminal, Activity, Cpu, Sparkles, Code2, FlaskConical, CheckCircle2, XCircle, Clock, AlertTriangle, FileCode, X, Info, ScrollText, RotateCcw, Calendar, Tag, Zap, Check, Loader2, GitBranch, ChevronDown, ListChecks } from 'lucide-react'
import { useAppStore } from '../stores/projectStore'
import { useWebSocket } from '../hooks/useWebSocket'
import { startAgent, pauseAgent, stopAgent, createTask, clearLogs as apiClearLogs, deleteTask, reorderTask, planTasks, recoverTask, assignWorkflow } from '../lib/api'
import { cn } from '../lib/utils'
import type { Task, LogEntry, Workflow } from '../lib/api'

type TaskStatus = 'backlog' | 'planned' | 'in_progress' | 'ready_for_review' | 'done' | 'failed'

const COLUMNS: { status: TaskStatus; label: string; dotColor: string }[] = [
  { status: 'backlog', label: 'Backlog', dotColor: 'bg-slate-400' },
  { status: 'planned', label: 'Planned', dotColor: 'bg-violet-500' },
  { status: 'in_progress', label: 'In Progress', dotColor: 'bg-[hsl(var(--primary))]' },
  { status: 'ready_for_review', label: 'Ready for Review', dotColor: 'bg-amber-500' },
  { status: 'done', label: 'Done', dotColor: 'bg-[hsl(var(--success))]' },
  { status: 'failed', label: 'Failed', dotColor: 'bg-[hsl(var(--destructive))]' },
]

export function ExecuteScreen() {
  const navigate = useNavigate()
  const [logsHeight, setLogsHeight] = useState(200)
  const [isAddingTask, setIsAddingTask] = useState(false)
  const [newTaskDesc, setNewTaskDesc] = useState('')
  const [draggedTask, setDraggedTask] = useState<Task | null>(null)
  const [draggedOverColumn, setDraggedOverColumn] = useState<TaskStatus | null>(null)
  const [draggedOverIndex, setDraggedOverIndex] = useState<number | null>(null)
  const [planPrompt, setPlanPrompt] = useState('')
  const [isPlanning, setIsPlanning] = useState(false)
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)

  const {
    project,
    tasks,
    logs,
    agentState,
    isConnected,
    workflows,
    initFromServer,
    addTask,
    updateTask,
    updateTasks,
    updateTaskProgress,
    removeTask,
    addLog,
    clearLogs,
    setAgentState,
    setConnected,
    addTaskTodo,
    updateTaskTodo,
  } = useAppStore()

  const selectedTask = selectedTaskId ? tasks.find(t => t.id === selectedTaskId) : null

  const { isConnected: wsConnected } = useWebSocket({
    onInit: (data) => {
      console.log('[Execute] Received init data:', data)
      initFromServer(data)
      setConnected(true)
    },
    onTaskAdded: (task) => {
      console.log('[Execute] Task added:', task)
      addTask(task)
    },
    onTaskUpdated: (task) => {
      console.log('[Execute] Task updated:', task)
      updateTask(task)
    },
    onTasksReordered: ({ tasks }) => {
      console.log('[Execute] Tasks reordered:', tasks.length, 'tasks')
      updateTasks(tasks)
    },
    onTaskDeleted: ({ id }) => {
      console.log('[Execute] Task deleted:', id)
      removeTask(id)
    },
    onTaskProgress: ({ task_id, execution_progress }) => {
      console.log('[Execute] Task progress:', task_id, execution_progress)
      updateTaskProgress(task_id, execution_progress)
    },
    onAgentStarted: (data) => {
      console.log('[Execute] Agent started:', data)
      setAgentState({ ...agentState, status: 'running', session_id: data.session_id })
    },
    onAgentPaused: () => {
      console.log('[Execute] Agent paused')
      setAgentState({ ...agentState, status: 'paused' })
    },
    onAgentStopped: () => {
      console.log('[Execute] Agent stopped')
      setAgentState({ ...agentState, status: 'stopped', current_task_id: undefined })
    },
    onLogAdded: (log) => {
      addLog(log)
    },
    onLogsCleared: () => {
      clearLogs()
    },
    onTaskWorkflowAssigned: (task) => {
      console.log('[Execute] Task workflow assigned:', task.id, task.workflow_id)
      updateTask(task)
    },
    onTaskPhaseStarted: ({ task }) => {
      console.log('[Execute] Task phase started:', task.id, task.current_phase_id)
      updateTask(task)
    },
    onTaskPhaseCompleted: ({ task }) => {
      console.log('[Execute] Task phase completed:', task.id)
      updateTask(task)
    },
    onTaskTodoAdded: ({ task_id, todo }) => {
      console.log('[Execute] Task todo added:', task_id, todo.content)
      addTaskTodo(task_id, todo)
    },
    onTaskTodoUpdated: ({ task_id, todo_id, todo }) => {
      console.log('[Execute] Task todo updated:', task_id, todo_id, todo.status)
      updateTaskTodo(task_id, todo_id, todo)
    },
  })

  useEffect(() => {
    setConnected(wsConnected)
  }, [wsConnected, setConnected])

  const totalTasks = tasks.length
  const doneTasks = tasks.filter((t) => t.status === 'done').length
  const progress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0
  const isRunning = agentState.status === 'running'
  const isPaused = agentState.status === 'paused'

  const handlePlay = async () => {
    try { await startAgent() } catch (e) { console.error('Failed to start agent:', e) }
  }

  const handlePause = async () => {
    try { await pauseAgent() } catch (e) { console.error('Failed to pause agent:', e) }
  }

  const handleStop = async () => {
    try { await stopAgent() } catch (e) { console.error('Failed to stop agent:', e) }
  }

  const handleClearLogs = async () => {
    try { await apiClearLogs() } catch (e) { console.error('Failed to clear logs:', e) }
  }

  const handleAddTask = async () => {
    if (!newTaskDesc.trim()) return
    try {
      await createTask({
        description: newTaskDesc.trim(),
        category: 'functional',
        priority: 2,
        source: 'user',
      })
      setNewTaskDesc('')
      setIsAddingTask(false)
    } catch (e) { console.error('Failed to add task:', e) }
  }

  const handleDeleteTask = async (taskId: string) => {
    if (!confirm('Delete this task?')) return
    try { await deleteTask(taskId) } catch (e) { console.error('Failed to delete task:', e) }
  }

  const handleAssignWorkflow = async (taskId: string, workflowId: string) => {
    try {
      await assignWorkflow(taskId, workflowId)
      addLog({
        timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }),
        message: `Assigned workflow "${workflowId}" to task`,
        level: 'info',
        source: 'ui'
      })
    } catch (e) {
      console.error('Failed to assign workflow:', e)
    }
  }

  const handlePlanTasks = async () => {
    if (!planPrompt.trim() || isPlanning) return
    setIsPlanning(true)
    try {
      const result = await planTasks(planPrompt.trim())
      setPlanPrompt('')
      addLog({
        timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }),
        message: `Planning complete: ${result.tasks?.length || 0} tasks created`,
        level: 'success',
        source: 'ui'
      })
    } catch (e) {
      console.error('Failed to plan tasks:', e)
      const errorMessage = e instanceof Error ? e.message : 'Unknown error'
      alert(`Failed to generate tasks: ${errorMessage}`)
      addLog({
        timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }),
        message: `Planning failed: ${errorMessage}`,
        level: 'error',
        source: 'ui'
      })
    } finally {
      setIsPlanning(false)
    }
  }

  const handleDragStart = (e: React.DragEvent, task: Task) => {
    e.dataTransfer.setData('text/plain', task.id)
    e.dataTransfer.effectAllowed = 'move'
    setDraggedTask(task)
  }

  const handleDragEnd = () => {
    setDraggedTask(null)
    setDraggedOverColumn(null)
    setDraggedOverIndex(null)
  }

  const handleDragOver = (e: React.DragEvent, status: TaskStatus) => {
    e.preventDefault()
    setDraggedOverColumn(status)
  }

  const handleDragLeave = () => setDraggedOverColumn(null)

  const handleTaskDragOver = (e: React.DragEvent, targetTask: Task, targetIndex: number) => {
    e.preventDefault()
    e.stopPropagation()
    if (draggedTask && draggedTask.id !== targetTask.id) {
      setDraggedOverColumn(targetTask.status)
      setDraggedOverIndex(targetIndex)
    }
  }

  const handleTaskDrop = async (e: React.DragEvent, targetTask: Task, targetIndex: number) => {
    e.preventDefault()
    e.stopPropagation()
    if (!draggedTask) return
    try {
      await reorderTask(draggedTask.id, targetIndex, targetTask.status)
      setDraggedTask(null)
      setDraggedOverColumn(null)
      setDraggedOverIndex(null)
    } catch (e) {
      console.error('Failed to reorder task:', e)
      setDraggedTask(null)
      setDraggedOverColumn(null)
      setDraggedOverIndex(null)
    }
  }

  const handleDrop = async (e: React.DragEvent, newStatus: TaskStatus) => {
    e.preventDefault()
    if (!draggedTask) {
      setDraggedTask(null)
      setDraggedOverColumn(null)
      setDraggedOverIndex(null)
      return
    }
    try {
      const tasksInColumn = getTasksByStatus(newStatus)
      const newOrder = tasksInColumn.length
      await reorderTask(draggedTask.id, newOrder, newStatus)
      setDraggedTask(null)
      setDraggedOverColumn(null)
      setDraggedOverIndex(null)
    } catch (e) {
      console.error('Failed to update task:', e)
      setDraggedTask(null)
      setDraggedOverColumn(null)
      setDraggedOverIndex(null)
    }
  }

  const getTasksByStatus = useCallback((status: TaskStatus) =>
    tasks.filter((t) => t.status === status).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), [tasks])

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[hsl(var(--background))]">
      {/* Header */}
      <header className="border-b border-[hsl(var(--border))] bg-[hsl(var(--card))] px-6 py-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/plan')}
              className="p-2 hover:bg-[hsl(var(--muted))] rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg font-display">{project?.name || 'Autonomous Coding'}</h1>
              <div className="flex items-center gap-3 text-sm">
                <span className="text-[hsl(var(--muted-foreground))] font-mono text-xs">
                  session #{agentState.session_id || 0}
                </span>
                <span className="text-[hsl(var(--border))]">|</span>
                <div className="flex items-center gap-2">
                  {isConnected ? (
                    <Wifi className="w-3.5 h-3.5 text-[hsl(var(--success))]" />
                  ) : (
                    <WifiOff className="w-3.5 h-3.5 text-[hsl(var(--destructive))]" />
                  )}
                  <div className={cn(
                    "status-dot",
                    isRunning && "status-running status-pulse",
                    isPaused && "status-paused",
                    !isRunning && !isPaused && "status-stopped"
                  )} />
                  <span className={cn(
                    "text-xs font-medium",
                    isRunning ? "text-[hsl(var(--success-foreground))]" :
                    isPaused ? "text-[hsl(var(--warning-foreground))]" : "text-[hsl(var(--muted-foreground))]"
                  )}>
                    {isRunning ? 'Running' : isPaused ? 'Paused' : 'Stopped'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Progress & Controls */}
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-3">
              <div className="relative w-40 h-1.5 bg-[hsl(var(--muted))] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[hsl(var(--primary))] rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <span className="text-sm font-mono text-[hsl(var(--muted-foreground))]">
                <span className="text-[hsl(var(--foreground))]">{doneTasks}</span>/{totalTasks}
              </span>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-[hsl(var(--muted))] border border-[hsl(var(--border))]">
              <button
                onClick={handlePlay}
                disabled={isRunning || !isConnected}
                className={cn(
                  "p-2 rounded-md transition-all",
                  isRunning
                    ? "bg-[hsl(var(--success))] text-white"
                    : "hover:bg-[hsl(var(--background))]",
                  !isConnected && "opacity-50 cursor-not-allowed"
                )}
                title="Start agent"
              >
                <Play className="w-4 h-4" />
              </button>
              <button
                onClick={handlePause}
                disabled={!isRunning || !isConnected}
                className={cn(
                  "p-2 rounded-md transition-all",
                  isPaused
                    ? "bg-[hsl(var(--warning))] text-white"
                    : "hover:bg-[hsl(var(--background))]",
                  (!isRunning || !isConnected) && "opacity-50 cursor-not-allowed"
                )}
                title="Pause agent"
              >
                <Pause className="w-4 h-4" />
              </button>
              <button
                onClick={handleStop}
                disabled={agentState.status === 'stopped' || !isConnected}
                className={cn(
                  "p-2 rounded-md transition-all hover:bg-[hsl(var(--background))]",
                  (agentState.status === 'stopped' || !isConnected) && "opacity-50 cursor-not-allowed"
                )}
                title="Stop agent"
              >
                <Square className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {!isConnected && (
          <div className="bg-[hsl(var(--warning-subtle))] border-b border-[hsl(var(--warning))/0.3] text-[hsl(var(--warning-foreground))] px-4 py-2.5 text-sm flex items-center gap-3">
            <WifiOff className="w-4 h-4 flex-shrink-0" />
            <span>
              Not connected to server. Run: <code className="bg-[hsl(var(--warning))/0.2] px-2 py-0.5 rounded font-mono text-xs">cd server && uv run task_server.py</code>
            </span>
          </div>
        )}

        {/* Planning Prompt Bar */}
        <div className="border-b border-[hsl(var(--border))] bg-[hsl(var(--card))] px-6 py-3 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-[hsl(var(--primary))]">
              <Sparkles className="w-4 h-4" />
              <span className="text-sm font-medium">Plan</span>
            </div>
            <div className="flex-1">
              <input
                type="text"
                placeholder="Describe what to build and generate tasks..."
                value={planPrompt}
                onChange={(e) => setPlanPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handlePlanTasks()
                  }
                }}
                disabled={isPlanning || !isConnected}
                className={cn(
                  "input-field w-full px-4 py-2 text-sm",
                  (isPlanning || !isConnected) && "opacity-50 cursor-not-allowed"
                )}
              />
            </div>
            <button
              onClick={handlePlanTasks}
              disabled={!planPrompt.trim() || isPlanning || !isConnected}
              className={cn(
                "btn-primary px-4 py-2 text-sm flex items-center gap-2",
                (!planPrompt.trim() || isPlanning || !isConnected) && "opacity-50 cursor-not-allowed"
              )}
            >
              {isPlanning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Planning...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate
                </>
              )}
            </button>
          </div>
        </div>

        {/* Kanban Board */}
        <div className="flex-1 p-4 overflow-auto" style={{ minHeight: 0 }}>
          <div className="grid grid-cols-6 gap-4 h-full min-h-[400px]">
            {COLUMNS.map((column) => (
              <div
                key={column.status}
                className={cn(
                  "kanban-column transition-all",
                  draggedOverColumn === column.status && "kanban-column-drop-target"
                )}
                onDragOver={(e) => handleDragOver(e, column.status)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, column.status)}
              >
                <div className="kanban-column-header">
                  <div className="flex items-center gap-2.5">
                    <div className={cn("w-2 h-2 rounded-full", column.dotColor)} />
                    <span className="font-medium text-sm">{column.label}</span>
                    <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]">
                      {getTasksByStatus(column.status).length}
                    </span>
                  </div>
                  {column.status === 'backlog' && (
                    <button
                      onClick={() => setIsAddingTask(true)}
                      className="p-1.5 hover:bg-[hsl(var(--muted))] rounded-lg transition-colors"
                      title="Add task"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="kanban-column-content">
                  {column.status === 'backlog' && isAddingTask && (
                    <div className="p-3 bg-[hsl(var(--card))] rounded-xl border-2 border-[hsl(var(--primary))]">
                      <input
                        type="text"
                        placeholder="Task description..."
                        value={newTaskDesc}
                        onChange={(e) => setNewTaskDesc(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleAddTask()
                          if (e.key === 'Escape') { setIsAddingTask(false); setNewTaskDesc('') }
                        }}
                        autoFocus
                        className="input-field w-full px-3 py-2 text-sm"
                      />
                      <div className="flex gap-2 mt-3">
                        <button onClick={handleAddTask} className="btn-primary text-xs px-3 py-1.5 rounded-md">
                          Add
                        </button>
                        <button
                          onClick={() => { setIsAddingTask(false); setNewTaskDesc('') }}
                          className="text-xs px-3 py-1.5 hover:bg-[hsl(var(--muted))] rounded-md text-[hsl(var(--muted-foreground))]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {getTasksByStatus(column.status).map((task, index) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      taskIndex={index}
                      workflows={workflows}
                      onDelete={handleDeleteTask}
                      onAssignWorkflow={handleAssignWorkflow}
                      onClick={(t) => setSelectedTaskId(t.id)}
                      onDragStart={handleDragStart}
                      onDragEnd={handleDragEnd}
                      onDragOver={handleTaskDragOver}
                      onDrop={handleTaskDrop}
                      isDragging={draggedTask?.id === task.id}
                      isDraggedOver={draggedOverIndex === index && draggedOverColumn === task.status}
                      isActive={agentState.current_task_id === task.id}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div
          className="h-1 bg-[hsl(var(--border))] cursor-row-resize hover:bg-[hsl(var(--primary))] transition-colors flex-shrink-0"
          onMouseDown={(e) => {
            const startY = e.clientY
            const startHeight = logsHeight
            const onMouseMove = (e: MouseEvent) => {
              const delta = startY - e.clientY
              setLogsHeight(Math.max(100, Math.min(400, startHeight + delta)))
            }
            const onMouseUp = () => {
              document.removeEventListener('mousemove', onMouseMove)
              document.removeEventListener('mouseup', onMouseUp)
            }
            document.addEventListener('mousemove', onMouseMove)
            document.addEventListener('mouseup', onMouseUp)
          }}
        />

        {/* Logs Panel */}
        <div
          className="bg-[hsl(var(--card))] border-t border-[hsl(var(--border))] flex flex-col flex-shrink-0"
          style={{ height: logsHeight }}
        >
          <div className="px-4 py-2.5 border-b border-[hsl(var(--border))] flex items-center justify-between bg-[hsl(var(--background-subtle))]">
            <div className="flex items-center gap-2.5">
              <Terminal className="w-4 h-4 text-[hsl(var(--primary))]" />
              <span className="text-sm font-medium">Logs</span>
              <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]">
                {logs.length}
              </span>
            </div>
            <button
              onClick={handleClearLogs}
              className="text-xs text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] px-2 py-1 rounded hover:bg-[hsl(var(--muted))] transition-colors"
            >
              Clear
            </button>
          </div>
          <div className="flex-1 overflow-auto p-3 font-mono text-xs">
            {logs.length === 0 ? (
              <div className="text-[hsl(var(--muted-foreground))] py-8 text-center flex flex-col items-center gap-2">
                <Cpu className="w-6 h-6 opacity-50" />
                <span>No logs yet. Start the agent to see activity.</span>
              </div>
            ) : (
              <div className="space-y-0.5">
                {logs.map((log, i) => (
                  <div
                    key={i}
                    className={cn(
                      "log-entry flex items-start gap-2",
                      log.level === 'error' && "log-entry-error",
                      log.level === 'success' && "log-entry-success",
                      log.level === 'tool' && "log-entry-tool",
                      log.level === 'info' && "log-entry-info",
                    )}
                  >
                    <span className="text-[hsl(var(--muted-foreground))] flex-shrink-0">[{log.timestamp}]</span>
                    {log.tool && <span className="text-violet-500 flex-shrink-0">[{log.tool}]</span>}
                    <span className="break-all">{log.message}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Task Detail Modal */}
      {selectedTask && (
        <TaskDetailModal
          task={selectedTask}
          logs={logs.filter(l => l.task_id === selectedTask.id)}
          workflows={workflows}
          onClose={() => setSelectedTaskId(null)}
          onDelete={handleDeleteTask}
          onRecover={async (taskId: string) => {
            try {
              await recoverTask(taskId, true)
            } catch (e) {
              console.error('Failed to recover task:', e)
            }
          }}
        />
      )}
    </div>
  )
}

// ============================================
// PHASE CONFIGURATION
// ============================================

const phaseConfig = {
  idle: { label: 'Idle', icon: Clock, className: 'badge-idle' },
  planning: { label: 'Planning', icon: Cpu, className: 'badge-planning' },
  coding: { label: 'Coding', icon: Code2, className: 'badge-coding' },
  testing: { label: 'Testing', icon: FlaskConical, className: 'badge-testing' },
  complete: { label: 'Complete', icon: CheckCircle2, className: 'badge-complete' },
  failed: { label: 'Failed', icon: XCircle, className: 'badge-failed' },
} as const

// ============================================
// PHASE COMPONENTS
// ============================================

interface PhaseProgressIndicatorProps {
  phase: keyof typeof phaseConfig
  phaseProgress: number
  overallProgress: number
  message?: string
  currentFile?: string
}

function PhaseProgressIndicator({ phase, overallProgress, message, currentFile }: PhaseProgressIndicatorProps) {
  const isIndeterminate = phase === 'planning' || phase === 'testing'
  const isActive = phase === 'planning' || phase === 'coding' || phase === 'testing'

  return (
    <div className="mt-2.5 space-y-1.5">
      <div className="progress-bar relative">
        {isIndeterminate ? (
          <div className="absolute inset-0 bg-[hsl(var(--primary))] progress-indeterminate" />
        ) : (
          <div
            className="progress-bar-fill"
            style={{ width: `${overallProgress}%` }}
          />
        )}
      </div>
      {message && isActive && (
        <div className="flex items-center gap-1.5 text-xs text-[hsl(var(--muted-foreground))]">
          {currentFile && <FileCode className="w-3 h-3 text-[hsl(var(--primary))] flex-shrink-0" />}
          <span className="truncate font-mono">{message}</span>
        </div>
      )}
    </div>
  )
}

function PhaseBadge({ phase }: { phase: keyof typeof phaseConfig }) {
  const config = phaseConfig[phase] || phaseConfig.idle
  const Icon = config.icon
  const isActive = phase === 'planning' || phase === 'coding' || phase === 'testing'

  return (
    <span className={cn("badge", config.className)}>
      <Icon className={cn("w-3 h-3", isActive && "animate-pulse")} />
      {config.label}
    </span>
  )
}

// ============================================
// HOOKS
// ============================================

function useDurationTimer(startedAt?: string, isActive?: boolean) {
  const [duration, setDuration] = useState('')

  useEffect(() => {
    if (!startedAt || !isActive) {
      setDuration('')
      return
    }

    const updateDuration = () => {
      const start = new Date(startedAt).getTime()
      const now = Date.now()
      const diff = Math.floor((now - start) / 1000)
      const mins = Math.floor(diff / 60)
      const secs = diff % 60
      setDuration(`${mins}:${secs.toString().padStart(2, '0')}`)
    }

    updateDuration()
    const interval = setInterval(updateDuration, 1000)
    return () => clearInterval(interval)
  }, [startedAt, isActive])

  return duration
}

const STUCK_THRESHOLD_SECONDS = 60

function useStuckDetection(lastActivityAt?: string, isExecuting?: boolean) {
  const [isStuck, setIsStuck] = useState(false)
  const [stuckDuration, setStuckDuration] = useState(0)

  useEffect(() => {
    if (!lastActivityAt || !isExecuting) {
      setIsStuck(false)
      setStuckDuration(0)
      return
    }

    const checkStuck = () => {
      const lastActivity = new Date(lastActivityAt).getTime()
      const now = Date.now()
      const secondsSinceActivity = Math.floor((now - lastActivity) / 1000)
      setIsStuck(secondsSinceActivity >= STUCK_THRESHOLD_SECONDS)
      setStuckDuration(secondsSinceActivity)
    }

    checkStuck()
    const interval = setInterval(checkStuck, 5000)
    return () => clearInterval(interval)
  }, [lastActivityAt, isExecuting])

  return { isStuck, stuckDuration }
}

// ============================================
// STUCK INDICATOR
// ============================================

function StuckIndicator({ stuckDuration, onRecover, isRecovering }: {
  stuckDuration: number
  onRecover: () => void
  isRecovering: boolean
}) {
  const minutes = Math.floor(stuckDuration / 60)
  const seconds = stuckDuration % 60

  return (
    <div className="mt-2.5 stuck-indicator">
      <div className="stuck-bar mb-2" />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs text-[hsl(var(--warning-foreground))]">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span className="font-mono">
            Stuck for {minutes > 0 ? `${minutes}m ` : ''}{seconds}s
          </span>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation()
            onRecover()
          }}
          disabled={isRecovering}
          className={cn(
            "text-xs px-2.5 py-1 rounded font-medium transition-all",
            "bg-[hsl(var(--warning))] text-white hover:opacity-90",
            isRecovering && "opacity-50 cursor-not-allowed"
          )}
        >
          {isRecovering ? 'Recovering...' : 'Recover'}
        </button>
      </div>
    </div>
  )
}

// ============================================
// TASK CARD
// ============================================

interface TaskCardProps {
  task: Task
  taskIndex: number
  workflows: Workflow[]
  onDelete: (taskId: string) => void
  onAssignWorkflow: (taskId: string, workflowId: string) => void
  onClick: (task: Task) => void
  onDragStart: (e: React.DragEvent, task: Task) => void
  onDragEnd: () => void
  onDragOver: (e: React.DragEvent, task: Task, index: number) => void
  onDrop: (e: React.DragEvent, task: Task, index: number) => void
  isDragging: boolean
  isDraggedOver: boolean
  isActive?: boolean
}

function TaskCard({ task, taskIndex, workflows, onDelete, onAssignWorkflow, onClick, onDragStart, onDragEnd, onDragOver, onDrop, isDragging, isDraggedOver, isActive }: TaskCardProps) {
  const [showDelete, setShowDelete] = useState(false)
  const [isRecovering, setIsRecovering] = useState(false)
  const [showWorkflowMenu, setShowWorkflowMenu] = useState(false)

  const assignedWorkflow = task.workflow_id ? workflows.find(w => w.id === task.workflow_id) : null

  const progress = task.execution_progress
  const phase = progress?.phase || 'idle'
  const isExecuting = phase === 'planning' || phase === 'coding' || phase === 'testing'
  const isFailed = task.status === 'failed' || phase === 'failed'

  const duration = useDurationTimer(progress?.started_at, isExecuting)
  const { isStuck, stuckDuration } = useStuckDetection(progress?.last_activity_at, isExecuting)

  const handleRecover = async () => {
    setIsRecovering(true)
    try {
      await recoverTask(task.id, true)
    } catch (e) {
      console.error('Failed to recover task:', e)
    } finally {
      setIsRecovering(false)
    }
  }

  const categoryClass = task.category === 'style' ? 'category-style' :
                        task.category === 'infra' ? 'category-infra' : 'category-functional'

  return (
    <div
      draggable
      onClick={() => onClick(task)}
      onDragStart={(e) => onDragStart(e, task)}
      onDragEnd={onDragEnd}
      onDragOver={(e) => onDragOver(e, task, taskIndex)}
      onDrop={(e) => onDrop(e, task, taskIndex)}
      onMouseEnter={() => setShowDelete(true)}
      onMouseLeave={() => setShowDelete(false)}
      className={cn(
        "task-card group",
        isActive && !isStuck && "task-card-active",
        isStuck && "task-card-stuck",
        isFailed && "task-card-failed",
        isDragging && "task-card-dragging",
        isDraggedOver && "border-t-2 border-t-[hsl(var(--primary))]"
      )}
    >
      <div className="flex items-start gap-2.5">
        <GripVertical className="w-4 h-4 text-[hsl(var(--muted-foreground))] flex-shrink-0 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity cursor-grab" />

        <div className="flex-1 min-w-0">
          {(isActive || isExecuting || isFailed) && (
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <PhaseBadge phase={phase as keyof typeof phaseConfig} />
              {duration && (
                <span className="text-xs font-mono text-[hsl(var(--muted-foreground))] flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {duration}
                </span>
              )}
            </div>
          )}

          <p className="text-sm leading-snug">{task.description}</p>

          {isExecuting && progress && (
            isStuck ? (
              <StuckIndicator
                stuckDuration={stuckDuration}
                onRecover={handleRecover}
                isRecovering={isRecovering}
              />
            ) : (
              <PhaseProgressIndicator
                phase={phase as keyof typeof phaseConfig}
                phaseProgress={progress.phase_progress}
                overallProgress={progress.overall_progress}
                message={progress.message}
                currentFile={progress.current_file}
              />
            )
          )}

          {isFailed && progress?.error_summary && (
            <div className="mt-2 flex items-start gap-1.5 text-xs text-[hsl(var(--destructive-foreground))] bg-[hsl(var(--destructive-subtle))] rounded px-2 py-1.5 border border-[hsl(var(--destructive))/0.2]">
              <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
              <span className="line-clamp-2 font-mono">{progress.error_summary}</span>
            </div>
          )}

          <div className="flex items-center gap-2 mt-2.5 flex-wrap">
            <span className={cn("badge border", categoryClass)}>
              {task.category}
            </span>

            {task.priority <= 1 && (
              <span className="badge badge-failed">
                P{task.priority}
              </span>
            )}

            <div className="relative">
              {assignedWorkflow ? (
                <span className="badge badge-planning border">
                  <GitBranch className="w-3 h-3" />
                  {assignedWorkflow.name}
                </span>
              ) : (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    setShowWorkflowMenu(!showWorkflowMenu)
                  }}
                  className="badge badge-idle border hover:border-[hsl(var(--border-strong))] transition-colors"
                >
                  <GitBranch className="w-3 h-3" />
                  Workflow
                  <ChevronDown className="w-3 h-3" />
                </button>
              )}
              {showWorkflowMenu && !assignedWorkflow && (
                <div className="dropdown-menu absolute z-10 top-full left-0 mt-1">
                  {workflows.map((wf) => (
                    <button
                      key={wf.id}
                      onClick={(e) => {
                        e.stopPropagation()
                        onAssignWorkflow(task.id, wf.id)
                        setShowWorkflowMenu(false)
                      }}
                      className="dropdown-item w-full text-left"
                    >
                      <span className="font-medium">{wf.name}</span>
                      <span className="text-[hsl(var(--muted-foreground))]">({wf.phases.length})</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {phase === 'coding' && progress && (
              <span className="text-xs font-mono text-[hsl(var(--primary))] ml-auto">
                {progress.overall_progress}%
              </span>
            )}
          </div>
        </div>

        <button
          onClick={(e) => { e.stopPropagation(); onDelete(task.id) }}
          className={cn(
            "p-1.5 rounded-md hover:bg-[hsl(var(--destructive-subtle))] text-[hsl(var(--destructive))] transition-all flex-shrink-0",
            showDelete ? "opacity-100" : "opacity-0"
          )}
          title="Delete task"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}

// ============================================
// TASK DETAIL MODAL
// ============================================

type TabId = 'overview' | 'workflow' | 'todos' | 'logs'

interface TaskDetailModalProps {
  task: Task
  logs: LogEntry[]
  workflows: Workflow[]
  onClose: () => void
  onDelete: (taskId: string) => void
  onRecover: (taskId: string) => Promise<void>
}

function TaskDetailModal({ task, logs, workflows, onClose, onDelete, onRecover }: TaskDetailModalProps) {
  const assignedWorkflow = task.workflow_id ? workflows.find(w => w.id === task.workflow_id) : null
  const [activeTab, setActiveTab] = useState<TabId>('overview')
  const [isRecovering, setIsRecovering] = useState(false)

  const progress = task.execution_progress
  const phase = progress?.phase || 'idle'
  const isExecuting = phase === 'planning' || phase === 'coding' || phase === 'testing'
  const isFailed = task.status === 'failed' || phase === 'failed'

  const { isStuck, stuckDuration } = useStuckDetection(progress?.last_activity_at, isExecuting)

  const handleRecover = async () => {
    setIsRecovering(true)
    try {
      await onRecover(task.id)
      onClose()
    } catch (e) {
      console.error('Failed to recover:', e)
    } finally {
      setIsRecovering(false)
    }
  }

  const handleDelete = () => {
    onDelete(task.id)
    onClose()
  }

  const tabs = [
    { id: 'overview' as TabId, label: 'Overview', icon: Info },
    { id: 'workflow' as TabId, label: 'Workflow', icon: GitBranch, count: assignedWorkflow?.phases.length },
    { id: 'todos' as TabId, label: 'Todos', icon: ListChecks, count: task.todos?.length },
    { id: 'logs' as TabId, label: 'Logs', icon: ScrollText, count: logs.length },
  ]

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [onClose])

  const categoryClass = task.category === 'style' ? 'category-style' :
                        task.category === 'infra' ? 'category-infra' : 'category-functional'

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-content animate-fade-in-up" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-start justify-between p-5 border-b border-[hsl(var(--border))]">
          <div className="flex-1 min-w-0 pr-4">
            <div className="flex items-center gap-2 mb-2">
              <PhaseBadge phase={phase as keyof typeof phaseConfig} />
              {isStuck && (
                <span className="badge badge-testing">
                  <AlertTriangle className="w-3 h-3" />
                  Stuck
                </span>
              )}
            </div>
            <h2 className="text-lg font-display leading-tight">{task.description}</h2>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span className={cn("badge border", categoryClass)}>
                {task.category}
              </span>
              <span className="text-xs text-[hsl(var(--muted-foreground))] font-mono">
                {task.id.slice(0, 8)}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-[hsl(var(--muted))] rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[hsl(var(--border))] px-5">
          {tabs.map((tab) => {
            const Icon = tab.icon
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "tab-trigger",
                  activeTab === tab.id && "tab-trigger-active"
                )}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
                {tab.count !== undefined && tab.count > 0 && (
                  <span className="text-xs px-1.5 py-0.5 rounded-full bg-[hsl(var(--muted))]">
                    {tab.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-auto p-5">
          {activeTab === 'overview' && (
            <OverviewTab task={task} progress={progress} isStuck={isStuck} stuckDuration={stuckDuration} />
          )}
          {activeTab === 'workflow' && (
            <WorkflowTab task={task} workflow={assignedWorkflow} />
          )}
          {activeTab === 'todos' && (
            <TodosTab task={task} />
          )}
          {activeTab === 'logs' && (
            <LogsTab logs={logs} />
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-[hsl(var(--border))] bg-[hsl(var(--background-subtle))]">
          <div className="flex items-center gap-2">
            {(isStuck || isFailed) && (
              <button
                onClick={handleRecover}
                disabled={isRecovering}
                className={cn(
                  "flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all",
                  "bg-[hsl(var(--warning))] text-white hover:opacity-90",
                  isRecovering && "opacity-50 cursor-not-allowed"
                )}
              >
                {isRecovering ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RotateCcw className="w-4 h-4" />
                )}
                {isRecovering ? 'Recovering...' : 'Recover'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDelete}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-[hsl(var(--destructive))] hover:bg-[hsl(var(--destructive-subtle))] transition-all"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
            <button
              onClick={onClose}
              className="btn-secondary px-4 py-2 text-sm"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ============================================
// TAB COMPONENTS
// ============================================

function OverviewTab({ task, progress, isStuck, stuckDuration }: {
  task: Task
  progress: Task['execution_progress']
  isStuck: boolean
  stuckDuration: number
}) {
  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return '-'
    return new Date(dateStr).toLocaleString()
  }

  return (
    <div className="space-y-6">
      {progress && progress.phase !== 'idle' && (
        <div className="p-4 rounded-lg bg-[hsl(var(--background-subtle))] border border-[hsl(var(--border))]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium">Progress</span>
            <span className="text-sm font-mono text-[hsl(var(--primary))]">
              {progress.overall_progress}%
            </span>
          </div>
          <div className="progress-bar mb-3">
            <div
              className={cn(
                "progress-bar-fill",
                isStuck && "bg-[hsl(var(--warning))]"
              )}
              style={{ width: `${progress.overall_progress}%` }}
            />
          </div>
          {progress.message && (
            <div className="flex items-center gap-2 text-xs text-[hsl(var(--muted-foreground))] font-mono">
              {progress.current_file && <FileCode className="w-3.5 h-3.5 text-[hsl(var(--primary))]" />}
              <span>{progress.message}</span>
            </div>
          )}
          {isStuck && (
            <div className="mt-3 flex items-center gap-2 text-xs text-[hsl(var(--warning-foreground))]">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>No activity for {Math.floor(stuckDuration / 60)}m {stuckDuration % 60}s</span>
            </div>
          )}
        </div>
      )}

      {progress?.error_summary && (
        <div className="p-4 rounded-lg bg-[hsl(var(--destructive-subtle))] border border-[hsl(var(--destructive))/0.3]">
          <div className="flex items-start gap-2">
            <XCircle className="w-5 h-5 text-[hsl(var(--destructive))] flex-shrink-0 mt-0.5" />
            <div>
              <span className="text-sm font-medium text-[hsl(var(--destructive))]">Error</span>
              <p className="text-sm mt-1 font-mono text-[hsl(var(--destructive-foreground))]">{progress.error_summary}</p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        <MetadataItem icon={Tag} label="Category" value={task.category} />
        <MetadataItem icon={Zap} label="Priority" value={`P${task.priority}`} />
        <MetadataItem icon={Calendar} label="Created" value={formatDate(task.created_at)} />
        <MetadataItem icon={CheckCircle2} label="Completed" value={formatDate(task.completed_at)} />
        <MetadataItem icon={Activity} label="Status" value={task.status} />
        <MetadataItem icon={Info} label="Source" value={task.source} />
      </div>

      {progress?.started_at && (
        <div className="p-4 rounded-lg bg-[hsl(var(--background-subtle))] border border-[hsl(var(--border))]">
          <span className="text-sm font-medium mb-3 block">Timing</span>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <span className="text-[hsl(var(--muted-foreground))]">Started:</span>
              <span className="ml-2 font-mono">{formatDate(progress.started_at)}</span>
            </div>
            <div>
              <span className="text-[hsl(var(--muted-foreground))]">Last Activity:</span>
              <span className="ml-2 font-mono">{formatDate(progress.last_activity_at)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function MetadataItem({ icon: Icon, label, value }: { icon: typeof Tag; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-lg bg-[hsl(var(--background-subtle))] border border-[hsl(var(--border))]">
      <Icon className="w-4 h-4 text-[hsl(var(--muted-foreground))]" />
      <div>
        <span className="text-xs text-[hsl(var(--muted-foreground))] block">{label}</span>
        <span className="text-sm font-medium capitalize">{value}</span>
      </div>
    </div>
  )
}

function WorkflowTab({ task, workflow }: { task: Task; workflow: Workflow | null | undefined }) {
  if (!workflow) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-[hsl(var(--muted-foreground))]">
        <GitBranch className="w-12 h-12 opacity-30 mb-3" />
        <p className="text-sm">No workflow assigned</p>
        <p className="text-xs mt-1">Assign a workflow from the task card</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="p-3 rounded-lg bg-[hsl(var(--primary-subtle))] border border-[hsl(var(--primary))/0.2]">
        <div className="flex items-center gap-2 mb-1">
          <GitBranch className="w-4 h-4 text-[hsl(var(--primary))]" />
          <span className="font-medium text-[hsl(var(--primary))]">{workflow.name}</span>
        </div>
        <p className="text-xs text-[hsl(var(--muted-foreground))]">{workflow.description}</p>
      </div>

      <div className="space-y-2">
        <span className="text-sm font-medium">Phases</span>
        {workflow.phases.map((phase, i) => {
          const phaseStatus = task.phase_status?.[phase.id] || 'pending'
          const isComplete = phaseStatus === 'done'
          const isActive = phaseStatus === 'in_progress'

          return (
            <div
              key={phase.id}
              className={cn(
                "flex items-start gap-3 p-3 rounded-lg border transition-all",
                isComplete && "bg-[hsl(var(--success-subtle))] border-[hsl(var(--success))/0.2]",
                isActive && "bg-[hsl(var(--primary-subtle))] border-[hsl(var(--primary))/0.2]",
                !isComplete && !isActive && "bg-[hsl(var(--background-subtle))] border-[hsl(var(--border))]"
              )}
            >
              <div className={cn(
                "w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
                isComplete && "bg-[hsl(var(--success))] text-white",
                isActive && "bg-[hsl(var(--primary))] text-white",
                !isComplete && !isActive && "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
              )}>
                {isComplete ? (
                  <Check className="w-3.5 h-3.5" />
                ) : isActive ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <span className="text-xs font-mono">{i + 1}</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className={cn(
                    "text-sm font-medium",
                    isComplete && "text-[hsl(var(--success-foreground))]",
                    isActive && "text-[hsl(var(--primary))]"
                  )}>
                    {phase.name}
                  </span>
                  <span className="text-xs text-[hsl(var(--muted-foreground))]">
                    ~{phase.estimated_minutes}m
                  </span>
                </div>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 line-clamp-2">
                  {phase.description}
                </p>
              </div>
              <span className={cn(
                "badge",
                isComplete && "badge-complete",
                isActive && "badge-coding",
                !isComplete && !isActive && "badge-idle"
              )}>
                {phase.weight}%
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function TodosTab({ task }: { task: Task }) {
  const todos = task.todos || []

  if (todos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-[hsl(var(--muted-foreground))]">
        <ListChecks className="w-12 h-12 opacity-30 mb-3" />
        <p className="text-sm">No todos for this task</p>
        <p className="text-xs mt-1">Todos appear as the agent works</p>
      </div>
    )
  }

  const completedCount = todos.filter(t => t.status === 'done').length
  const progressPercent = todos.length > 0 ? Math.round((completedCount / todos.length) * 100) : 0

  return (
    <div className="space-y-4">
      <div className="p-3 rounded-lg bg-[hsl(var(--background-subtle))] border border-[hsl(var(--border))]">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium">Progress</span>
          <span className="text-sm font-mono text-[hsl(var(--primary))]">
            {completedCount}/{todos.length} ({progressPercent}%)
          </span>
        </div>
        <div className="progress-bar">
          <div className="progress-bar-fill" style={{ width: `${progressPercent}%` }} />
        </div>
      </div>

      <div className="space-y-2">
        {todos.map((todo, index) => {
          const isComplete = todo.status === 'done'
          const isActive = todo.status === 'in_progress'
          const isSkipped = todo.status === 'skipped'
          const isUnknown = todo.status === 'unknown'

          return (
            <div
              key={todo.id}
              className={cn(
                "flex items-start gap-3 p-3 rounded-lg border transition-all",
                isComplete && "bg-[hsl(var(--success-subtle))] border-[hsl(var(--success))/0.2]",
                isActive && "bg-[hsl(var(--primary-subtle))] border-[hsl(var(--primary))/0.2]",
                isSkipped && "opacity-60",
                isUnknown && "bg-[hsl(var(--warning-subtle))] border-[hsl(var(--warning))/0.2] opacity-75",
                !isComplete && !isActive && !isSkipped && !isUnknown && "bg-[hsl(var(--background-subtle))] border-[hsl(var(--border))]"
              )}
            >
              <div className={cn(
                "w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
                isComplete && "bg-[hsl(var(--success))] text-white",
                isActive && "bg-[hsl(var(--primary))] text-white",
                isSkipped && "bg-slate-400 text-white",
                isUnknown && "bg-[hsl(var(--warning))] text-white",
                !isComplete && !isActive && !isSkipped && !isUnknown && "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
              )}>
                {isComplete ? (
                  <Check className="w-3.5 h-3.5" />
                ) : isActive ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isSkipped ? (
                  <X className="w-3.5 h-3.5" />
                ) : isUnknown ? (
                  <span className="text-xs font-bold">?</span>
                ) : (
                  <span className="text-xs font-mono">{index + 1}</span>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <span className={cn(
                  "text-sm",
                  isComplete && "text-[hsl(var(--success-foreground))]",
                  isActive && "text-[hsl(var(--primary))]",
                  isSkipped && "line-through"
                )}>
                  {todo.content}
                </span>
                <div className="flex items-center gap-2 mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                  <span>Phase: {todo.target_phase}</span>
                  {todo.completed_at && (
                    <span>Completed {new Date(todo.completed_at).toLocaleTimeString()}</span>
                  )}
                </div>
                {todo.output && (
                  <div className="mt-2 p-2 rounded bg-[hsl(var(--muted))] text-xs font-mono text-[hsl(var(--muted-foreground))]">
                    {todo.output}
                  </div>
                )}
              </div>

              <span className={cn(
                "badge",
                isComplete && "badge-complete",
                isActive && "badge-coding",
                isSkipped && "badge-idle",
                isUnknown && "bg-[hsl(var(--warning-subtle))] text-[hsl(var(--warning-foreground))]",
                !isComplete && !isActive && !isSkipped && !isUnknown && "badge-idle"
              )}>
                {isUnknown ? 'Skipped/Unknown' : todo.status}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function LogsTab({ logs }: { logs: LogEntry[] }) {
  if (logs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-[hsl(var(--muted-foreground))]">
        <ScrollText className="w-12 h-12 opacity-30 mb-3" />
        <p className="text-sm">No logs for this task</p>
      </div>
    )
  }

  return (
    <div className="space-y-1 font-mono text-xs">
      {logs.map((log, i) => (
        <div
          key={i}
          className={cn(
            "log-entry flex items-start gap-2",
            log.level === 'error' && "log-entry-error",
            log.level === 'success' && "log-entry-success",
            log.level === 'tool' && "log-entry-tool",
            log.level === 'info' && "log-entry-info"
          )}
        >
          <span className="text-[hsl(var(--muted-foreground))] flex-shrink-0">[{log.timestamp}]</span>
          {log.tool && <span className="text-violet-500 flex-shrink-0">[{log.tool}]</span>}
          <span className="break-all">{log.message}</span>
        </div>
      ))}
    </div>
  )
}
