import { create } from 'zustand'
import type { Task, Project, LogEntry, AgentState, ExecutionProgress, Workflow, Todo } from '../lib/api'

interface AppStore {
  // Data
  project: Project | null
  tasks: Task[]
  logs: LogEntry[]
  agentState: AgentState
  workflows: Workflow[]

  // Connection
  isConnected: boolean
  connectionError: string | null

  // Actions - Project
  setProject: (project: Project | null) => void

  // Actions - Tasks
  setTasks: (tasks: Task[]) => void
  addTask: (task: Task) => void
  updateTask: (task: Task) => void
  updateTasks: (tasks: Task[]) => void
  updateTaskProgress: (taskId: string, progress: ExecutionProgress) => void
  removeTask: (taskId: string) => void

  // Actions - Workflows
  setWorkflows: (workflows: Workflow[]) => void
  getWorkflow: (workflowId: string) => Workflow | undefined

  // Actions - Todos
  updateTaskTodos: (taskId: string, todos: Todo[]) => void
  addTaskTodo: (taskId: string, todo: Todo) => void
  updateTaskTodo: (taskId: string, todoId: string, update: Partial<Todo>) => void

  // Actions - Logs
  setLogs: (logs: LogEntry[]) => void
  addLog: (log: LogEntry) => void
  clearLogs: () => void

  // Actions - Agent
  setAgentState: (state: AgentState) => void

  // Actions - Connection
  setConnected: (connected: boolean) => void
  setConnectionError: (error: string | null) => void

  // Bulk init from WebSocket
  initFromServer: (data: {
    tasks: Task[]
    project: Project | null
    agent_state: AgentState
    logs: LogEntry[]
    workflows: Workflow[]
  }) => void
}

export const useAppStore = create<AppStore>((set, get) => ({
  // Initial state
  project: null,
  tasks: [],
  logs: [],
  agentState: { status: 'stopped', session_id: 0 },
  workflows: [],
  isConnected: false,
  connectionError: null,

  // Project
  setProject: (project) => set({ project }),

  // Tasks
  setTasks: (tasks) => set({ tasks }),

  addTask: (task) => set((state) => {
    // Prevent duplicate tasks - check if task with this ID already exists
    const exists = state.tasks.some(t => t.id === task.id)
    if (exists) {
      console.warn('[Store] Task already exists, skipping duplicate:', task.id)
      return state
    }
    return {
      tasks: [...state.tasks, task]
    }
  }),

  updateTask: (updatedTask) => set((state) => ({
    tasks: state.tasks.map(t => t.id === updatedTask.id ? updatedTask : t)
  })),

  updateTasks: (updatedTasks) => set((state) => {
    const updatedIds = new Set(updatedTasks.map(t => t.id))
    return {
      tasks: state.tasks.map(t => {
        if (updatedIds.has(t.id)) {
          return updatedTasks.find(ut => ut.id === t.id)!
        }
        return t
      })
    }
  }),

  updateTaskProgress: (taskId, progress) => set((state) => ({
    tasks: state.tasks.map(t =>
      t.id === taskId
        ? { ...t, execution_progress: progress }
        : t
    )
  })),

  removeTask: (taskId) => set((state) => ({
    tasks: state.tasks.filter(t => t.id !== taskId)
  })),

  // Workflows
  setWorkflows: (workflows) => set({ workflows }),

  getWorkflow: (workflowId) => get().workflows.find(w => w.id === workflowId),

  // Todos
  updateTaskTodos: (taskId, todos) => set((state) => ({
    tasks: state.tasks.map(t =>
      t.id === taskId ? { ...t, todos } : t
    )
  })),

  addTaskTodo: (taskId, todo) => set((state) => ({
    tasks: state.tasks.map(t =>
      t.id === taskId
        ? { ...t, todos: [...(t.todos || []), todo] }
        : t
    )
  })),

  updateTaskTodo: (taskId, todoId, update) => set((state) => ({
    tasks: state.tasks.map(t =>
      t.id === taskId
        ? {
            ...t,
            todos: (t.todos || []).map(todo =>
              todo.id === todoId ? { ...todo, ...update } : todo
            )
          }
        : t
    )
  })),

  // Logs
  setLogs: (logs) => set({ logs }),

  addLog: (log) => set((state) => ({
    logs: [...state.logs.slice(-499), log]  // Keep last 500
  })),

  clearLogs: () => set({ logs: [] }),

  // Agent
  setAgentState: (agentState) => set({ agentState }),

  // Connection
  setConnected: (isConnected) => set({ isConnected }),
  setConnectionError: (connectionError) => set({ connectionError }),

  // Bulk init
  initFromServer: (data) => set({
    tasks: data.tasks,
    project: data.project,
    agentState: data.agent_state,
    logs: data.logs,
    workflows: data.workflows || [],
  }),
}))

// Legacy export for compatibility
export const useProjectStore = useAppStore
