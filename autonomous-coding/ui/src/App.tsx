import { useState, useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import { Sun, Moon } from 'lucide-react'
import { DescribeScreen } from './screens/DescribeScreen'
import { PlanReviewScreen } from './screens/PlanReviewScreen'
import { ExecuteScreen } from './screens/ExecuteScreen'
import { cn } from './lib/utils'

function ThemeToggle() {
  const [isDark, setIsDark] = useState(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('theme')
      if (stored) return stored === 'dark'
      return window.matchMedia('(prefers-color-scheme: dark)').matches
    }
    return false
  })

  useEffect(() => {
    const root = document.documentElement
    if (isDark) {
      root.classList.add('dark')
      root.classList.remove('light')
      localStorage.setItem('theme', 'dark')
    } else {
      root.classList.add('light')
      root.classList.remove('dark')
      localStorage.setItem('theme', 'light')
    }
  }, [isDark])

  return (
    <button
      onClick={() => setIsDark(!isDark)}
      className={cn(
        "fixed bottom-4 right-4 z-50",
        "p-3 rounded-full",
        "bg-[hsl(var(--card))] border border-[hsl(var(--border))]",
        "shadow-lg hover:shadow-xl transition-all",
        "hover:border-[hsl(var(--border-strong))]"
      )}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {isDark ? (
        <Sun className="w-5 h-5 text-[hsl(var(--foreground))]" />
      ) : (
        <Moon className="w-5 h-5 text-[hsl(var(--foreground))]" />
      )}
    </button>
  )
}

function App() {
  return (
    <div className="min-h-screen bg-[hsl(var(--background))]">
      <Routes>
        <Route path="/" element={<DescribeScreen />} />
        <Route path="/plan" element={<PlanReviewScreen />} />
        <Route path="/execute" element={<ExecuteScreen />} />
      </Routes>
      <ThemeToggle />
    </div>
  )
}

export default App
