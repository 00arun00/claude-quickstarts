/**
 * API Client for Task Server
 *
 * This is the single source of truth for all types.
 * Types use snake_case to match the Python backend API.
 */

const API_BASE = 'http://localhost:8080/api'

// Type aliases for stricter typing
export type TaskStatus = 'backlog' | 'planned' | 'in_progress' | 'ready_for_review' | 'done' | 'failed'
export type TaskCategory = 'functional' | 'style' | 'infra'
export type TaskPriority = 'urgent' | 'high' | 'normal' | 'low'
export type ProjectStatus = 'describing' | 'planning' | 'ready' | 'running' | 'paused' | 'completed'
export type AgentStatus = 'stopped' | 'running' | 'paused'
export type ExecutionPhase = 'idle' | 'planning' | 'coding' | 'testing' | 'complete' | 'failed'
export type TodoStatus = 'pending' | 'in_progress' | 'done' | 'skipped' | 'unknown'
export type PhaseStatus = 'pending' | 'in_progress' | 'done' | 'skipped'

export interface ExecutionProgress {
  phase: ExecutionPhase
  phase_progress: number  // 0-100 within current phase
  overall_progress: number  // 0-100 overall
  current_file?: string  // Current file being worked on
  message?: string  // Current activity description
  started_at?: string  // When execution started
  last_activity_at?: string  // For stuck detection
  current_step_index?: number  // DEPRECATED: Use todos instead
  error_summary?: string  // Brief error description if failed
}

// Workflow Types
export interface Todo {
  id: string
  content: string
  status: TodoStatus
  source_phase: string
  target_phase: string
  created_at: string
  started_at?: string
  completed_at?: string
  output?: string
}

export interface Phase {
  id: string
  name: string
  description: string
  weight: number
  estimated_minutes: number
  inputs: string[]
  outputs: string[]
  creates_todos_for?: string
  agent_prompt: string
  success_criteria: string[]
}

export interface Workflow {
  id: string
  name: string
  description: string
  phases: Phase[]
  estimated_minutes: number
  tags: string[]
  model?: string
}

export interface TaskContext {
  enhanced_description?: string
  relevant_files: string[]
  verification_results?: string
  issues_found: string[]
  extra: Record<string, unknown>
}

export interface Task {
  id: string
  title?: string  // Optional for backward compatibility with legacy tasks
  description: string
  category: TaskCategory
  steps: string[]  // Computed from todos (read-only)
  status: TaskStatus
  priority: TaskPriority
  order: number
  source: string
  created_at: string
  completed_at?: string
  session_id?: number
  execution_progress?: ExecutionProgress
  // Workflow fields
  workflow_id?: string
  current_phase_id?: string
  phase_status?: Record<string, PhaseStatus>
  context?: TaskContext
  todos?: Todo[]  // Source of truth for steps (optional, defaults to [])
}

export interface Project {
  id: string
  name: string
  description: string
  tech_stack: { frontend: string; backend: string }
  spec?: string
  status: ProjectStatus
  current_session: number
  created_at: string
}

export interface LogEntry {
  timestamp: string
  message: string
  level: 'info' | 'tool' | 'error' | 'success'
  tool?: string
  source: string
  task_id?: string  // Associate log with specific task
}

export interface AgentState {
  status: AgentStatus
  current_task_id?: string
  session_id: number
}

// Tasks
/**
 * Fetches all tasks from the server.
 *
 * @returns A promise that resolves to an array of tasks
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const tasks = await fetchTasks();
 * console.log(tasks.length);
 * ```
 */
export async function fetchTasks(): Promise<Task[]> {
  const res = await fetch(`${API_BASE}/tasks`)
  if (!res.ok) throw new Error('Failed to fetch tasks')
  return res.json()
}

/**
 * Creates a new task on the server.
 *
 * @param task - Partial task object containing at minimum the description and category
 * @returns A promise that resolves to the newly created task with a generated ID
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const newTask = await createTask({
 *   title: 'Implement user authentication',
 *   description: 'Add JWT-based auth with login/logout flows',
 *   category: 'functional',
 *   priority: 'high'
 * });
 * ```
 */
