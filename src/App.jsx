import { lazy, Suspense } from 'react'
import { BrowserRouter, Link, Route, Routes, useParams } from 'react-router'
import { AppLayout } from './components/Layout/AppLayout.jsx'
import { getExercise } from './exercises/catalog.js'
import Dashboard from './pages/Dashboard.jsx'
import GymCoach from './pages/GymCoach.jsx'
import MartialArts from './pages/MartialArts.jsx'
import Progress from './pages/Progress.jsx'
import Settings from './pages/Settings.jsx'

// Carries MediaPipe, so it loads only when a workout opens.
const LiveSession = lazy(() => import('./pages/LiveSession.jsx'))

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

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="gym" element={<GymCoach />} />
          <Route path="martial-arts" element={<MartialArts />} />
          <Route path="progress" element={<Progress />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="gym/:id" element={<LiveRoute mode="gym" />} />
        <Route path="martial-arts/:id" element={<LiveRoute mode="martial" />} />
      </Routes>
    </BrowserRouter>
  )
}
