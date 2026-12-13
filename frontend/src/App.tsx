import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { Spinner } from './components/ui'
import { useAuth } from './lib/auth'
import Landing from './pages/Landing'
import Login from './pages/Login'
import Register from './pages/Register'
import Overview from './pages/Overview'
import JobListings from './pages/JobListings'
import SkillDemand from './pages/SkillDemand'
import EmergingSkills from './pages/EmergingSkills'
import SkillRelationships from './pages/SkillRelationships'
import MarketOverview from './pages/MarketOverview'
import CareerAnalysis from './pages/CareerAnalysis'
import TargetRoles from './pages/TargetRoles'
import LearningPlanner from './pages/LearningPlanner'
import SavedPlans from './pages/SavedPlans'
import DataSources from './pages/DataSources'
import SettingsPage from './pages/Settings'

function Protected({ children }: { children: JSX.Element }) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1426]">
        <Spinner label="Checking your session" />
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route
        element={
          <Protected>
            <AppLayout />
          </Protected>
        }
      >
        <Route path="/dashboard" element={<Overview />} />
        <Route path="/jobs" element={<JobListings />} />
        <Route path="/demand" element={<SkillDemand />} />
        <Route path="/emerging" element={<EmergingSkills />} />
        <Route path="/relationships" element={<SkillRelationships />} />
        <Route path="/market" element={<MarketOverview />} />
        <Route path="/career" element={<CareerAnalysis />} />
        <Route path="/roles" element={<TargetRoles />} />
        <Route path="/planner" element={<LearningPlanner />} />
        <Route path="/plans" element={<SavedPlans />} />
        <Route path="/sources" element={<DataSources />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
