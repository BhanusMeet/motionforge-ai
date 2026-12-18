import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatDate, formatDuration, plural } from '../../utils/format.js'

const LIME = '#c4f82a'
const tick = { fill: '#a8a8a8', fontSize: 13 }
const axis = { tickLine: false, axisLine: false, tick }

function TipBox({ title, children }) {
  return (
    <div className="rounded-lg border border-line bg-raised px-3 py-2 text-sm">
      <p className="text-mute">{title}</p>
      <p className="font-semibold">{children}</p>
    </div>
  )
}

function WeekTip({ active, payload }) {
  if (!active || !payload?.length) return null
  const day = payload[0].payload
  return (
    <TipBox title={new Date(day.date).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'short' })}>
      {day.workouts ? `${formatDuration(day.minutes * 60000)} in ${plural(day.workouts, 'workout')}` : 'No workouts'}
    </TipBox>
  )
}

export function WeeklyChart({ data }) {
  const summary = data.filter((d) => d.workouts).map((d) => `${d.label} ${formatDuration(d.minutes * 60000)}`).join(', ')
  const step = Math.max(1, Math.ceil(Math.max(...data.map((d) => d.minutes)) / 4))
  const ticks = [0, 1, 2, 3, 4].map((i) => i * step)
  return (
    <div role="img" aria-label={`Minutes trained per day over the last seven days. ${summary || 'None yet.'}`} className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: -20 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke="#303030" />
          <XAxis dataKey="label" {...axis} />
          <YAxis {...axis} width={52} ticks={ticks} domain={[0, 4 * step]} />
          <Tooltip content={<WeekTip />} cursor={{ fill: '#ffffff10' }} />
          <Bar dataKey="minutes" fill={LIME} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function FormTip({ active, payload }) {
  if (!active || !payload?.length) return null
  const { date, score } = payload[0].payload
  return <TipBox title={formatDate(date)}>{Math.round(score)}% form accuracy</TipBox>
}

export function FormTrendChart({ data }) {
  return (
    <div role="img" aria-label={`Form accuracy over ${plural(data.length, 'scored workout')}`} className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke="#303030" />
          <XAxis dataKey="date" {...axis} tickFormatter={(d) => new Date(d).toLocaleDateString('en', { day: 'numeric', month: 'short' })} />
          <YAxis {...axis} width={52} unit="%" domain={[0, 100]} />
          <Tooltip content={<FormTip />} cursor={{ stroke: '#6b6b6b' }} />
          <Line dataKey="score" stroke={LIME} strokeWidth={2} dot={{ r: 4, fill: LIME, strokeWidth: 0 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