export async function createTask(task: Partial<Task>): Promise<Task> {
  console.log('[API] createTask payload:', task)
  const res = await fetch(`${API_BASE}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(task),
  })
  if (!res.ok) {
    const errorText = await res.text()
    console.error('[API] createTask error:', res.status, errorText)
    let detail = `Server returned ${res.status}`
    try {
      const errorData = JSON.parse(errorText)
      detail = errorData.detail || detail
    } catch {}
    throw new Error(`Failed to create task: ${detail}`)
  }
  return res.json()
}

/**
 * Updates an existing task with new values.
 *
 * @param id - The unique identifier of the task to update
 * @param update - Partial task object containing the fields to update
 * @returns A promise that resolves to the updated task
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const updatedTask = await updateTask('task-123', {
 *   status: 'in_progress',
 *   priority: 'urgent'
 * });
 * ```
 */
export async function updateTask(id: string, update: Partial<Task>): Promise<Task> {
  const res = await fetch(`${API_BASE}/tasks/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(update),
  })
  if (!res.ok) throw new Error('Failed to update task')
  return res.json()
}

/**
 * Deletes a task from the server.
 *
 * @param id - The unique identifier of the task to delete
 * @returns A promise that resolves when the task is deleted
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * await deleteTask('task-123');
 * ```
 */
export async function deleteTask(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/tasks/${id}`, { method: 'DELETE' })
  if (!res.ok) throw new Error('Failed to delete task')
}

/**
 * Reorders a task to a new position within its status column.
 *
 * @param taskId - The unique identifier of the task to reorder
 * @param newOrder - The new order/position for the task (0-based index)
 * @param status - The status column where the task should be placed
 * @returns A promise that resolves to the reordered task
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const reorderedTask = await reorderTask('task-123', 2, 'in_progress');
 * ```
 */
export async function reorderTask(taskId: string, newOrder: number, status: string): Promise<Task> {
  const res = await fetch(`${API_BASE}/tasks/reorder`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task_id: taskId, new_order: newOrder, status }),
  })
  if (!res.ok) throw new Error('Failed to reorder task')
  return res.json()
}

// Project
/**
 * Fetches the current project from the server.
 *
 * @returns A promise that resolves to the project object, or null if no project exists
 * @throws {Error} If the request fails (excluding 404 which returns null)
 *
 * @example
 * ```typescript
 * const project = await fetchProject();
 * if (project) {
 *   console.log(`Current project: ${project.name}`);
 * }
 * ```
 */
export async function fetchProject(): Promise<Project | null> {
  const res = await fetch(`${API_BASE}/project`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error('Failed to fetch project')
  return res.json()
}

/**
 * Creates a new project on the server.
 *
 * @param project - Partial project object containing at minimum the name and description
 * @returns A promise that resolves to the newly created project
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const newProject = await createProject({
 *   name: 'My Web App',
 *   description: 'A modern web application',
 *   tech_stack: { frontend: 'React', backend: 'Node.js' }
 * });
 * ```
 */
export async function createProject(project: Partial<Project>): Promise<Project> {
  const res = await fetch(`${API_BASE}/project`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(project),
  })
  if (!res.ok) throw new Error('Failed to create project')
  return res.json()
}

// Agent Control
/**
 * Retrieves the current state of the agent.
 *
 * @returns A promise that resolves to the agent state including status, current task, and session ID
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const state = await getAgentState();
 * console.log(`Agent is ${state.status}`);
 * ```
 */
export async function getAgentState(): Promise<AgentState> {
  const res = await fetch(`${API_BASE}/agent/state`)
  if (!res.ok) throw new Error('Failed to get agent state')
  return res.json()
}

/**
 * Configures the agent with a project directory and model.
 *
 * @param projectDir - The absolute path to the project directory
 * @param model - The AI model to use (default: 'sonnet'). Options: 'sonnet', 'opus', 'haiku'
 * @returns A promise that resolves to configuration confirmation
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const config = await configureAgent('/path/to/project', 'sonnet');
 * console.log(`Configured: ${config.configured}`);
 * ```
 */
export async function configureAgent(projectDir: string, model = 'sonnet'): Promise<{ configured: boolean; project_dir: string; model: string }> {
  const res = await fetch(`${API_BASE}/agent/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project_dir: projectDir, model }),
  })
  if (!res.ok) throw new Error('Failed to configure agent')
  return res.json()
}

/**
 * Starts the agent to begin executing tasks.
 *
 * @returns A promise that resolves to the updated agent state
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const state = await startAgent();
 * console.log(`Agent started, status: ${state.status}`);
 * ```
 */
export async function startAgent(): Promise<AgentState> {
  const res = await fetch(`${API_BASE}/agent/start`, { method: 'POST' })
  if (!res.ok) throw new Error('Failed to start agent')
  return res.json()
}

/**
 * Pauses the agent's execution. The agent can be resumed later.
 *
 * @returns A promise that resolves to the updated agent state
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const state = await pauseAgent();
 * console.log(`Agent paused, status: ${state.status}`);
 * ```
 */
export async function pauseAgent(): Promise<AgentState> {
  const res = await fetch(`${API_BASE}/agent/pause`, { method: 'POST' })
  if (!res.ok) throw new Error('Failed to pause agent')
  return res.json()
}

/**
 * Stops the agent's execution completely. This terminates the current session.
 *
 * @returns A promise that resolves to the updated agent state
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const state = await stopAgent();
 * console.log(`Agent stopped, status: ${state.status}`);
 * ```
 */
export async function stopAgent(): Promise<AgentState> {
  const res = await fetch(`${API_BASE}/agent/stop`, { method: 'POST' })
  if (!res.ok) throw new Error('Failed to stop agent')
  return res.json()
}

// Logs
/**
 * Fetches recent log entries from the server.
 *
 * @param limit - Maximum number of log entries to retrieve (default: 100)
 * @returns A promise that resolves to an array of log entries
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const logs = await fetchLogs(50);
 * logs.forEach(log => console.log(`[${log.level}] ${log.message}`));
 * ```
 */
export async function fetchLogs(limit = 100): Promise<LogEntry[]> {
  const res = await fetch(`${API_BASE}/logs?limit=${limit}`)
  if (!res.ok) throw new Error('Failed to fetch logs')
  return res.json()
}

/**
 * Adds a new log entry to the server.
 *
 * @param log - Partial log entry object containing message, level, and optional metadata
 * @returns A promise that resolves to the created log entry with timestamp
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const logEntry = await addLog({
 *   message: 'Task completed successfully',
 *   level: 'success',
 *   source: 'ui',
 *   task_id: 'task-123'
 * });
 * ```
 */
export async function addLog(log: Partial<LogEntry>): Promise<LogEntry> {
  const res = await fetch(`${API_BASE}/logs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(log),
  })
  if (!res.ok) throw new Error('Failed to add log')
  return res.json()
}

/**
 * Clears all log entries from the server.
 *
 * @returns A promise that resolves when logs are cleared
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * await clearLogs();
 * console.log('All logs cleared');
 * ```
 */
export async function clearLogs(): Promise<void> {
  const res = await fetch(`${API_BASE}/logs`, { method: 'DELETE' })
  if (!res.ok) throw new Error('Failed to clear logs')
}

// Planning
/**
 * Generates a list of tasks from a natural language prompt using AI.
 *
 * @param prompt - Natural language description of what needs to be done
 * @param category - The category for generated tasks (default: 'functional')
 * @param priority - The priority level for generated tasks (default: 'normal')
 * @returns A promise that resolves to an object containing the generated tasks
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const result = await planTasks(
 *   'Add user authentication with JWT',
 *   'functional',
 *   'high'
 * );
 * console.log(`Generated ${result.tasks.length} tasks`);
 * ```
 */
export async function planTasks(prompt: string, category: TaskCategory = 'functional', priority: TaskPriority = 'normal'): Promise<{ tasks: Task[] }> {
  const res = await fetch(`${API_BASE}/agent/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, category, priority }),
  })
  if (!res.ok) throw new Error('Failed to generate tasks from prompt')
  return res.json()
}

// Task Recovery
/**
 * Recovers a failed task and optionally restarts it automatically.
 *
 * @param id - The unique identifier of the task to recover
 * @param autoRestart - Whether to automatically restart the task after recovery (default: false)
 * @returns A promise that resolves to recovery status and the updated task
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const result = await recoverTask('task-123', true);
 * if (result.recovered) {
 *   console.log('Task recovered and restarted');
 * }
 * ```
 */
export async function recoverTask(id: string, autoRestart = false): Promise<{ recovered: boolean; task: Task }> {
  const res = await fetch(`${API_BASE}/tasks/${id}/recover`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ auto_restart: autoRestart }),
  })
  if (!res.ok) throw new Error('Failed to recover task')
  return res.json()
}

// Workflows
/**
 * Fetches all available workflows from the server.
 *
 * @returns A promise that resolves to an array of workflow definitions
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const workflows = await fetchWorkflows();
 * workflows.forEach(wf => console.log(`${wf.name}: ${wf.description}`));
 * ```
 */
export async function fetchWorkflows(): Promise<Workflow[]> {
  const res = await fetch(`${API_BASE}/workflows`)
  if (!res.ok) throw new Error('Failed to fetch workflows')
  return res.json()
}

/**
 * Fetches a specific workflow by its ID.
 *
 * @param workflowId - The unique identifier of the workflow
 * @returns A promise that resolves to the workflow definition
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const workflow = await fetchWorkflow('feature-implementation');
 * console.log(`Workflow has ${workflow.phases.length} phases`);
 * ```
 */
export async function fetchWorkflow(workflowId: string): Promise<Workflow> {
  const res = await fetch(`${API_BASE}/workflows/${workflowId}`)
  if (!res.ok) throw new Error('Failed to fetch workflow')
  return res.json()
}

/**
 * Assigns a workflow to a task, enabling phased execution.
 *
 * @param taskId - The unique identifier of the task
 * @param workflowId - The unique identifier of the workflow to assign
 * @returns A promise that resolves to the updated task with workflow assigned
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const task = await assignWorkflow('task-123', 'feature-implementation');
 * console.log(`Assigned workflow: ${task.workflow_id}`);
 * ```
 */
export async function assignWorkflow(taskId: string, workflowId: string): Promise<Task> {
  const res = await fetch(`${API_BASE}/tasks/${taskId}/workflow/${workflowId}`, {
    method: 'POST',
  })
  if (!res.ok) throw new Error('Failed to assign workflow')
  return res.json()
}

/**
 * Starts a specific phase of a task's workflow.
 *
 * @param taskId - The unique identifier of the task
 * @param phaseId - The unique identifier of the phase to start
 * @returns A promise that resolves to the updated task
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const task = await startPhase('task-123', 'design');
 * console.log(`Current phase: ${task.current_phase_id}`);
 * ```
 */
export async function startPhase(taskId: string, phaseId: string): Promise<Task> {
  const res = await fetch(`${API_BASE}/tasks/${taskId}/phase/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phase_id: phaseId }),
  })
  if (!res.ok) throw new Error('Failed to start phase')
  return res.json()
}

/**
 * Marks a specific phase of a task's workflow as complete.
 *
 * @param taskId - The unique identifier of the task
 * @param phaseId - The unique identifier of the phase to complete
 * @param outputs - Optional outputs/results from the completed phase
 * @returns A promise that resolves to the updated task
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const task = await completePhase('task-123', 'design', {
 *   designDoc: 'path/to/design.md'
 * });
 * ```
 */
export async function completePhase(taskId: string, phaseId: string, outputs?: Record<string, unknown>): Promise<Task> {
  const res = await fetch(`${API_BASE}/tasks/${taskId}/phase/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phase_id: phaseId, outputs }),
  })
  if (!res.ok) throw new Error('Failed to complete phase')
  return res.json()
}

// Todos
/**
 * Fetches all todos (sub-tasks) for a specific task.
 *
 * @param taskId - The unique identifier of the parent task
 * @returns A promise that resolves to an array of todos
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const todos = await fetchTodos('task-123');
 * console.log(`Task has ${todos.length} todos`);
 * ```
 */
export async function fetchTodos(taskId: string): Promise<Todo[]> {
  const res = await fetch(`${API_BASE}/tasks/${taskId}/todos`)
  if (!res.ok) throw new Error('Failed to fetch todos')
  return res.json()
}

/**
 * Adds a new todo (sub-task) to a task.
 *
 * @param taskId - The unique identifier of the parent task
 * @param todo - Todo object containing content and phase information
 * @returns A promise that resolves to the created todo with generated ID
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const newTodo = await addTodo('task-123', {
 *   content: 'Write unit tests',
 *   source_phase: 'implementation',
 *   target_phase: 'testing'
 * });
 * ```
 */
export async function addTodo(taskId: string, todo: { content: string; source_phase: string; target_phase: string }): Promise<Todo> {
  const res = await fetch(`${API_BASE}/tasks/${taskId}/todos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(todo),
  })
  if (!res.ok) throw new Error('Failed to add todo')
  return res.json()
}

/**
 * Updates an existing todo (sub-task) with new values.
 *
 * @param taskId - The unique identifier of the parent task
 * @param todoId - The unique identifier of the todo to update
 * @param update - Partial todo object containing the fields to update
 * @returns A promise that resolves to the updated todo
 * @throws {Error} If the request fails or server responds with an error
 *
 * @example
 * ```typescript
 * const updatedTodo = await updateTodo('task-123', 'todo-456', {
 *   status: 'done',
 *   output: 'All tests passing'
 * });
 * ```
 */
export async function updateTodo(taskId: string, todoId: string, update: Partial<Todo>): Promise<Todo> {
  const res = await fetch(`${API_BASE}/tasks/${taskId}/todos/${todoId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(update),
  })
  if (!res.ok) throw new Error('Failed to update todo')
  return res.json()
}
