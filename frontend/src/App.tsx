import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { Spinner } from './components/ui'
import { StardustCursor } from './components/StardustCursor'
import { useAuth } from './lib/auth'
import Landing from './pages/Landing'
import Login from './pages/Login'
import Register from './pages/Register'
import VerifyEmail from './pages/VerifyEmail'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Overview from './pages/Overview'
import JobListings from './pages/JobListings'
import Internships from './pages/Internships'
import SavedOpportunities from './pages/SavedOpportunities'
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
  const { user, loading, sessionExpired, authConfig } = useAuth()
  const location = useLocation()
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <Spinner label="Checking your session" />
      </div>
    )
  }
  if (!user) {
    return <Navigate to="/login" state={{ from: location, sessionExpired }} replace />
  }
  if (authConfig.otp_required && user.email_verified === false) {
    return <Navigate to="/verify-email" state={{ email: user.email, from: location }} replace />
  }
  return children
}

export default function App() {
  return (
    <>
      <StardustCursor />
      <Routes>
        <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route
        element={
          <Protected>
            <AppLayout />
          </Protected>
        }
      >
        <Route path="/dashboard" element={<Overview />} />
        <Route path="/jobs" element={<JobListings />} />
        <Route path="/internships" element={<Internships />} />
        <Route path="/saved" element={<SavedOpportunities />} />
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
    </>
  )
}
