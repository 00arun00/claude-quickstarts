/**
 * WebSocket hook for real-time updates from Task Server
 */

import { useEffect, useRef, useCallback, useState } from 'react'
import type { Task, Project, LogEntry, AgentState, ExecutionProgress, Workflow, Todo } from '../lib/api'

const WS_URL = 'ws://localhost:8080/ws'

interface WebSocketMessage {
  event: string
  data: any
}

interface InitData {
  tasks: Task[]
  project: Project | null
  agent_state: AgentState
  logs: LogEntry[]
  workflows: Workflow[]
}

interface TaskProgressData {
  task_id: string
  execution_progress: ExecutionProgress
}

interface TaskPhaseData {
  task_id: string
  phase_id: string
  status: string
  task: Task
}

interface TaskTodoData {
  task_id: string
  todo: Todo
}

interface TaskTodoUpdateData {
  task_id: string
  todo_id: string
  todo: Todo
}

interface UseWebSocketOptions {
  onInit?: (data: InitData) => void
  onTaskAdded?: (task: Task) => void
  onTaskUpdated?: (task: Task) => void
  onTasksReordered?: (data: { tasks: Task[] }) => void
  onTaskDeleted?: (data: { id: string }) => void
  onTaskProgress?: (data: TaskProgressData) => void
  onProjectUpdated?: (project: Project) => void
  onAgentStarted?: (data: { session_id: number; status: string }) => void
  onAgentPaused?: (data: { status: string }) => void
  onAgentStopped?: (data: { status: string }) => void
  onLogAdded?: (log: LogEntry) => void
  onLogsCleared?: () => void
  // Workflow events
  onTaskWorkflowAssigned?: (task: Task) => void
  onTaskPhaseStarted?: (data: TaskPhaseData) => void
  onTaskPhaseCompleted?: (data: TaskPhaseData) => void
  onTaskTodoAdded?: (data: TaskTodoData) => void
  onTaskTodoUpdated?: (data: TaskTodoUpdateData) => void
}

export function useWebSocket(options: UseWebSocketOptions = {}) {
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [isConnected, setIsConnected] = useState(false)
  const [connectionError, setConnectionError] = useState<string | null>(null)

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    try {
      const ws = new WebSocket(WS_URL)

      // Handler: Connection established successfully
      // Updates connection state and clears any previous errors
      ws.onopen = () => {
        console.log('[WS] Connected')
        setIsConnected(true)
        setConnectionError(null)
      }

      // Handler: Connection closed (network issue, server shutdown, or manual disconnect)
      // Automatically attempts to reconnect after 2 seconds to maintain real-time sync
      ws.onclose = () => {
        console.log('[WS] Disconnected')
        setIsConnected(false)
        wsRef.current = null

        // Auto-reconnect after 2 seconds
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log('[WS] Attempting reconnect...')
          connect()
        }, 2000)
      }

      // Handler: WebSocket error occurred (connection failure, network error, etc.)
      // Sets error state to notify user of connection issues
      ws.onerror = (error) => {
        console.error('[WS] Error:', error)
        setConnectionError('WebSocket connection failed')
      }

      // Handler: Message received from server
      // Parses JSON payload and routes to appropriate event handler via handleMessage
      ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data)
          handleMessage(message)
        } catch (e) {
          console.error('[WS] Failed to parse message:', e)
        }
      }

      wsRef.current = ws
    } catch (e) {
      console.error('[WS] Failed to connect:', e)
      setConnectionError('Failed to connect to server')
    }
  }, [])

  const handleMessage = useCallback((message: WebSocketMessage) => {
    const { event, data } = message

    switch (event) {
      case 'init':
        // Initial state sync when WebSocket connection is established
        // Contains tasks, project, agent state, logs, and workflows
        options.onInit?.(data)
        break
      case 'task:added':
        // Fired when a new task is created in the project
        // Contains the complete Task object with all properties
        options.onTaskAdded?.(data)
        break
      case 'task:updated':
        // Fired when any task property is modified (title, status, category, etc.)
        // Contains the updated Task object with all current values
        options.onTaskUpdated?.(data)
        break
      case 'tasks:reordered':
        // Fired when task order/priority is changed via drag-and-drop or reorder action
        // Contains the complete reordered tasks array with updated order indices
        options.onTasksReordered?.(data)
        break
      case 'task:deleted':
        // Fired when a task is permanently removed from the project
        // Contains only the task ID for efficient deletion from state
        options.onTaskDeleted?.(data)
        break
      case 'task:progress':
        // Fired during task execution to track real-time progress updates
        // Contains task_id and execution_progress with current phase/step info
        options.onTaskProgress?.(data)
        break
      case 'project:updated':
        // Fired when project metadata is modified (name, description, settings)
        // Contains the complete updated Project object
        options.onProjectUpdated?.(data)
        break
      case 'agent:started':
        // Fired when the autonomous agent begins executing tasks
        // Contains session_id for tracking and current agent status
        options.onAgentStarted?.(data)
        break
      case 'agent:paused':
        // Fired when agent execution is temporarily paused by user or system
        // Contains current agent status (typically 'paused')
        options.onAgentPaused?.(data)
        break
      case 'agent:stopped':
        // Fired when agent execution is fully stopped/terminated
        // Contains final agent status (typically 'idle' or 'stopped')
        options.onAgentStopped?.(data)
        break
      case 'log:added':
        // Fired when a new log entry is generated during task execution
        // Contains LogEntry with timestamp, level, message, and optional metadata
        options.onLogAdded?.(data)
        break
      case 'logs:cleared':
        // Fired when all logs are cleared from the system
        // No data payload - signals complete log history reset
        options.onLogsCleared?.()
        break
      case 'task:workflow_assigned':
        // Fired when a workflow template is assigned to a task
        // Contains the updated Task object with workflow_id and phases populated
        options.onTaskWorkflowAssigned?.(data)
        break
      case 'task:phase_started':
        // Fired when a specific workflow phase begins execution
        // Contains task_id, phase_id, status, and updated task state
        options.onTaskPhaseStarted?.(data)
        break
      case 'task:phase_completed':
        // Fired when a workflow phase finishes execution (success or failure)
        // Contains task_id, phase_id, final status, and updated task state
        options.onTaskPhaseCompleted?.(data)
        break
      case 'task:todo_added':
        // Fired when a new todo item is added to a task's checklist
        // Contains task_id and the complete Todo object
        options.onTaskTodoAdded?.(data)
        break
      case 'task:todo_updated':
        // Fired when a todo item is modified (status change, content edit)
        // Contains task_id, todo_id, and the updated Todo object
        options.onTaskTodoUpdated?.(data)
        break
      case 'pong':
        // Heartbeat response to keep connection alive
        // Acknowledges 'ping' messages sent by client
        break
      default:
        console.log('[WS] Unknown event:', event, data)
    }
  }, [options])

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current)
    }
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
  }, [])

  const send = useCallback((action: string, data: any = {}) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action, ...data }))
    }
  }, [])

  useEffect(() => {
    connect()
    return () => disconnect()
  }, [connect, disconnect])

  return {
    isConnected,
    connectionError,
    send,
    reconnect: connect,
  }
}
