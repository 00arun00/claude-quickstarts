import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Layers, Code2, Server, ArrowRight, Loader2 } from 'lucide-react'
import { useProjectStore } from '../stores/projectStore'
import { cn } from '../lib/utils'

const FRONTEND_OPTIONS = [
  { value: 'React + Vite', label: 'React', icon: Code2 },
  { value: 'Next.js', label: 'Next.js', icon: Code2 },
  { value: 'Vue + Vite', label: 'Vue', icon: Code2 },
  { value: 'Svelte', label: 'Svelte', icon: Code2 },
]

const BACKEND_OPTIONS = [
  { value: 'Node.js + Express', label: 'Node.js', icon: Server },
  { value: 'Python + FastAPI', label: 'FastAPI', icon: Server },
  { value: 'Go + Fiber', label: 'Go', icon: Server },
  { value: 'None (Frontend only)', label: 'None', icon: Server },
]

export function DescribeScreen() {
  const navigate = useNavigate()
  const setProject = useProjectStore((s) => s.setProject)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [frontend, setFrontend] = useState(FRONTEND_OPTIONS[0].value)
  const [backend, setBackend] = useState(BACKEND_OPTIONS[0].value)
  const [isGenerating, setIsGenerating] = useState(false)

  const handleGenerate = async () => {
    if (!name.trim() || !description.trim()) return

    setIsGenerating(true)

    const project = {
      id: crypto.randomUUID(),
      name: name.trim(),
      description: description.trim(),
      tech_stack: { frontend, backend },
      status: 'planning' as const,
      current_session: 0,
      created_at: new Date().toISOString(),
    }

    setProject(project)

    await new Promise((r) => setTimeout(r, 1500))
    setIsGenerating(false)
    navigate('/plan')
  }

  const isValid = name.trim() && description.trim()

  return (
    <div className="min-h-screen bg-[hsl(var(--background))] flex flex-col">
      {/* Subtle gradient overlay */}
      <div className="absolute inset-0 overlay-gradient pointer-events-none" />

      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-xl space-y-10">
          {/* Header */}
          <div className="text-center space-y-3 animate-fade-in-up">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[hsl(var(--primary-subtle))] mb-4">
              <Layers className="w-6 h-6 text-[hsl(var(--primary))]" />
            </div>

            <h1 className="text-3xl font-display tracking-tight text-[hsl(var(--foreground))]">
              Autonomous Coding
            </h1>

            <p className="text-[hsl(var(--muted-foreground))] max-w-sm mx-auto">
              Describe your project. AI agents will plan and build it autonomously.
            </p>
          </div>

          {/* Main Form */}
          <div className="card p-6 space-y-6 animate-fade-in-up stagger-1">
            {/* Project Name */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-[hsl(var(--foreground))]">
                Project name
              </label>
              <input
                type="text"
                placeholder="my-awesome-project"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input-field w-full px-4 py-3 font-mono text-sm"
              />
            </div>

            {/* Description */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-[hsl(var(--foreground))]">
                What do you want to build?
              </label>
              <textarea
                placeholder="Describe your project in detail. The more specific, the better the planning..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                className="input-field w-full px-4 py-3 resize-none text-sm leading-relaxed"
              />
            </div>

            {/* Tech Stack */}
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-[hsl(var(--foreground))]">
                  Frontend
                </label>
                <div className="space-y-1.5">
                  {FRONTEND_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setFrontend(opt.value)}
                      className={cn(
                        "w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-all text-left",
                        "border flex items-center gap-2.5",
                        frontend === opt.value
                          ? "bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] border-transparent"
                          : "bg-transparent text-[hsl(var(--foreground))] border-[hsl(var(--border))] hover:border-[hsl(var(--border-strong))] hover:bg-[hsl(var(--muted))]"
                      )}
                    >
                      <opt.icon className="w-4 h-4 opacity-60" />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-[hsl(var(--foreground))]">
                  Backend
                </label>
                <div className="space-y-1.5">
                  {BACKEND_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setBackend(opt.value)}
                      className={cn(
                        "w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-all text-left",
                        "border flex items-center gap-2.5",
                        backend === opt.value
                          ? "bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] border-transparent"
                          : "bg-transparent text-[hsl(var(--foreground))] border-[hsl(var(--border))] hover:border-[hsl(var(--border-strong))] hover:bg-[hsl(var(--muted))]"
                      )}
                    >
                      <opt.icon className="w-4 h-4 opacity-60" />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Generate Button */}
            <button
              onClick={handleGenerate}
              disabled={!isValid || isGenerating}
              className={cn(
                "w-full py-3.5 rounded-lg font-medium text-sm transition-all",
                "flex items-center justify-center gap-2.5",
                isValid && !isGenerating
                  ? "btn-primary cursor-pointer"
                  : "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] cursor-not-allowed border border-[hsl(var(--border))]"
              )}
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating plan...</span>
                </>
              ) : (
                <>
                  <span>Generate Plan</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>

          {/* Footer hint */}
          <p className="text-center text-sm text-[hsl(var(--muted-foreground))] animate-fade-in-up stagger-2">
            The AI will create a specification and task breakdown for your review.
          </p>
        </div>
      </div>
    </div>
  )
}
