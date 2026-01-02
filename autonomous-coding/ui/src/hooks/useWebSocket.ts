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

      ws.onopen = () => {
        console.log('[WS] Connected')
        setIsConnected(true)
        setConnectionError(null)
      }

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

      ws.onerror = (error) => {
        console.error('[WS] Error:', error)
        setConnectionError('WebSocket connection failed')
      }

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
        options.onInit?.(data)
        break
      case 'task:added':
        options.onTaskAdded?.(data)
        break
      case 'task:updated':
        options.onTaskUpdated?.(data)
        break
      case 'tasks:reordered':
        options.onTasksReordered?.(data)
        break
      case 'task:deleted':
        options.onTaskDeleted?.(data)
        break
      case 'task:progress':
        options.onTaskProgress?.(data)
        break
      case 'project:updated':
        options.onProjectUpdated?.(data)
        break
      case 'agent:started':
        options.onAgentStarted?.(data)
        break
      case 'agent:paused':
        options.onAgentPaused?.(data)
        break
      case 'agent:stopped':
        options.onAgentStopped?.(data)
        break
      case 'log:added':
        options.onLogAdded?.(data)
        break
      case 'logs:cleared':
        options.onLogsCleared?.()
        break
      case 'task:workflow_assigned':
        options.onTaskWorkflowAssigned?.(data)
        break
      case 'task:phase_started':
        options.onTaskPhaseStarted?.(data)
        break
      case 'task:phase_completed':
        options.onTaskPhaseCompleted?.(data)
        break
      case 'task:todo_added':
        options.onTaskTodoAdded?.(data)
        break
      case 'task:todo_updated':
        options.onTaskTodoUpdated?.(data)
        break
      case 'pong':
        // Heartbeat response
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
