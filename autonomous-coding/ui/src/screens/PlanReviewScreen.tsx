import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, FileText, ListChecks, Check, RefreshCw, Plus, ChevronRight, Hash, Layers } from 'lucide-react'
import { useProjectStore } from '../stores/projectStore'
import { cn } from '../lib/utils'
import { getPriorityConfig } from '../components/PrioritySelector'
import { CategoryBadge } from '../components/CategorySelector'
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
  { id: '1', title: 'User can sign up with email and password', description: '', category: 'functional', steps: ['Navigate to signup page', 'Fill in email and password', 'Click submit', 'Verify account created'], status: 'backlog', priority: 'urgent', order: 0, source: 'planner', created_at: new Date().toISOString() },
  { id: '2', title: 'User can log in with credentials', description: '', category: 'functional', steps: ['Navigate to login page', 'Enter credentials', 'Click login', 'Verify redirected to dashboard'], status: 'backlog', priority: 'urgent', order: 1, source: 'planner', created_at: new Date().toISOString() },
  { id: '3', title: 'User can create a new board', description: '', category: 'functional', steps: ['Click new board button', 'Enter board name', 'Confirm creation', 'Verify board appears'], status: 'backlog', priority: 'high', order: 2, source: 'planner', created_at: new Date().toISOString() },
  { id: '4', title: 'User can add a task to a column', description: '', category: 'functional', steps: ['Open board', 'Click add task', 'Enter task details', 'Verify task appears in column'], status: 'backlog', priority: 'high', order: 3, source: 'planner', created_at: new Date().toISOString() },
  { id: '5', title: 'User can drag task between columns', description: '', category: 'functional', steps: ['Open board with tasks', 'Drag task from one column', 'Drop in another column', 'Verify task moved'], status: 'backlog', priority: 'high', order: 4, source: 'planner', created_at: new Date().toISOString() },
  { id: '6', title: 'User can edit task inline', description: '', category: 'functional', steps: ['Click on task', 'Edit title or description', 'Save changes', 'Verify changes persisted'], status: 'backlog', priority: 'normal', order: 5, source: 'planner', created_at: new Date().toISOString() },
  { id: '7', title: 'User can delete a task', description: '', category: 'functional', steps: ['Click task menu', 'Select delete', 'Confirm deletion', 'Verify task removed'], status: 'backlog', priority: 'normal', order: 6, source: 'planner', created_at: new Date().toISOString() },
  { id: '8', title: 'App displays in dark mode when toggled', description: '', category: 'style', steps: ['Open settings', 'Toggle dark mode', 'Verify all components use dark theme'], status: 'backlog', priority: 'low', order: 7, source: 'planner', created_at: new Date().toISOString() },
  { id: '9', title: 'Board is responsive on mobile', description: '', category: 'style', steps: ['Open board on mobile viewport', 'Verify columns stack or scroll', 'Verify touch interactions work'], status: 'backlog', priority: 'low', order: 8, source: 'planner', created_at: new Date().toISOString() },
  { id: '10', title: 'User can assign labels to tasks', description: '', category: 'functional', steps: ['Click on task', 'Open label selector', 'Choose label', 'Verify label displayed'], status: 'backlog', priority: 'normal', order: 9, source: 'planner', created_at: new Date().toISOString() },
]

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
      title: 'New task - click to edit',
      description: '',
      category: 'functional',
      steps: ['Step 1', 'Step 2'],
      status: 'backlog',
      priority: 'normal',
      order: tasks.length,
      source: 'user',
      created_at: new Date().toISOString(),
    }
    setTasks([...tasks, newTask])
  }

  const priorityTasks = tasks.filter((t) => t.priority === 'urgent' || t.priority === 'high').length
  const regularTasks = tasks.filter((t) => t.priority === 'normal' || t.priority === 'low').length

  return (
    <div className="min-h-screen flex flex-col bg-[hsl(var(--background))]">
      {/* Header */}
      <header className="border-b border-[hsl(var(--border))] bg-[hsl(var(--card))] px-6 py-4 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/')}
              className="p-2 hover:bg-[hsl(var(--muted))] rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg font-display">{project?.name || 'New Project'}</h1>
              <div className="flex items-center gap-3 text-sm text-[hsl(var(--muted-foreground))]">
                <span className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-[hsl(var(--primary))]" />
                  Plan Review
                </span>
                <span className="text-[hsl(var(--border))]">|</span>
                <span>{tasks.length} tasks</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleRegenerate}
              disabled={isRegenerating}
              className={cn(
                "btn-secondary px-4 py-2 rounded-lg flex items-center gap-2 text-sm",
                isRegenerating && "opacity-50 cursor-not-allowed"
              )}
            >
              <RefreshCw className={cn("w-4 h-4", isRegenerating && "animate-spin")} />
              Regenerate
            </button>
            <button
              onClick={handleApprove}
              className="btn-primary px-5 py-2 rounded-lg flex items-center gap-2 text-sm"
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
          <div className="col-span-2 flex flex-col card overflow-hidden">
            <div className="px-4 py-3 border-b border-[hsl(var(--border))] flex items-center gap-3 bg-[hsl(var(--background-subtle))]">
              <FileText className="w-4 h-4 text-[hsl(var(--primary))]" />
              <span className="font-medium text-sm">Specification</span>
            </div>
            <div className="flex-1 overflow-auto p-5">
              <pre className="text-sm whitespace-pre-wrap font-mono leading-relaxed text-[hsl(var(--muted-foreground))]">
                {MOCK_SPEC}
              </pre>
            </div>
          </div>

          {/* Tasks Panel - 3 columns */}
          <div className="col-span-3 flex flex-col card overflow-hidden">
            <div className="px-4 py-3 border-b border-[hsl(var(--border))] flex items-center justify-between bg-[hsl(var(--background-subtle))]">
              <div className="flex items-center gap-3">
                <ListChecks className="w-4 h-4 text-[hsl(var(--primary))]" />
                <span className="font-medium text-sm">Tasks</span>
                <div className="flex items-center gap-2 ml-2">
                  <span className="badge badge-failed">
                    {priorityTasks} priority
                  </span>
                  <span className="badge badge-idle">
                    {regularTasks} regular
                  </span>
                </div>
              </div>
              <button
                onClick={handleAddTask}
                className="p-2 hover:bg-[hsl(var(--muted))] rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-3">
              <div className="space-y-2">
                {tasks.map((task, index) => {
                  const isExpanded = expandedTask === task.id

                  return (
                    <div
                      key={task.id}
                      className={cn(
                        "rounded-lg border transition-all cursor-pointer",
                        "bg-[hsl(var(--card))] border-[hsl(var(--border))]",
                        "hover:border-[hsl(var(--border-strong))] hover:shadow-[var(--shadow)]",
                        isExpanded && "border-[hsl(var(--primary))] shadow-[var(--shadow-md)]"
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
                          <p className="text-sm leading-relaxed font-medium">{task.title || task.description}</p>
                          {task.title && task.description && (
                            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 line-clamp-2">{task.description}</p>
                          )}

                          <div className="flex items-center gap-2 mt-2 flex-wrap">
                            <CategoryBadge category={task.category} />

                            {task.priority !== 'normal' && (
                              <span className={cn(
                                "badge",
                                task.priority === 'urgent' && "bg-red-500/20 text-red-400 border-red-500/30",
                                task.priority === 'high' && "bg-orange-500/20 text-orange-400 border-orange-500/30",
                                task.priority === 'low' && "bg-gray-500/20 text-gray-400 border-gray-500/30"
                              )}>
                                {getPriorityConfig(task.priority).label}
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
                              <p className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-2">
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
