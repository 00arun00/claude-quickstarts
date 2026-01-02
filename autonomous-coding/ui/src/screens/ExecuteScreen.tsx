import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Play, Pause, Square, ArrowLeft, Plus, Wifi, WifiOff, Trash2, GripVertical, Terminal, Activity, Cpu, Sparkles, Code2, FlaskConical, CheckCircle2, XCircle, Clock, AlertTriangle, FileCode, X, Info, ListChecks, ScrollText, RotateCcw, Calendar, Tag, Zap, Check, Circle, Loader2, GitBranch, ChevronDown } from 'lucide-react'
import { useAppStore } from '../stores/projectStore'
import { useWebSocket } from '../hooks/useWebSocket'
import { startAgent, pauseAgent, stopAgent, createTask, clearLogs as apiClearLogs, deleteTask, reorderTask, planTasks, recoverTask, assignWorkflow } from '../lib/api'
import { cn } from '../lib/utils'
import type { Task, LogEntry, Workflow } from '../lib/api'

type TaskStatus = 'backlog' | 'planned' | 'in_progress' | 'done' | 'failed'

const COLUMNS: { status: TaskStatus; label: string; color: string; glow: string }[] = [
  { status: 'backlog', label: 'Backlog', color: 'bg-slate-500', glow: 'shadow-slate-500/20' },
  { status: 'planned', label: 'Planned', color: 'bg-violet-500', glow: 'shadow-violet-500/20' },
  { status: 'in_progress', label: 'In Progress', color: 'bg-cyan-500', glow: 'shadow-cyan-500/20' },
  { status: 'done', label: 'Done', color: 'bg-emerald-500', glow: 'shadow-emerald-500/20' },
  { status: 'failed', label: 'Failed', color: 'bg-red-500', glow: 'shadow-red-500/20' },
]

