import { Routes, Route } from 'react-router-dom'
import { DescribeScreen } from './screens/DescribeScreen'
import { PlanReviewScreen } from './screens/PlanReviewScreen'
import { ExecuteScreen } from './screens/ExecuteScreen'

function App() {
  return (
    <div className="min-h-screen bg-[hsl(var(--background))]">
      <Routes>
        <Route path="/" element={<DescribeScreen />} />
        <Route path="/plan" element={<PlanReviewScreen />} />
        <Route path="/execute" element={<ExecuteScreen />} />
      </Routes>
    </div>
  )
}

export default App
