import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, FileCode, ListChecks, Check, RefreshCw, Plus, ChevronRight, Hash, Layers } from 'lucide-react'
import { useProjectStore } from '../stores/projectStore'
import { cn } from '../lib/utils'
import type { Task } from '../lib/api'

const MOCK_SPEC = `# Task Management App

## Overview
A modern kanban-style task management application with drag-and-drop functionality, user authentication, and real-time collaboration features.

## Tech Stack
- **Frontend**: React + Vite with TypeScript
- **Backend**: Node.js + Express
- **Database**: SQLite with better-sqlite3
- **Styling**: Tailwind CSS

## Core Features

### Authentication
- User registration and login
- Session management with JWT
- Password reset functionality

### Kanban Board
- Multiple boards per user
- Drag-and-drop task management
- Custom columns (configurable)
- Task labels and priorities

### Collaboration
- Real-time updates via WebSocket
- Team workspaces
- Activity feed

### UI/UX
- Responsive design
- Dark mode support
- Keyboard shortcuts
`

const MOCK_TASKS: Task[] = [
  { id: '1', description: 'User can sign up with email and password', category: 'functional', steps: ['Navigate to signup page', 'Fill in email and password', 'Click submit', 'Verify account created'], status: 'backlog', priority: 0, order: 0, source: 'planner', created_at: new Date().toISOString() },
  { id: '2', description: 'User can log in with credentials', category: 'functional', steps: ['Navigate to login page', 'Enter credentials', 'Click login', 'Verify redirected to dashboard'], status: 'backlog', priority: 0, order: 1, source: 'planner', created_at: new Date().toISOString() },
  { id: '3', description: 'User can create a new board', category: 'functional', steps: ['Click new board button', 'Enter board name', 'Confirm creation', 'Verify board appears'], status: 'backlog', priority: 1, order: 2, source: 'planner', created_at: new Date().toISOString() },
  { id: '4', description: 'User can add a task to a column', category: 'functional', steps: ['Open board', 'Click add task', 'Enter task details', 'Verify task appears in column'], status: 'backlog', priority: 1, order: 3, source: 'planner', created_at: new Date().toISOString() },
  { id: '5', description: 'User can drag task between columns', category: 'functional', steps: ['Open board with tasks', 'Drag task from one column', 'Drop in another column', 'Verify task moved'], status: 'backlog', priority: 1, order: 4, source: 'planner', created_at: new Date().toISOString() },
  { id: '6', description: 'User can edit task inline', category: 'functional', steps: ['Click on task', 'Edit title or description', 'Save changes', 'Verify changes persisted'], status: 'backlog', priority: 2, order: 5, source: 'planner', created_at: new Date().toISOString() },
  { id: '7', description: 'User can delete a task', category: 'functional', steps: ['Click task menu', 'Select delete', 'Confirm deletion', 'Verify task removed'], status: 'backlog', priority: 2, order: 6, source: 'planner', created_at: new Date().toISOString() },
  { id: '8', description: 'App displays in dark mode when toggled', category: 'style', steps: ['Open settings', 'Toggle dark mode', 'Verify all components use dark theme'], status: 'backlog', priority: 3, order: 7, source: 'planner', created_at: new Date().toISOString() },
  { id: '9', description: 'Board is responsive on mobile', category: 'style', steps: ['Open board on mobile viewport', 'Verify columns stack or scroll', 'Verify touch interactions work'], status: 'backlog', priority: 3, order: 8, source: 'planner', created_at: new Date().toISOString() },
  { id: '10', description: 'User can assign labels to tasks', category: 'functional', steps: ['Click on task', 'Open label selector', 'Choose label', 'Verify label displayed'], status: 'backlog', priority: 2, order: 9, source: 'planner', created_at: new Date().toISOString() },
]

