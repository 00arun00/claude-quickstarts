import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Sparkles, Code2, Server, Terminal, Zap, ArrowRight } from 'lucide-react'
import { useProjectStore } from '../stores/projectStore'
import { cn } from '../lib/utils'

const FRONTEND_OPTIONS = [
  { value: 'React + Vite', icon: '⚛️' },
  { value: 'Next.js', icon: '▲' },
  { value: 'Vue + Vite', icon: '💚' },
  { value: 'Svelte', icon: '🔥' },
]

const BACKEND_OPTIONS = [
  { value: 'Node.js + Express', icon: '🟢' },
  { value: 'Python + FastAPI', icon: '🐍' },
  { value: 'Go + Fiber', icon: '🔷' },
  { value: 'None (Frontend only)', icon: '—' },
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
    <div className="min-h-screen bg-grid bg-radial relative overflow-hidden">
      {/* Decorative elements */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-[hsl(var(--primary))] rounded-full blur-[128px] opacity-10 pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-64 h-64 bg-[hsl(var(--warning))] rounded-full blur-[96px] opacity-5 pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center justify-center min-h-screen p-8">
        <div className="w-full max-w-2xl space-y-10">
          {/* Header */}
          <div className="text-center space-y-4 animate-fade-in-up">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[hsl(var(--muted))] border border-[hsl(var(--border))] text-sm text-[hsl(var(--muted-foreground))]">
              <Terminal className="w-4 h-4" />
              <span className="font-mono">autonomous-agent v1.0</span>
            </div>

            <h1 className="text-5xl font-display tracking-tight">
              <span className="text-glow text-[hsl(var(--primary))]">Autonomous</span>{' '}
              <span className="text-[hsl(var(--foreground))]">Coding</span>
            </h1>

            <p className="text-lg text-[hsl(var(--muted-foreground))] max-w-md mx-auto">
              Describe your vision. AI agents will architect, plan, and build it autonomously.
            </p>
          </div>

          {/* Main Form Card */}
          <div className="glow-border animate-fade-in-up stagger-1">
            <div className="relative p-8 space-y-6 rounded-lg overflow-hidden">
              {/* Project Name */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-[hsl(var(--muted-foreground))] uppercase tracking-wider flex items-center gap-2">
                  <Zap className="w-3.5 h-3.5 text-[hsl(var(--primary))]" />
                  Project Name
                </label>
                <input
                  type="text"
                  placeholder="my-awesome-app"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input-field w-full px-4 py-3.5 rounded-lg font-mono text-lg"
                />
              </div>

              {/* Description */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-[hsl(var(--muted-foreground))] uppercase tracking-wider flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[hsl(var(--primary))]" />
                  What do you want to build?
                </label>
                <textarea
                  placeholder="Describe your project in detail. The more specific you are, the better the AI can plan and execute..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={5}
                  className="input-field w-full px-4 py-3.5 rounded-lg resize-none leading-relaxed"
                />
              </div>

              {/* Tech Stack Grid */}
              <div className="grid grid-cols-2 gap-6 pt-2">
                <div className="space-y-3">
                  <label className="text-sm font-medium text-[hsl(var(--muted-foreground))] uppercase tracking-wider flex items-center gap-2">
                    <Code2 className="w-3.5 h-3.5" />
                    Frontend
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {FRONTEND_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setFrontend(opt.value)}
                        className={cn(
                          "px-3 py-2.5 rounded-lg text-sm font-medium transition-all text-left",
                          "border flex items-center gap-2",
                          frontend === opt.value
                            ? "bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] border-transparent shadow-lg shadow-[hsl(var(--primary))]/20"
                            : "bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] border-[hsl(var(--border))] hover:border-[hsl(var(--primary))]/50"
                        )}
                      >
                        <span>{opt.icon}</span>
                        <span className="truncate">{opt.value.split(' + ')[0]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-sm font-medium text-[hsl(var(--muted-foreground))] uppercase tracking-wider flex items-center gap-2">
                    <Server className="w-3.5 h-3.5" />
                    Backend
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {BACKEND_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setBackend(opt.value)}
                        className={cn(
                          "px-3 py-2.5 rounded-lg text-sm font-medium transition-all text-left",
                          "border flex items-center gap-2",
                          backend === opt.value
                            ? "bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] border-transparent shadow-lg shadow-[hsl(var(--primary))]/20"
                            : "bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] border-[hsl(var(--border))] hover:border-[hsl(var(--primary))]/50"
                        )}
                      >
                        <span>{opt.icon}</span>
                        <span className="truncate">{opt.value.split(' + ')[0].split(' (')[0]}</span>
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
                  "w-full py-4 rounded-lg font-semibold text-lg transition-all mt-4",
                  "flex items-center justify-center gap-3",
                  isValid && !isGenerating
                    ? "btn-primary cursor-pointer"
                    : "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] cursor-not-allowed border border-[hsl(var(--border))]"
                )}
              >
                {isGenerating ? (
                  <>
                    <div className="w-5 h-5 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                    <span>Initializing Agent...</span>
                  </>
                ) : (
                  <>
                    <span>Generate Plan</span>
                    <ArrowRight className="w-5 h-5" />
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Footer */}
          <div className="text-center animate-fade-in-up stagger-2">
            <p className="text-sm text-[hsl(var(--muted-foreground))]">
              The AI will analyze your requirements, create a detailed specification,
              and generate a task list for your review.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
