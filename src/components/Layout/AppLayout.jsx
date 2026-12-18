import { ChartNoAxesColumn, Dumbbell, House, Settings, Swords } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'
import { Logo } from './Logo.jsx'

const NAV = [
  { to: '/', label: 'Dashboard', short: 'Home', Icon: House, end: true },
  { to: '/gym', label: 'Gym coach', short: 'Gym', Icon: Dumbbell },
  { to: '/martial-arts', label: 'Martial arts', short: 'Martial', Icon: Swords },
  { to: '/progress', label: 'Progress', short: 'Progress', Icon: ChartNoAxesColumn },
  { to: '/settings', label: 'Settings', short: 'Settings', Icon: Settings },
]

export function AppLayout() {
  return (
    <div className="lg:flex">
      <a href="#content" className="btn btn-primary fixed left-4 top-4 z-20 -translate-y-24 focus:translate-y-0">Skip to content</a>
      <div className="border-line px-5 pt-5 lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:shrink-0 lg:border-r lg:px-4">
        <div className="lg:px-3"><Logo /></div>
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-black pb-[env(safe-area-inset-bottom)] lg:static lg:mt-9 lg:flex lg:flex-col lg:gap-1 lg:border-0"
        >
          {NAV.map(({ to, label, short, Icon, end }) => (
            <NavLink
              key={to} to={to} end={end} aria-label={label}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 py-2.5 text-xs font-medium transition-colors lg:flex-row lg:gap-3 lg:rounded-lg lg:px-3 lg:text-base ${
                  isActive ? 'text-lime lg:bg-panel' : 'text-mute hover:text-white'
                }`
              }
            >
              <Icon aria-hidden="true" className="size-5" />
              <span className="lg:hidden">{short}</span>
              <span className="hidden lg:inline">{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
      <main id="content" className="mx-auto w-full min-w-0 max-w-6xl px-5 pb-28 pt-8 lg:px-10 lg:pb-16 lg:pt-12">
        <Outlet />
      </main>
    </div>
  )
}
