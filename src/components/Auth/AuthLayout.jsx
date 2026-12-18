import { Link } from 'react-router'
import { ExerciseFigure } from '../ExerciseCard/ExerciseFigure.jsx'
import { Logo } from '../Layout/Logo.jsx'

/** Frame for logging in and everything around it. The figures are the app's own movements. */
export function AuthLayout({ title, intro, children, footer }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10 lg:px-16">
        <Link to="/login" aria-label="MotionForge, log in"><Logo /></Link>
        <div className="my-auto w-full max-w-md py-10">
          <h1 className="display text-4xl">{title}</h1>
          {intro && <p className="mt-3 text-mute">{intro}</p>}
          <div className="mt-8">{children}</div>
          {footer && <p className="mt-8 text-mute">{footer}</p>}
        </div>
      </div>
      <div aria-hidden="true" className="hidden items-end bg-panel lg:flex">
        <div className="w-full p-12">
          <p className="display max-w-lg text-5xl">Your phone watches the rep, so you can feel it</p>
          <div className="mt-16 grid grid-cols-3 border-b-2 border-line">
            {['romanian-deadlift', 'squat', 'shoulder-press'].map((id) => <ExerciseFigure key={id} id={id} className="-mb-[8%] w-full" />)}
          </div>
        </div>
      </div>
    </main>
  )
}

export const TextLink = ({ to, children }) => <Link to={to} className="font-medium text-lime underline underline-offset-4">{children}</Link>