const categoryStyles = {
  functional: { bg: 'bg-cyan-500/10', text: 'text-cyan-400', border: 'border-cyan-500/30' },
  style: { bg: 'bg-violet-500/10', text: 'text-violet-400', border: 'border-violet-500/30' },
  infra: { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30' },
}

export function PlanReviewScreen() {
  const navigate = useNavigate()
  const project = useProjectStore((s) => s.project)
  const setProject = useProjectStore((s) => s.setProject)

  const [tasks, setTasks] = useState<Task[]>(MOCK_TASKS)
  const [isRegenerating, setIsRegenerating] = useState(false)
  const [expandedTask, setExpandedTask] = useState<string | null>(null)

  const handleApprove = () => {
    if (project) {
      setProject({ ...project, status: 'ready' })
    }
    navigate('/execute')
  }

  const handleRegenerate = async () => {
    setIsRegenerating(true)
    await new Promise((r) => setTimeout(r, 2000))
    setIsRegenerating(false)
  }

  const handleAddTask = () => {
    const newTask: Task = {
      id: crypto.randomUUID(),
      description: 'New task - click to edit',
      category: 'functional',
      steps: ['Step 1', 'Step 2'],
      status: 'backlog',
      priority: 2,
      order: tasks.length,
      source: 'user',
      created_at: new Date().toISOString(),
    }
    setTasks([...tasks, newTask])
  }

  const priorityTasks = tasks.filter((t) => t.priority <= 1).length
  const regularTasks = tasks.filter((t) => t.priority > 1).length

  return (
    <div className="min-h-screen flex flex-col bg-grid">
      {/* Header */}
      <header className="border-b border-[hsl(var(--border))] bg-[hsl(var(--card))]/80 backdrop-blur-sm px-6 py-4 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/')}
              className="p-2.5 hover:bg-[hsl(var(--muted))] rounded-lg transition-all group"
            >
              <ArrowLeft className="w-5 h-5 group-hover:text-[hsl(var(--primary))] transition-colors" />
            </button>
            <div>
              <h1 className="text-xl font-display">{project?.name || 'New Project'}</h1>
              <div className="flex items-center gap-3 text-sm text-[hsl(var(--muted-foreground))]">
                <span className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full bg-[hsl(var(--primary))] animate-pulse" />
                  Plan Review
                </span>
                <span className="text-[hsl(var(--border))]">|</span>
                <span>{tasks.length} tasks generated</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleRegenerate}
              disabled={isRegenerating}
              className={cn(
                "btn-secondary px-4 py-2.5 rounded-lg flex items-center gap-2 text-sm",
                isRegenerating && "opacity-50 cursor-not-allowed"
              )}
            >
              <RefreshCw className={cn("w-4 h-4", isRegenerating && "animate-spin")} />
              Regenerate
            </button>
            <button
              onClick={handleApprove}
              className="btn-primary px-6 py-2.5 rounded-lg flex items-center gap-2 text-sm"
            >
              <Check className="w-4 h-4" />
              Approve & Execute
            </button>
          </div>
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 max-w-7xl mx-auto w-full p-6">
        <div className="grid grid-cols-5 gap-6 h-[calc(100vh-120px)]">
          {/* Spec Panel - 2 columns */}
          <div className="col-span-2 flex flex-col card rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[hsl(var(--border))] flex items-center gap-3 bg-[hsl(var(--muted))]/50">
              <FileCode className="w-4 h-4 text-[hsl(var(--primary))]" />
              <span className="font-medium text-sm">Generated Specification</span>
            </div>
            <div className="flex-1 overflow-auto p-5">
              <div className="prose prose-invert prose-sm max-w-none">
                <pre className="text-sm whitespace-pre-wrap font-mono leading-relaxed text-[hsl(var(--muted-foreground))]">
                  {MOCK_SPEC}
                </pre>
              </div>
            </div>
          </div>

          {/* Tasks Panel - 3 columns */}
          <div className="col-span-3 flex flex-col card rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[hsl(var(--border))] flex items-center justify-between bg-[hsl(var(--muted))]/50">
              <div className="flex items-center gap-3">
                <ListChecks className="w-4 h-4 text-[hsl(var(--primary))]" />
                <span className="font-medium text-sm">Task Breakdown</span>
                <div className="flex items-center gap-2 ml-2">
                  <span className="text-xs px-2 py-0.5 rounded bg-red-500/20 text-red-400 border border-red-500/30">
                    {priorityTasks} priority
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]">
                    {regularTasks} regular
                  </span>
                </div>
              </div>
              <button
                onClick={handleAddTask}
                className="p-2 hover:bg-[hsl(var(--background))] rounded-lg transition-colors group"
              >
                <Plus className="w-4 h-4 group-hover:text-[hsl(var(--primary))]" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-3">
              <div className="space-y-2">
                {tasks.map((task, index) => {
                  const styles = categoryStyles[task.category as keyof typeof categoryStyles] || categoryStyles.functional
                  const isExpanded = expandedTask === task.id

                  return (
                    <div
                      key={task.id}
                      className={cn(
                        "rounded-lg border transition-all cursor-pointer group",
                        "bg-[hsl(var(--background))] hover:border-[hsl(var(--primary))]/50",
                        isExpanded && "border-[hsl(var(--primary))]/50 shadow-lg shadow-[hsl(var(--primary))]/5"
                      )}
                      onClick={() => setExpandedTask(isExpanded ? null : task.id)}
                    >
                      <div className="p-3 flex items-start gap-3">
                        <div className="flex items-center gap-2 pt-0.5">
                          <span className="font-mono text-xs text-[hsl(var(--muted-foreground))] w-6">
                            <Hash className="w-3 h-3 inline-block opacity-50" />{index + 1}
                          </span>
                          <ChevronRight className={cn(
                            "w-4 h-4 text-[hsl(var(--muted-foreground))] transition-transform",
                            isExpanded && "rotate-90"
                          )} />
                        </div>

                        <div className="flex-1 min-w-0">
                          <p className="text-sm leading-relaxed">{task.description}</p>

                          <div className="flex items-center gap-2 mt-2">
                            <span className={cn(
                              "text-xs px-2 py-0.5 rounded border",
                              styles.bg, styles.text, styles.border
                            )}>
                              {task.category}
                            </span>

                            {task.priority <= 1 && (
                              <span className="text-xs px-2 py-0.5 rounded bg-red-500/20 text-red-400 border border-red-500/30">
                                P{task.priority}
                              </span>
                            )}

                            <span className="text-xs text-[hsl(var(--muted-foreground))] flex items-center gap-1">
                              <Layers className="w-3 h-3" />
                              {task.steps.length} steps
                            </span>
                          </div>

                          {/* Expanded Steps */}
                          {isExpanded && (
                            <div className="mt-4 pt-3 border-t border-[hsl(var(--border))]">
                              <p className="text-xs uppercase tracking-wider text-[hsl(var(--muted-foreground))] mb-2">
                                Verification Steps
                              </p>
                              <ol className="space-y-1.5">
                                {task.steps.map((step, i) => (
                                  <li key={i} className="flex items-start gap-2 text-sm text-[hsl(var(--muted-foreground))]">
                                    <span className="font-mono text-xs text-[hsl(var(--primary))] mt-0.5">{i + 1}.</span>
                                    {step}
                                  </li>
                                ))}
                              </ol>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