const categoryStyles = {
  functional: { bg: 'bg-cyan-500/10', text: 'text-cyan-400', border: 'border-cyan-500/30' },
  style: { bg: 'bg-violet-500/10', text: 'text-violet-400', border: 'border-violet-500/30' },
  infra: { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30' },
}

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

  // Get the full task object for the modal (will update when tasks change)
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

      // Add success log
      addLog({
        timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }),
        message: `✨ Planning agent created ${result.tasks?.length || 0} tasks`,
        level: 'success',
        source: 'ui'
      })
    } catch (e) {
      console.error('Failed to plan tasks:', e)

      // Show error to user
      const errorMessage = e instanceof Error ? e.message : 'Unknown error'
      alert(`Failed to generate tasks: ${errorMessage}\n\nCheck the logs panel below for details.`)

      // Add error log
      addLog({
        timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }),
        message: `❌ Planning failed: ${errorMessage}`,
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
    <div className="h-screen flex flex-col overflow-hidden bg-grid">
      {/* Header */}
      <header className="border-b border-[hsl(var(--border))] bg-[hsl(var(--card))]/90 backdrop-blur-sm px-6 py-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/plan')}
              className="p-2.5 hover:bg-[hsl(var(--muted))] rounded-lg transition-all group"
            >
              <ArrowLeft className="w-5 h-5 group-hover:text-[hsl(var(--primary))] transition-colors" />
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
                    <Wifi className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <WifiOff className="w-3.5 h-3.5 text-red-500" />
                  )}
                  <div className={cn(
                    "status-dot",
                    isRunning && "status-running",
                    isPaused && "status-paused",
                    !isRunning && !isPaused && "status-stopped"
                  )} />
                  <span className={cn(
                    "text-xs font-medium",
                    isRunning ? "text-emerald-400" :
                    isPaused ? "text-amber-400" : "text-[hsl(var(--muted-foreground))]"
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
              <div className="relative w-48 h-2 bg-[hsl(var(--muted))] rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-500 to-emerald-500 transition-all duration-500 ease-out"
                  style={{ width: `${progress}%` }}
                />
                {isRunning && (
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-[shimmer_2s_infinite]" />
                )}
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
                  "p-2.5 rounded-md transition-all",
                  isRunning
                    ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/30"
                    : "hover:bg-[hsl(var(--background))] hover:text-emerald-400",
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
                  "p-2.5 rounded-md transition-all",
                  isPaused
                    ? "bg-amber-500 text-white shadow-lg shadow-amber-500/30"
                    : "hover:bg-[hsl(var(--background))] hover:text-amber-400",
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
                  "p-2.5 rounded-md transition-all hover:bg-[hsl(var(--background))] hover:text-red-400",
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
          <div className="bg-amber-500/10 border-b border-amber-500/30 text-amber-300 px-4 py-2.5 text-sm flex items-center gap-3">
            <WifiOff className="w-4 h-4 flex-shrink-0" />
            <span>
              Not connected to server. Run: <code className="bg-amber-500/20 px-2 py-0.5 rounded font-mono text-xs">cd server && uv run task_server.py</code>
            </span>
          </div>
        )}

        {/* Planning Prompt Bar */}
        <div className="border-b border-[hsl(var(--border))] bg-[hsl(var(--card))]/50 backdrop-blur-sm px-6 py-3 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-[hsl(var(--primary))]">
              <Sparkles className="w-5 h-5" />
              <span className="text-sm font-medium">Plan Mode</span>
            </div>
            <div className="flex-1 relative">
              <input
                type="text"
                placeholder="Describe what you want to build, and I'll create multiple tasks with a planning agent..."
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
                  "w-full px-4 py-2.5 rounded-lg border bg-[hsl(var(--background))] text-sm",
                  "border-[hsl(var(--border))] focus:border-[hsl(var(--primary))] focus:ring-2 focus:ring-[hsl(var(--primary))]/20",
                  "placeholder:text-[hsl(var(--muted-foreground))] outline-none transition-all",
                  (isPlanning || !isConnected) && "opacity-50 cursor-not-allowed"
                )}
              />
            </div>
            <button
              onClick={handlePlanTasks}
              disabled={!planPrompt.trim() || isPlanning || !isConnected}
              className={cn(
                "px-4 py-2.5 rounded-lg text-sm font-medium transition-all flex items-center gap-2",
                "bg-[hsl(var(--primary))] text-white hover:bg-[hsl(var(--primary))]/90",
                "disabled:opacity-50 disabled:cursor-not-allowed",
                isPlanning && "animate-pulse"
              )}
            >
              {isPlanning ? (
                <>
                  <Activity className="w-4 h-4 animate-spin" />
                  Planning...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate Tasks
                </>
              )}
            </button>
          </div>
        </div>

        {/* Kanban Board */}
        <div className="flex-1 p-4 overflow-auto" style={{ minHeight: 0 }}>
          <div className="grid grid-cols-5 gap-4 h-full min-h-[400px]">
            {COLUMNS.map((column) => (
              <div
                key={column.status}
                className={cn(
                  "flex flex-col rounded-xl overflow-hidden transition-all border",
                  "bg-[hsl(var(--card))]/50 border-[hsl(var(--border))]",
                  draggedOverColumn === column.status && "ring-2 ring-[hsl(var(--primary))] border-[hsl(var(--primary))]"
                )}
                onDragOver={(e) => handleDragOver(e, column.status)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, column.status)}
              >
                <div className="px-4 py-3 flex items-center justify-between border-b border-[hsl(var(--border))] bg-[hsl(var(--muted))]/30">
                  <div className="flex items-center gap-2.5">
                    <div className={cn("w-2.5 h-2.5 rounded-full", column.color, `shadow-lg ${column.glow}`)} />
                    <span className="font-medium text-sm">{column.label}</span>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-[hsl(var(--background))] text-[hsl(var(--muted-foreground))]">
                      {getTasksByStatus(column.status).length}
                    </span>
                  </div>
                  {column.status === 'backlog' && (
                    <button
                      onClick={() => setIsAddingTask(true)}
                      className="p-1.5 hover:bg-[hsl(var(--background))] rounded-lg transition-colors group"
                      title="Add task"
                    >
                      <Plus className="w-4 h-4 group-hover:text-[hsl(var(--primary))]" />
                    </button>
                  )}
                </div>

                <div className="flex-1 p-2.5 space-y-2 overflow-auto">
                  {column.status === 'backlog' && isAddingTask && (
                    <div className="p-3 bg-[hsl(var(--background))] rounded-lg border-2 border-[hsl(var(--primary))] shadow-lg shadow-[hsl(var(--primary))]/10">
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
                        className="w-full text-sm bg-transparent outline-none placeholder:text-[hsl(var(--muted-foreground))]"
                      />
                      <div className="flex gap-2 mt-3">
                        <button onClick={handleAddTask} className="btn-primary text-xs px-3 py-1.5 rounded-md">
                          Add Task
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
          <div className="px-4 py-2.5 border-b border-[hsl(var(--border))] flex items-center justify-between bg-[hsl(var(--muted))]/30">
            <div className="flex items-center gap-2.5">
              <Terminal className="w-4 h-4 text-[hsl(var(--primary))]" />
              <span className="text-sm font-medium">Agent Logs</span>
              <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-[hsl(var(--background))] text-[hsl(var(--muted-foreground))]">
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
                      "py-1 px-2 rounded flex items-start gap-2",
                      log.level === 'error' && "bg-red-500/10 text-red-400",
                      log.level === 'success' && "text-emerald-400",
                      log.level === 'tool' && "text-cyan-400",
                    )}
                  >
                    <span className="text-[hsl(var(--muted-foreground))] flex-shrink-0">[{log.timestamp}]</span>
                    {log.tool && <span className="text-violet-400 flex-shrink-0">[{log.tool}]</span>}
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
// PHASE PROGRESS COMPONENTS
// ============================================

const phaseConfig = {
  idle: { label: 'Idle', icon: Clock, color: 'text-slate-400', bg: 'bg-slate-500/10', border: 'border-slate-500/30', bar: 'bg-slate-500' },
  planning: { label: 'Planning', icon: Cpu, color: 'text-violet-400', bg: 'bg-violet-500/10', border: 'border-violet-500/30', bar: 'bg-gradient-to-r from-violet-600 to-violet-400' },
  coding: { label: 'Coding', icon: Code2, color: 'text-cyan-400', bg: 'bg-cyan-500/10', border: 'border-cyan-500/30', bar: 'bg-gradient-to-r from-cyan-600 to-cyan-400' },
  testing: { label: 'Testing', icon: FlaskConical, color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/30', bar: 'bg-gradient-to-r from-amber-600 to-amber-400' },
  complete: { label: 'Complete', icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', bar: 'bg-emerald-500' },
  failed: { label: 'Failed', icon: XCircle, color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/30', bar: 'bg-red-500' },
} as const

interface PhaseProgressIndicatorProps {
  phase: keyof typeof phaseConfig
  phaseProgress: number
  overallProgress: number
  message?: string
  currentFile?: string
}

function PhaseProgressIndicator({ phase, phaseProgress, overallProgress, message, currentFile }: PhaseProgressIndicatorProps) {
  const config = phaseConfig[phase] || phaseConfig.idle
  const isIndeterminate = phase === 'planning' || phase === 'testing'
  const isActive = phase === 'planning' || phase === 'coding' || phase === 'testing'

  return (
    <div className="mt-2.5 space-y-1.5">
      {/* Progress bar */}
      <div className="relative h-1.5 bg-[hsl(var(--muted))] rounded-full overflow-hidden">
        {isIndeterminate ? (
          <div className={cn("absolute inset-0 progress-indeterminate", config.bar)} />
        ) : (
          <div
            className={cn("h-full rounded-full transition-all duration-500 ease-out", config.bar)}
            style={{ width: `${overallProgress}%` }}
            title={`Phase: ${phaseProgress}% | Overall: ${overallProgress}%`}
          />
        )}
      </div>

      {/* Activity message */}
      {message && isActive && (
        <div className="flex items-center gap-1.5 text-xs font-mono text-[hsl(var(--muted-foreground))]">
          {currentFile && <FileCode className="w-3 h-3 text-cyan-400 flex-shrink-0" />}
          <span className={cn("truncate", isActive && "cursor-blink")}>{message}</span>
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
    <span className={cn(
      "inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded border font-medium",
      config.bg, config.color, config.border,
      isActive && "phase-active"
    )}>
      <Icon className={cn("w-3 h-3", isActive && "animate-pulse")} />
      {config.label}
    </span>
  )
}

// Duration timer hook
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

// Stuck detection hook - returns true if last activity was > threshold seconds ago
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
    const interval = setInterval(checkStuck, 5000) // Check every 5 seconds
    return () => clearInterval(interval)
  }, [lastActivityAt, isExecuting])

  return { isStuck, stuckDuration }
}

// Stuck indicator component with orange pulsing bar
function StuckIndicator({ stuckDuration, onRecover, isRecovering }: {
  stuckDuration: number
  onRecover: () => void
  isRecovering: boolean
}) {
  const minutes = Math.floor(stuckDuration / 60)
  const seconds = stuckDuration % 60

  return (
    <div className="mt-2.5 space-y-2">
      {/* Pulsing orange bar */}
      <div className="relative h-1.5 bg-orange-500/20 rounded-full overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-orange-500 to-amber-400 stuck-bar" />
      </div>

      {/* Stuck message and recover button */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs text-orange-400">
          <AlertTriangle className="w-3.5 h-3.5 stuck-pulse" />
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
            "bg-orange-500/20 text-orange-400 border border-orange-500/30",
            "hover:bg-orange-500/30 hover:border-orange-500/50",
            isRecovering && "opacity-50 cursor-not-allowed"
          )}
        >
          {isRecovering ? 'Recovering...' : 'Recover'}
        </button>
      </div>
    </div>
  )
}

// Subtask dots component
function SubtaskDots({ steps, currentStepIndex }: { steps: string[], currentStepIndex?: number }) {
  if (steps.length === 0) return null

  const maxDots = 7
  const displaySteps = steps.slice(0, maxDots)
  const overflow = steps.length - maxDots

  return (
    <div className="flex items-center gap-0.5">
      {displaySteps.map((_, i) => {
        const isComplete = currentStepIndex !== undefined && i < currentStepIndex
        const isCurrent = currentStepIndex === i
        return (
          <span
            key={i}
            className={cn(
              "w-1.5 h-1.5 rounded-full transition-all duration-300",
              isComplete && "bg-emerald-500 shadow-sm shadow-emerald-500/50",
              isCurrent && "bg-cyan-400 shadow-sm shadow-cyan-400/50 animate-pulse",
              !isComplete && !isCurrent && "bg-[hsl(var(--muted-foreground))]/30"
            )}
          />
        )
      })}
      {overflow > 0 && (
        <span className="text-[10px] text-[hsl(var(--muted-foreground))] ml-0.5 font-mono">+{overflow}</span>
      )}
    </div>
  )
}

// ============================================
// ENHANCED TASK CARD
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

  // Get the assigned workflow
  const assignedWorkflow = task.workflow_id ? workflows.find(w => w.id === task.workflow_id) : null
  const styles = categoryStyles[task.category as keyof typeof categoryStyles] || categoryStyles.functional

  const progress = task.execution_progress
  const phase = progress?.phase || 'idle'
  const isExecuting = phase === 'planning' || phase === 'coding' || phase === 'testing'
  const isFailed = task.status === 'failed' || phase === 'failed'

  // Live duration timer
  const duration = useDurationTimer(progress?.started_at, isExecuting)

  // Stuck detection
  const { isStuck, stuckDuration } = useStuckDetection(progress?.last_activity_at, isExecuting)

  // Handle recover action
  const handleRecover = async () => {
    setIsRecovering(true)
    try {
      await recoverTask(task.id, true) // auto_restart = true
    } catch (e) {
      console.error('Failed to recover task:', e)
    } finally {
      setIsRecovering(false)
    }
  }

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
        "p-3 rounded-lg border cursor-move transition-all group",
        "bg-[hsl(var(--background))] hover:border-[hsl(var(--primary))]/50",
        "hover:shadow-lg hover:shadow-[hsl(var(--primary))]/5",
        isActive && !isStuck && "card-active-glow border-cyan-500/50",
        isStuck && "card-stuck-glow border-orange-500/50",
        isDragging && "opacity-50 rotate-1 scale-105",
        isDraggedOver && "border-t-4 border-t-[hsl(var(--primary))]",
        isFailed && "border-red-500/30"
      )}
    >
      <div className="flex items-start gap-2.5">
        <GripVertical className="w-4 h-4 text-[hsl(var(--muted-foreground))] flex-shrink-0 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity cursor-grab" />

        <div className="flex-1 min-w-0">
          {/* Header row with phase badge and timer */}
          {(isActive || isExecuting || isFailed) && (
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <PhaseBadge phase={phase as keyof typeof phaseConfig} />
              {duration && (
                <span className="text-xs font-mono text-[hsl(var(--muted-foreground))] timer-active flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>{duration.split(':')[0]}</span>
                  <span className="timer-colon">:</span>
                  <span>{duration.split(':')[1]}</span>
                </span>
              )}
            </div>
          )}

          {/* Task description */}
          <p className="text-sm leading-snug">{task.description}</p>

          {/* Progress indicator or stuck indicator */}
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

          {/* Error summary for failed tasks */}
          {isFailed && progress?.error_summary && (
            <div className="mt-2 flex items-start gap-1.5 text-xs text-red-400 bg-red-500/10 rounded px-2 py-1.5 border border-red-500/20">
              <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
              <span className="line-clamp-2 font-mono">{progress.error_summary}</span>
            </div>
          )}

          {/* Bottom metadata row */}
          <div className="flex items-center gap-2 mt-2.5 flex-wrap">
            <span className={cn("text-xs px-2 py-0.5 rounded border", styles.bg, styles.text, styles.border)}>
              {task.category}
            </span>

            {task.priority <= 1 && (
              <span className="text-xs px-2 py-0.5 rounded bg-red-500/20 text-red-400 border border-red-500/30">
                P{task.priority}
              </span>
            )}

            {/* Workflow badge/selector */}
            <div className="relative">
              {assignedWorkflow ? (
                <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded border bg-violet-500/10 text-violet-400 border-violet-500/30">
                  <GitBranch className="w-3 h-3" />
                  {assignedWorkflow.name}
                </span>
              ) : (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    setShowWorkflowMenu(!showWorkflowMenu)
                  }}
                  className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded border bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))] hover:border-[hsl(var(--primary))] hover:text-[hsl(var(--foreground))] transition-colors"
                >
                  <GitBranch className="w-3 h-3" />
                  Workflow
                  <ChevronDown className="w-3 h-3" />
                </button>
              )}
              {showWorkflowMenu && !assignedWorkflow && (
                <div className="absolute z-10 top-full left-0 mt-1 w-40 bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-lg shadow-lg py-1">
                  {workflows.map((wf) => (
                    <button
                      key={wf.id}
                      onClick={(e) => {
                        e.stopPropagation()
                        onAssignWorkflow(task.id, wf.id)
                        setShowWorkflowMenu(false)
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs hover:bg-[hsl(var(--muted))] transition-colors"
                    >
                      <span className="font-medium">{wf.name}</span>
                      <span className="text-[hsl(var(--muted-foreground))] ml-1">({wf.phases.length} phases)</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {task.source !== 'user' && (
              <span className="text-xs px-2 py-0.5 rounded bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]">
                {task.source}
              </span>
            )}

            {/* Subtask dots */}
            {task.steps.length > 0 && (
              <SubtaskDots steps={task.steps} currentStepIndex={progress?.current_step_index} />
            )}

            {/* Progress percentage when coding */}
            {phase === 'coding' && progress && (
              <span className="text-xs font-mono text-cyan-400 ml-auto">
                {progress.overall_progress}%
              </span>
            )}
          </div>
        </div>

        <button
          onClick={(e) => { e.stopPropagation(); onDelete(task.id) }}
          className={cn(
            "p-1.5 rounded-md hover:bg-red-500/20 text-red-400 transition-all flex-shrink-0",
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

type TabId = 'overview' | 'workflow' | 'subtasks' | 'logs'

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

  // Stuck detection for modal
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
    { id: 'subtasks' as TabId, label: 'Steps', icon: ListChecks, count: task.steps.length },
    { id: 'logs' as TabId, label: 'Logs', icon: ScrollText, count: logs.length },
  ]

  // Close on escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-2xl max-h-[85vh] mx-4 bg-[hsl(var(--card))] rounded-xl border border-[hsl(var(--border))] shadow-2xl shadow-black/40 flex flex-col animate-fade-in-up">
        {/* Header */}
        <div className="flex items-start justify-between p-5 border-b border-[hsl(var(--border))]">
          <div className="flex-1 min-w-0 pr-4">
            <div className="flex items-center gap-2 mb-2">
              <PhaseBadge phase={phase as keyof typeof phaseConfig} />
              {isStuck && (
                <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded border bg-orange-500/10 text-orange-400 border-orange-500/30">
                  <AlertTriangle className="w-3 h-3 stuck-pulse" />
                  Stuck
                </span>
              )}
            </div>
            <h2 className="text-lg font-display leading-tight">{task.description}</h2>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span className={cn(
                "text-xs px-2 py-0.5 rounded border",
                categoryStyles[task.category as keyof typeof categoryStyles]?.bg,
                categoryStyles[task.category as keyof typeof categoryStyles]?.text,
                categoryStyles[task.category as keyof typeof categoryStyles]?.border
              )}>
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
                  "flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors relative",
                  activeTab === tab.id
                    ? "text-[hsl(var(--primary))]"
                    : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                )}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
                {tab.count !== undefined && tab.count > 0 && (
                  <span className="text-xs px-1.5 py-0.5 rounded-full bg-[hsl(var(--muted))]">
                    {tab.count}
                  </span>
                )}
                {activeTab === tab.id && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[hsl(var(--primary))]" />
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
          {activeTab === 'subtasks' && (
            <SubtasksTab steps={task.steps} currentStepIndex={progress?.current_step_index} />
          )}
          {activeTab === 'logs' && (
            <LogsTab logs={logs} />
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between p-4 border-t border-[hsl(var(--border))] bg-[hsl(var(--muted))]/30">
          <div className="flex items-center gap-2">
            {(isStuck || isFailed) && (
              <button
                onClick={handleRecover}
                disabled={isRecovering}
                className={cn(
                  "flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all",
                  "bg-orange-500/20 text-orange-400 border border-orange-500/30",
                  "hover:bg-orange-500/30 hover:border-orange-500/50",
                  isRecovering && "opacity-50 cursor-not-allowed"
                )}
              >
                {isRecovering ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RotateCcw className="w-4 h-4" />
                )}
                {isRecovering ? 'Recovering...' : 'Recover Task'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDelete}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/30 transition-all"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
            <button
              onClick={onClose}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted))]/80 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// Overview Tab
function OverviewTab({ task, progress, isStuck, stuckDuration }: {
  task: Task
  progress: Task['execution_progress']
  isStuck: boolean
  stuckDuration: number
}) {
  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return '—'
    return new Date(dateStr).toLocaleString()
  }

  return (
    <div className="space-y-6">
      {/* Progress Section */}
      {progress && progress.phase !== 'idle' && (
        <div className="p-4 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border))]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium">Execution Progress</span>
            <span className="text-sm font-mono text-[hsl(var(--primary))]">
              {progress.overall_progress}%
            </span>
          </div>
          <div className="relative h-2 bg-[hsl(var(--muted))] rounded-full overflow-hidden mb-3">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                isStuck ? "bg-gradient-to-r from-orange-500 to-amber-400 stuck-bar" : phaseConfig[progress.phase as keyof typeof phaseConfig]?.bar
              )}
              style={{ width: `${progress.overall_progress}%` }}
            />
          </div>
          {progress.message && (
            <div className="flex items-center gap-2 text-xs text-[hsl(var(--muted-foreground))] font-mono">
              {progress.current_file && <FileCode className="w-3.5 h-3.5 text-cyan-400" />}
              <span>{progress.message}</span>
            </div>
          )}
          {isStuck && (
            <div className="mt-3 flex items-center gap-2 text-xs text-orange-400">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>No activity for {Math.floor(stuckDuration / 60)}m {stuckDuration % 60}s</span>
            </div>
          )}
        </div>
      )}

      {/* Error Summary */}
      {progress?.error_summary && (
        <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/30">
          <div className="flex items-start gap-2">
            <XCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <div>
              <span className="text-sm font-medium text-red-400">Error</span>
              <p className="text-sm text-red-300 mt-1 font-mono">{progress.error_summary}</p>
            </div>
          </div>
        </div>
      )}

      {/* Metadata Grid */}
      <div className="grid grid-cols-2 gap-4">
        <MetadataItem icon={Tag} label="Category" value={task.category} />
        <MetadataItem icon={Zap} label="Priority" value={`P${task.priority}`} />
        <MetadataItem icon={Calendar} label="Created" value={formatDate(task.created_at)} />
        <MetadataItem icon={CheckCircle2} label="Completed" value={formatDate(task.completed_at)} />
        <MetadataItem icon={Activity} label="Status" value={task.status} />
        <MetadataItem icon={Info} label="Source" value={task.source} />
      </div>

      {/* Timing Info */}
      {progress?.started_at && (
        <div className="p-4 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border))]">
          <span className="text-sm font-medium mb-3 block">Execution Timing</span>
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
    <div className="flex items-center gap-3 p-3 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border))]">
      <Icon className="w-4 h-4 text-[hsl(var(--muted-foreground))]" />
      <div>
        <span className="text-xs text-[hsl(var(--muted-foreground))] block">{label}</span>
        <span className="text-sm font-medium capitalize">{value}</span>
      </div>
    </div>
  )
}

// Subtasks Tab
function SubtasksTab({ steps, currentStepIndex }: { steps: string[]; currentStepIndex?: number }) {
  if (steps.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-[hsl(var(--muted-foreground))]">
        <ListChecks className="w-12 h-12 opacity-30 mb-3" />
        <p className="text-sm">No steps defined for this task</p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {steps.map((step, i) => {
        const isComplete = currentStepIndex !== undefined && i < currentStepIndex
        const isCurrent = currentStepIndex === i
        const isPending = currentStepIndex === undefined || i > currentStepIndex

        return (
          <div
            key={i}
            className={cn(
              "flex items-start gap-3 p-3 rounded-lg border transition-all",
              isComplete && "bg-emerald-500/5 border-emerald-500/20",
              isCurrent && "bg-cyan-500/10 border-cyan-500/30 card-active-glow",
              isPending && "bg-[hsl(var(--background))] border-[hsl(var(--border))]"
            )}
          >
            <div className={cn(
              "w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
              isComplete && "bg-emerald-500 text-white",
              isCurrent && "bg-cyan-500 text-white",
              isPending && "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
            )}>
              {isComplete ? (
                <Check className="w-3.5 h-3.5" />
              ) : isCurrent ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Circle className="w-3.5 h-3.5" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <span className={cn(
                "text-sm",
                isComplete && "text-emerald-400",
                isCurrent && "text-cyan-400 font-medium",
                isPending && "text-[hsl(var(--muted-foreground))]"
              )}>
                {step}
              </span>
              {isCurrent && (
                <span className="text-xs text-cyan-400/70 block mt-0.5">In progress...</span>
              )}
            </div>
            <span className={cn(
              "text-xs font-mono px-2 py-0.5 rounded",
              isComplete && "bg-emerald-500/20 text-emerald-400",
              isCurrent && "bg-cyan-500/20 text-cyan-400",
              isPending && "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
            )}>
              {i + 1}/{steps.length}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// Workflow Tab
function WorkflowTab({ task, workflow }: { task: Task; workflow: Workflow | null | undefined }) {
  if (!workflow) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-[hsl(var(--muted-foreground))]">
        <GitBranch className="w-12 h-12 opacity-30 mb-3" />
        <p className="text-sm">No workflow assigned</p>
        <p className="text-xs mt-1">Assign a workflow from the task card to track phases</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Workflow header */}
      <div className="p-3 rounded-lg bg-violet-500/10 border border-violet-500/20">
        <div className="flex items-center gap-2 mb-1">
          <GitBranch className="w-4 h-4 text-violet-400" />
          <span className="font-medium text-violet-400">{workflow.name}</span>
        </div>
        <p className="text-xs text-[hsl(var(--muted-foreground))]">{workflow.description}</p>
      </div>

      {/* Phase progress */}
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
                isComplete && "bg-emerald-500/5 border-emerald-500/20",
                isActive && "bg-cyan-500/10 border-cyan-500/30",
                !isComplete && !isActive && "bg-[hsl(var(--background))] border-[hsl(var(--border))]"
              )}
            >
              <div className={cn(
                "w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
                isComplete && "bg-emerald-500 text-white",
                isActive && "bg-cyan-500 text-white",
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
                    isComplete && "text-emerald-400",
                    isActive && "text-cyan-400",
                    !isComplete && !isActive && "text-[hsl(var(--foreground))]"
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
                "text-xs px-2 py-0.5 rounded",
                isComplete && "bg-emerald-500/20 text-emerald-400",
                isActive && "bg-cyan-500/20 text-cyan-400",
                !isComplete && !isActive && "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
              )}>
                {phase.weight}%
              </span>
            </div>
          )
        })}
      </div>

      {/* Todos section */}
      {task.todos && task.todos.length > 0 && (
        <div className="space-y-2 mt-4">
          <span className="text-sm font-medium">Todos</span>
          {task.todos.map((todo) => {
            const isComplete = todo.status === 'done'
            const isActive = todo.status === 'in_progress'

            return (
              <div
                key={todo.id}
                className={cn(
                  "flex items-start gap-2 p-2 rounded border text-sm",
                  isComplete && "bg-emerald-500/5 border-emerald-500/20 text-emerald-400",
                  isActive && "bg-cyan-500/5 border-cyan-500/20 text-cyan-400",
                  !isComplete && !isActive && "bg-[hsl(var(--background))] border-[hsl(var(--border))]"
                )}
              >
                {isComplete ? (
                  <Check className="w-4 h-4 flex-shrink-0 mt-0.5" />
                ) : isActive ? (
                  <Loader2 className="w-4 h-4 flex-shrink-0 mt-0.5 animate-spin" />
                ) : (
                  <Circle className="w-4 h-4 flex-shrink-0 mt-0.5 text-[hsl(var(--muted-foreground))]" />
                )}
                <span className="flex-1">{todo.content}</span>
                <span className="text-xs text-[hsl(var(--muted-foreground))]">
                  {todo.target_phase}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// Logs Tab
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
            "py-1.5 px-2.5 rounded flex items-start gap-2",
            log.level === 'error' && "bg-red-500/10 text-red-400",
            log.level === 'success' && "text-emerald-400",
            log.level === 'tool' && "text-cyan-400",
            log.level === 'info' && "text-[hsl(var(--muted-foreground))]"
          )}
        >
          <span className="text-[hsl(var(--muted-foreground))] flex-shrink-0">[{log.timestamp}]</span>
          {log.tool && <span className="text-violet-400 flex-shrink-0">[{log.tool}]</span>}
          <span className="break-all">{log.message}</span>
        </div>
      ))}
    </div>
  )
}
