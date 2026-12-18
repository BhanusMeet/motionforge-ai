import { lazy, Suspense } from 'react'
import { BrowserRouter, Link, Route, Routes, useParams } from 'react-router'
import { RequireAccount, SignedOutOnly } from './components/Auth/guards.jsx'
import { AppLayout } from './components/Layout/AppLayout.jsx'
import { getExercise } from './exercises/catalog.js'
import { useAccount } from './hooks/useStore.js'
import Dashboard from './pages/Dashboard.jsx'
import ForgotPassword from './pages/ForgotPassword.jsx'
import GymCoach from './pages/GymCoach.jsx'
import Login from './pages/Login.jsx'
import MartialArts from './pages/MartialArts.jsx'
import Profile from './pages/Profile.jsx'
import Progress from './pages/Progress.jsx'
import Register from './pages/Register.jsx'
import ResetPassword from './pages/ResetPassword.jsx'
import Settings from './pages/Settings.jsx'
import Welcome from './pages/Welcome.jsx'

// Carries MediaPipe, so it loads only when a workout opens.
const LiveSession = lazy(() => import('./pages/LiveSession.jsx'))
const Admin = lazy(() => import('./pages/Admin.jsx'))

function NotFound() {
  return (
    <>
      <h1 className="display text-4xl">This page doesn't exist</h1>
      <Link to="/" className="btn btn-primary mt-6">Go to the dashboard</Link>
    </>
  )
}

function LiveRoute({ mode }) {
  const { id } = useParams()
  const exercise = getExercise(id)
  if (exercise?.mode !== mode) return <div className="p-8"><NotFound /></div>
  return (
    <Suspense fallback={<p role="status" className="p-8 text-mute">Loading the workout</p>}>
      <LiveSession key={id} exercise={exercise} />
    </Suspense>
  )
}

/** Only decides what to show. The database refuses everyone else, whatever the browser does. */
function AdminRoute() {
  return useAccount().isAdmin ? <Suspense fallback={<p role="status" className="text-mute">Loading</p>}><Admin /></Suspense> : <NotFound />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<SignedOutOnly />}>
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
        </Route>
        <Route path="reset-password" element={<ResetPassword />} />
        <Route element={<RequireAccount allowNew />}>
          <Route path="welcome" element={<Welcome />} />
        </Route>
        <Route element={<RequireAccount />}>
          <Route element={<AppLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="gym" element={<GymCoach />} />
            <Route path="martial-arts" element={<MartialArts />} />
            <Route path="progress" element={<Progress />} />
            <Route path="profile" element={<Profile />} />
            <Route path="settings" element={<Settings />} />
            <Route path="admin" element={<AdminRoute />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="gym/:id" element={<LiveRoute mode="gym" />} />
          <Route path="martial-arts/:id" element={<LiveRoute mode="martial" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
