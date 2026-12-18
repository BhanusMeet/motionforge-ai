import { describe, expect, it } from 'vitest'
import { createRepCounter } from '../engine/repCounter.js'
import { squatDepthAt, squatLandmarks } from '../testing/squatModel.js'
import { createAnalyzer } from './squat.js'

const ASPECT = 16 / 9

/** Repeatable noise, so a failure can be reproduced. */
function seeded(seed = 7) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

/** Plays squats to an analyzer and collects what it reported. */
function run({ view = 'side', seed = 7, reps = 3, timing = {}, body = {}, fps = 30, analyzer = createAnalyzer({ view }), change = (lm) => lm } = {}) {
  const t = { depth: 1, stand: 1000, lower: 1200, hold: 300, rise: 900, ...timing }
  const total = reps * (t.stand + t.lower + t.hold + t.rise) + 900
  const random = seeded(seed)
  const events = []
  const phases = new Set()
  let peak = 0
  for (let now = 0; now <= total; now += 1000 / fps) {
    const lm = change(squatLandmarks(squatDepthAt(now, t), { view, aspect: ASPECT, random, ...body }), now)
    const result = analyzer.update(lm, now, ASPECT)
    phases.add(result.phase)
    peak = Math.max(peak, result.depth)
    if (result.event) events.push(result.event)
  }
  return { events, phases, peak, counted: events.filter((e) => e.type === 'rep').length, faults: [...new Set(events.flatMap((e) => e.faults))] }
}

describe.each(['side', 'front'])('squat from the %s', (view) => {
  it('counts clean squats once each and finds no faults', () => {
    const r = run({ view, reps: 5 })
    expect(r.counted).toBe(5)
    expect(r.faults).toEqual([])
    expect(r.events.every((e) => e.score === 100)).toBe(true)
    expect([...r.phases].sort()).toEqual(['bottom', 'down', 'rest', 'up'])
    expect(r.peak).toBeGreaterThan(0.95)
  })
  it.each([10, 15, 60])('counts the same at %i frames per second', (fps) => {
    expect(run({ view, reps: 4, fps }).counted).toBe(4)
  })
  it('copes with jittery landmarks', () => {
    const r = run({ view, reps: 6, body: { noise: 0.006 } })
    expect(r.counted).toBe(6)
    expect(r.faults).toEqual([])
  })
  it('finds the standing position quickly despite jitter, at any frame rate', () => {
    for (const fps of [12, 30, 60, 240]) {
      for (let seed = 1; seed <= 25; seed++) {
        const r = run({ view, fps, seed, body: { noise: 0.005 } })
        expect([fps, seed, r.counted, r.faults]).toEqual([fps, seed, 3, []])
      }
    }
  })
  it('works at other distances from the camera', () => {
    expect(run({ view, body: { scale: 0.6 } }).counted).toBe(3)
  })
  it('counts shallow squats but asks for more depth', () => {
    const r = run({ view, timing: { depth: 0.65 } })
    expect(r.counted).toBe(3)
    expect(r.faults).toEqual(['depth'])
    expect(r.events[0].score).toBe(75)
  })
  it('does not count half attempts', () => {
    const r = run({ view, timing: { depth: 0.42 } })
    expect(r.counted).toBe(0)
    expect(r.events.map((e) => e.type)).toEqual(['partial', 'partial', 'partial'])
  })
  it('ignores small knee bends', () => {
    expect(run({ view, timing: { depth: 0.2 } }).events).toEqual([])
  })
  it('notices dropping too fast', () => {
    expect(run({ view, timing: { lower: 450 } }).faults).toEqual(['tempo'])
  })
  it('does not count sitting down for a rest', () => {
    expect(run({ view, reps: 1, timing: { hold: 15000 } }).counted).toBe(0)
  })
})

describe('form faults', () => {
  it('side view: leaning and heels', () => {
    expect(run({ body: { lean: 70 } }).faults).toEqual(['lean'])
    expect(run({ body: { heelRise: 0.3 } }).faults).toEqual(['heels'])
  })
  it('front view: knees and sideways shift', () => {
    expect(run({ view: 'front', body: { kneeIn: 0.8 } }).faults).toEqual(['knees'])
    expect(run({ view: 'front', body: { shift: 0.5 } }).faults).toEqual(['shift'])
  })
  it('front view: tilted shoulders and narrow feet', () => {
    expect(run({ view: 'front', body: { tiltBy: 25 } }).faults).toEqual(['tilt'])
    expect(run({ view: 'front', body: { feet: 0.4 } }).faults).toContain('stance')
  })
  it('side view: hips rising before the chest', () => {
    const t = { depth: 1, stand: 1000, lower: 1200, hold: 300, rise: 900 }
    const analyzer = createAnalyzer({ view: 'side' })
    const events = []
    for (let now = 0; now < 4400; now += 33) {
      const down = squatDepthAt(now, t)
      const rising = now > 2500 && now < 3400
      const lm = squatLandmarks(down, { shoulderLean: rising ? Math.min(54, 25 + (1 - down) * 70) * Math.min(1, down * 3) : 25 * down })
      const { event } = analyzer.update(lm, now, ASPECT)
      if (event) events.push(event)
    }
    expect(events[0].faults).toEqual(['hipsFirst'])
  })
  it('side view: bending over is marked wrong and never counted', () => {
    const analyzer = createAnalyzer({ view: 'side' })
    const seen = new Set()
    for (let now = 0; now < 4000; now += 33) {
      const r = analyzer.update(squatLandmarks(0.05, { shoulderLean: now > 1000 ? 75 : 0 }), now, ASPECT)
      r.faults.forEach((f) => seen.add(f))
      expect(r.event).toBeNull()
    }
    expect([...seen]).toEqual(['bend'])
  })
  it('reports measurements with each rep', () => {
    const [rep] = run({ body: { lean: 70 } }).events
    expect(rep.metrics.lean).toBeGreaterThan(62)
    expect(rep.metrics.depth).toBeGreaterThan(0.9)
  })
  it('ignores a fault seen in a single frame', () => {
    let frame = 0
    const change = (lm) => {
      if (++frame === 60) lm[11].x += 0.3
      return lm
    }
    expect(run({ change }).faults).toEqual([])
  })
})

describe('missing body parts', () => {
  const hide = (from, to) => (lm, now) => (now > from && now < to ? null : lm)

  it('survives a brief dropout in the middle of a rep', () => {
    expect(run({ change: hide(2000, 2200) }).counted).toBe(3)
  })
  it('drops a rep it could not watch, then carries on', () => {
    expect(run({ change: hide(1800, 3000) }).counted).toBe(2)
  })
  it('does not count a rep when the body reappears at the bottom', () => {
    expect(run({ change: hide(1800, 2350) }).counted).toBe(2)
  })
  it('reports being lost rather than guessing', () => {
    const analyzer = createAnalyzer({ view: 'side' })
    const lm = squatLandmarks(0)
    lm[25].visibility = 0.1 // near knee
    expect(analyzer.update(lm, 0, ASPECT)).toMatchObject({ status: 'lost', event: null, faults: [] })
    expect(analyzer.update(null, 30, ASPECT).status).toBe('lost')
  })
  it('waits for a standing position first', () => {
    const analyzer = createAnalyzer({ view: 'side' })
    for (let now = 0; now < 3000; now += 33) {
      expect(analyzer.update(squatLandmarks(0.9), now, ASPECT).status).toBe('calibrating')
    }
  })
  it('drops the rep in progress when interrupted', () => {
    const analyzer = createAnalyzer({ view: 'side' })
    let now = 0
    const hold = (down, ms) => {
      const events = []
      for (const end = now + ms; now < end; now += 33) events.push(analyzer.update(squatLandmarks(down), now, ASPECT).event)
      return events.filter(Boolean)
    }
    hold(0, 1000)
    hold(1, 600)
    analyzer.interrupt()
    expect(hold(0, 1000)).toEqual([])
  })
})

describe('createRepCounter', () => {
  it('counts a bounce at the bottom as one rep', () => {
    const counter = createRepCounter()
    const events = [0, 0.4, 0.8, 1, 0.6, 0.9, 1, 0.5, 0.1, 0].map((p, i) => counter.update(p, i * 200).event)
    expect(events.filter(Boolean)).toHaveLength(1)
  })
})
