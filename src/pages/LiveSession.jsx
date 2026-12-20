import { ArrowLeft, Pause, Play, Square, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { CameraStage } from '../components/Camera/CameraStage.jsx'
import { PositionChecklist } from '../components/Camera/PositionChecklist.jsx'
import { GuideIntro, GuidePanel } from '../components/Guide/Guide.jsx'
import { DepthGauge } from '../components/FeedbackPanel/DepthGauge.jsx'
import { FeedbackPanel } from '../components/FeedbackPanel/FeedbackPanel.jsx'
import { drawPose } from '../components/PoseOverlay/drawPose.js'
import { BigReadout } from '../components/RepCounter/BigReadout.jsx'
import { RepCounter } from '../components/RepCounter/RepCounter.jsx'
import { RepReview } from '../components/RepCounter/RepReview.jsx'
import { WorkoutTimer } from '../components/WorkoutTimer/WorkoutTimer.jsx'
import { describeLoad, describeTarget, suggestLoad, TARGETS } from '../coach/plan.js'
import { createFeedbackEngine } from '../engine/feedbackEngine.js'
import { createHandRaise } from '../engine/handRaise.js'
import { createAnalyzer, getDirection, getFaults, getTexts, getThresholds } from '../engine/movementAnalyzer.js'
import { checkPosition, createSteadyFlag, describeMissing, findMissingRegions } from '../engine/positionCheck.js'
import { beep, speak, stopSpeaking } from '../engine/speech.js'
import { createRecorder } from '../data/sampleFormat.js'
import { loadModels } from '../data/models.js'
import { learnFrom } from '../data/personal.js'
import { shareSamples } from '../data/samples.js'
import { addWorkout } from '../data/workouts.js'
import { extractFeatures } from '../training/features.js'
import { decide, predict } from '../training/formModel.js'
import { decidePersonal } from '../training/personalModel.js'
import { getPlacement } from '../guide/placement.js'
import { STEPS, describeFault } from '../guide/steps.js'
import { useCamera } from '../hooks/useCamera.js'
import { usePoseDetection } from '../hooks/usePoseDetection.js'
import { useAccount, usePersonal, useSessions, useSettings } from '../hooks/useStore.js'
import { useWakeLock } from '../hooks/useWakeLock.js'
import { useWorkoutTimer } from '../hooks/useWorkoutTimer.js'
import { formatClock, formatDuration, plural } from '../utils/format.js'
import { averageScore, countPoints, estimateKcal, isWrong } from '../utils/stats.js'
import { newId, updateSettings } from '../utils/storage.js'

const UI_INTERVAL_MS = 120 // how often detection results reach React
const REP_MESSAGE_MS = 2500 // how long the verdict on a rep stays on screen
const FIX_MS = 6000 // how long the guide shows the right way after a mistake
const INTRO_WORKOUTS = 3 // the introduction plays by itself until an exercise has been saved this often
const speakNext = (text) => speak(text, { interrupt: false })

/**
 * One workout: guide (how to do it), calibrate, countdown, active (or paused), summary.
 * Nothing starts until the person presses Start or raises a hand, so it works with the phone out of reach.
 * During a workout, a raised hand ends the set and pauses; raising it again resumes.
 */
export default function LiveSession({ exercise }) {
  const settings = useSettings()
  const navigate = useNavigate()
  const { profile, consent } = useAccount()
  const history = useSessions()
  const ownModels = usePersonal()
  const isHold = exercise.type === 'hold'
  const faults = getFaults(exercise.id)
  const texts = getTexts(exercise.id)
  const backTo = exercise.mode === 'gym' ? '/gym' : '/martial-arts'

  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const [stage, setStage] = useState(() => (history.filter((s) => s.exerciseId === exercise.id).length < INTRO_WORKOUTS ? 'guide' : 'calibrate'))
  const [step, setStep] = useState(0) // of the introduction
  const [view, setView] = useState(exercise.views[0])
  const [live, setLive] = useState(() => ({
    ready: false, message: null, depth: 0, phase: 'rest', fix: null, hand: 0, position: checkPosition(null, { view: exercise.views[0], regions: exercise.regions }),
  }))
  const [count, setCount] = useState(0)
  const [reps, setReps] = useState(0)
  const [sets, setSets] = useState([])
  const [startedAt, setStartedAt] = useState(0)
  const [saveFailed, setSaveFailed] = useState(false)
  const { elapsed, start: startTimer, pause: pauseTimer } = useWorkoutTimer()

  const [loadText, setLoadText] = useState(() => String(history.find((s) => s.exerciseId === exercise.id && s.loadKg)?.loadKg ?? ''))
  const loadKg = exercise.weighted && Number(loadText) > 0 ? Number(loadText) : null

  const suggested = useMemo(() => suggestLoad(exercise.id, profile, history), [exercise.id, profile, history])
  const target = TARGETS[exercise.id]
  // Someone new keeps the guide beside them. Everyone else sees it again only after a mistake.
  const isNew = profile.level === 'beginner' || !history.some((s) => s.exerciseId === exercise.id)
  const alwaysGuide = settings.guide === 'always' || (settings.guide === 'auto' && isNew)

  const [handRaise] = useState(() => createHandRaise())
  const [steady] = useState(() => createSteadyFlag())
  const [voice] = useState(() => createFeedbackEngine({ speak, queue: speakNext }))
  const lastUi = useRef(0)
  const analyzer = useRef(null)
  const [recorder] = useState(() => createRecorder())
  const samples = useRef([]) // the recording: body points of each rep. Only in memory, and gone after this screen
  const models = useRef({}) // form models in use for this exercise, by camera angle
  const [share, setShare] = useState(true)
  const verdict = useRef(null) // { tone, text, until }
  const fix = useRef(null) // { fault, until }: the mistake the guide is showing
  const placement = getPlacement(exercise, view)
  const quietUntil = useRef(0) // lets the placement instruction finish before anything else is said
  const reachedDepth = useRef(false)
  const [hold, setHold] = useState({ heldMs: 0, goodMs: 0, faultMs: {} }) // timed holds only
  const [results, setResults] = useState([]) // one { score, faults, metrics, label } per rep the camera counted

  const cameraOn = stage !== 'summary'
  const camera = useCamera(videoRef, { deviceId: settings.cameraId, enabled: cameraOn })
  const pose = usePoseDetection(videoRef, {
    active: cameraOn && camera.status === 'live',
    variant: settings.model,
    onResult: handlePose,
  })
  useWakeLock(cameraOn && camera.status === 'live')

  function handlePose(result, now) {
    const video = videoRef.current
    if (!video) return
    const aspect = video.videoWidth / video.videoHeight
    const analysis = stage === 'active' ? analyzer.current?.update(result?.landmarks, now, aspect) : null
    drawPose(canvasRef.current, video, result, {
      mirror: settings.mirror, view, joints: settings.showAngles ? (view === 'front' && exercise.frontJoints) || exercise.joints : [],
      alert: analysis?.faults.flatMap((id) => faults[id].joints),
    })
    const position = checkPosition(result?.landmarks, {
      aspect, view, regions: exercise.regions, positioning: exercise.positioning,
    })
    const ready = steady(position.ready, now)
    // Once moving, body size and placement change on purpose. Only losing sight of the body matters.
    const missing = result
      ? describeMissing(findMissingRegions(result.landmarks, { regions: analyzer.current?.regions ?? exercise.regions, view }))
      : 'Camera cannot detect you. Step into view.'

    if (stage === 'active') recorder.add(result?.landmarks, now)
    if (analysis?.event) {
      let { event } = analysis
      if (event.type === 'rep') {
        const sample = keepSample(event.durationMs, { faults: event.faults, score: event.score, metrics: event.metrics }, now, aspect)
        if (sample) event = askModels(event, sample)
      }
      handleRep(event, now)
    }
    if (analysis?.faults.length) showFix(analysis.faults[0], now)
    if (analysis?.hold) {
      const tens = Math.floor(analysis.hold.heldMs / 10000)
      if (tens > Math.floor(hold.heldMs / 10000)) {
        say(`${tens * 10} seconds`)
        keepSample(8000, { faults: analysis.faults }, now, aspect)
      }
      if (now - lastUi.current >= UI_INTERVAL_MS) setHold(analysis.hold)
    }
    const bodyInView = result && !findMissingRegions(result.landmarks, {
      regions: exercise.regions.filter((r) => r !== 'arms' && r !== 'head'), view,
    }).length
    const hand = handRaise(bodyInView ? result.landmarks : null, now)
    if (hand.fired) handleHand()

    const message = stage === 'active' ? describeActivity({ missing, analysis, position, now }) : null

    if (settings.sound && analysis) {
      // A tick at full depth: you can't look at the screen at the bottom of a squat.
      const deep = analysis.phase !== 'rest' && analysis.depth >= analyzer.current.goodDepth
      if (deep && !reachedDepth.current) beep({ frequency: 880, duration: 0.08 })
      reachedDepth.current = analysis.phase !== 'rest' && (deep || reachedDepth.current)
    }
    if (settings.voice) {
      if (stage === 'calibrate' && performance.now() > quietUntil.current) voice.update(position.ready ? 'You are in position. Raise one hand to start.' : position.message, now)
      else if (stage === 'active') voice.update(message.spoken ? message.text : null, now)
    }
    if (now - lastUi.current >= UI_INTERVAL_MS) {
      lastUi.current = now
      setLive({ ready, message, position, depth: analysis?.depth ?? 0, phase: analysis?.phase ?? 'rest',
        fix: fix.current && now < fix.current.until ? fix.current.fault : null, hand: stage === 'countdown' ? 0 : hand.progress })
    }
  }

  /** Records one rep. Its verdict stays the fixed rules' own, so the shared model never learns from itself. */
  function keepSample(durationMs, verdict, now, aspect) {
    const frames = recorder.cut(durationMs, now)
    const sample = frames && { frames, verdict, aspect, capturedAt: Date.now(), x: isHold ? null : extractFeatures({ frames, aspect, view }) }
    samples.current.push(sample) // reps without usable frames keep their place, so samples and results stay in step
    return sample
  }

  /** Lets the shared model, then this person's own model, correct the rules' verdict where they are sure. */
  function askModels(event, sample) {
    sample.shared = decide(event.faults, predict(models.current[view], sample.x)).filter((id) => faults[id])
    const found = decidePersonal(sample.shared, ownModels[`${exercise.id} ${view}`], sample.x)
    if (found.join() === event.faults.join()) return event
    return { ...event, faults: found, ruleFaults: event.faults, score: Math.max(0, 100 - found.reduce((sum, id) => sum + faults[id].penalty, 0)) }
  }

  function showFix(fault, now) {
    fix.current = { fault, until: now + FIX_MS }
  }

  function handleHand() {
    if (stage === 'guide') endGuide()
    else if (stage === 'calibrate') {
      begin()
      say('Starting. Get ready.')
    } else if (stage === 'active') {
      if (reps > 0) finishSet()
      togglePause()
      say(reps > 0 ? `Set finished. ${plural(reps, 'rep')}. Raise one hand to continue.` : 'Paused. Raise one hand to continue.')
    } else if (stage === 'paused') {
      togglePause()
      say('Go.')
    }
  }
  function say(text) {
    if (settings.voice) speak(text)
    else if (settings.sound) beep()
  }

  function handleRep({ type, faults: found, ruleFaults, score, metrics }, now) {
    const advice = found.length ? faults[found[0]] : null
    if (type === 'partial') {
      showFix('depth', now)
      const text = texts.partial
      verdict.current = { tone: 'bad', text, until: now + REP_MESSAGE_MS }
      if (settings.voice) voice.announce(null, text, now)
      return
    }
    if (advice) showFix(found[0], now)
    else fix.current = null // done right, so the guide can go
    setReps(reps + 1)
    setResults([...results, { score, faults: found, ...(ruleFaults && { ruleFaults }), metrics, label: null }])
    verdict.current = { tone: advice ? 'bad' : 'good', text: advice ? describeFault(advice) : 'Right. Good form!', until: now + REP_MESSAGE_MS }
    const reached = isNew && reps + 1 === target.reps
    if (settings.voice) voice.announce(String(reps + 1), advice ? describeFault(advice) : 'Good form!', now, advice ? `${reps + 1}, wrong` : undefined)
    if (reached && settings.voice) speakNext(`That is ${target.reps}. Raise one hand to rest.`)
  }

  /** The one message to show during the workout. `spoken` ones are also read out. */
  function describeActivity({ missing, analysis, position, now }) {
    if (missing) return { tone: 'warn', text: missing, spoken: true }
    if (!analysis) return { tone: 'info', text: 'Tracking your body' }
    if (analysis.status !== 'tracking') return { tone: 'info', text: texts.start, spoken: true }
    if (analysis.faults.length) return { tone: 'bad', text: describeFault(faults[analysis.faults[0]]), spoken: true }
    if (isHold) return { tone: 'good', text: texts.ready }
    if (analysis.phase !== 'rest') {
      return analysis.depth >= analyzer.current.goodDepth ? { tone: 'good', text: texts.good } : { tone: 'info', text: 'Keep going' }
    }
    if (position.checks.find((c) => c.id === 'angle').ok === false) return { tone: 'warn', text: position.message, spoken: true }
    if (verdict.current && now < verdict.current.until) return verdict.current
    return { tone: 'info', text: texts.ready }
  }

  useEffect(() => stopSpeaking, [])
  useEffect(() => {
    if (!isHold) loadModels(exercise.id).then((loaded) => { models.current = loaded })
  }, [exercise.id, isHold])

  // The introduction: each step is shown and read out, then camera setup follows.
  useEffect(() => {
    if (stage !== 'guide' || camera.status !== 'live') return
    const [text] = STEPS[exercise.id][step]
    if (settings.voice) speak(step === 0 ? `Watch first. ${text}` : text)
    const id = setTimeout(() => {
      if (step + 1 < STEPS[exercise.id].length) setStep(step + 1)
      else setStage('calibrate')
    }, 2200 + 60 * text.length)
    return () => clearTimeout(id)
  }, [stage, step, camera.status, exercise.id, settings.voice])

  // Where to be depends on the exercise, so say it before judging it.
  useEffect(() => {
    if (stage !== 'calibrate' || camera.status !== 'live' || !settings.voice) return
    quietUntil.current = performance.now() + 1500 + 60 * placement.text.length
    speak(placement.text)
  }, [stage, camera.status, settings.voice, placement.text])

  // Limits for this person: their level, plus what earlier corrections taught.
  const thresholds = useMemo(() => getThresholds(exercise.id, {
    level: profile.level,
    reps: history.filter((s) => s.exerciseId === exercise.id).flatMap((s) => s.repLog ?? []),
  })?.values, [exercise.id, profile.level, history])

  useEffect(() => {
    if (stage !== 'countdown') return
    const id = setTimeout(() => {
      if (count > 1) {
        if (settings.sound) beep()
        setCount(count - 1)
        return
      }
      if (settings.sound) beep({ frequency: 990, duration: 0.35 })
      setStartedAt(Date.now())
      analyzer.current = createAnalyzer(exercise.id, { view, thresholds })
      startTimer()
      setStage('active')
    }, 1000)
    return () => clearTimeout(id)
  }, [stage, count, settings.sound, startTimer, exercise.id, view, thresholds])

  function endGuide() {
    stopSpeaking()
    setStage('calibrate')
  }
  function replayGuide() {
    setStep(0)
    setStage('guide')
  }
  function begin() {
    stopSpeaking()
    if (settings.sound) beep()
    setCount(settings.countdown)
    setStage('countdown')
  }
  function togglePause() {
    analyzer.current?.interrupt()
    recorder.clear()
    if (stage === 'active') pauseTimer()
    else startTimer()
    setStage(stage === 'active' ? 'paused' : 'active')
  }
  function finishSet() {
    setSets([...sets, { reps }])
    setReps(0)
  }
  function stop() {
    pauseTimer()
    stopSpeaking()
    if (reps > 0) finishSet()
    setStage('summary')
  }
  function save() {
    const saved = addWorkout({
      id: newId(),
      exerciseId: exercise.id,
      view,
      startedAt,
      durationMs: Math.round(elapsed),
      sets,
      repSource: 'auto',
      ...(isHold && { holdMs: Math.round(hold.heldMs) }),
      formScore,
      loadKg,
      kcal,
      repLog: isHold ? holdLog() : results,
    })
    if (!saved) {
      setSaveFailed(true)
      return
    }
    const shared = shareable()
    if (consent && share && shared.length) shareSamples(consent, { exerciseId: exercise.id, view }, shared)
    // Learn how this person moves, then let the recording go.
    const learned = isHold ? 0 : learnFrom(exercise.id, view, samples.current.flatMap((s, i) => (s ? [{ x: s.x, rules: s.shared, faults: results[i].faults, label: results[i].label }] : [])))
    samples.current = []
    recorder.clear()
    navigate('/progress', { state: { learned } })
  }

  const shareable = () => samples.current.flatMap((s, i) => (s ? [{ ...s, selfLabel: isHold ? null : results[i]?.label ?? null }] : []))
  /** A hold is logged as one entry, with the faults that lasted at least a second. */
  const holdLog = () => (formScore === null ? [] : [{
    score: formScore, faults: Object.keys(hold.faultMs).filter((id) => hold.faultMs[id] >= 1000), metrics: {}, label: null,
  }])

  const formScore = isHold ? (hold.heldMs >= 1000 ? (100 * hold.goodMs) / hold.heldMs : null) : averageScore(results)

  const points = countPoints(results, hold.goodMs)
  const wrongReps = results.filter(isWrong).length
  const kcal = estimateKcal(exercise, elapsed, profile.weightKg)

  if (stage === 'summary') {
    const problems = Object.keys(faults)
      .map((id) => ({
        ...faults[id],
        count: isHold ? Math.round((hold.faultMs[id] ?? 0) / 1000) : results.filter((r) => isWrong(r) && r.faults.includes(id)).length,
      }))
      .filter((f) => f.count > 0)
      .sort((a, b) => b.count - a.count)
    const totalReps = sets.reduce((sum, s) => sum + s.reps, 0)
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center p-6">
        <h1 className="display text-3xl sm:text-4xl">{exercise.name} finished</h1>
        <dl className="mt-8 divide-y divide-line border-y border-line">
          <SummaryRow label="Time" value={formatDuration(elapsed)} />
          {isHold ? <SummaryRow label="Time held" value={formatDuration(hold.heldMs)} /> : <SummaryRow label="Reps" value={totalReps} />}
          {isHold && <SummaryRow label="Held in good form" value={formatDuration(hold.goodMs)} />}
          {formScore !== null && <SummaryRow label={isHold ? 'Points, one for every 5 good seconds' : 'Points, one for each right rep'} value={points} />}
          {results.length > 0 && <SummaryRow label="Right and wrong" value={`${results.length - wrongReps} right, ${wrongReps} wrong`} />}
          {loadKg && <SummaryRow label="Weight" value={describeLoad(exercise.id, loadKg)} />}
          {kcal !== null && <SummaryRow label="Calories, rough estimate" value={`${kcal < 1 ? 'Under 1' : Math.round(kcal)} kcal`} />}
          {sets.length > 0 && <SummaryRow label="Reps in each set" value={sets.map((s) => s.reps).join(', ')} />}
          <SummaryRow label="Form accuracy" value={formScore !== null ? `${Math.round(formScore)}%` : isHold ? 'No hold to score' : 'No reps to score'} />
        </dl>
        {problems.length > 0 && (
          <section className="mt-6">
            <h2 className="font-semibold">What to work on</h2>
            <ul className="mt-2 space-y-1">
              {problems.map((f) => (
                <li key={f.summary} className="flex justify-between gap-4">
                  <span>{f.summary}</span>
                  <span className="text-mute">{isHold ? `${f.count} sec` : `${f.count} of ${plural(results.length, 'rep')}`}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {results.length > 0 && (
          <RepReview
            results={results} faults={faults}
            onLabel={(index, label) => setResults(results.map((r, i) => (i === index ? { ...r, label } : r)))}
          />
        )}
        {formScore !== null && (
          <p className="mt-5 text-sm text-mute">
            An estimate from body tracking. {exercise.mode === 'martial' && 'It describes your alignment only, not how well a technique works. '}It can't see whether your back is rounded, and it doesn't replace a coach.
          </p>
        )}
        {consent && results.length + hold.heldMs > 0 && (
          <label className="mt-6 flex cursor-pointer items-start gap-3">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-lime" checked={share} onChange={(e) => setShare(e.target.checked)} />
            <span>Share the body points from this workout to improve MotionForge<span className="block text-sm text-mute">No video. Nothing is sent if you discard the workout.</span></span>
          </label>
        )}
        {saveFailed && (
          <p role="alert" className="mt-5 text-warn">
            This browser refused to store the workout. Free up site storage or leave private browsing, then save again.
          </p>
        )}
        <div className="mt-8 flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary" onClick={save}>Save workout</button>
          <button type="button" className="btn btn-quiet" onClick={() => navigate(backTo)}>Discard workout</button>
        </div>
      </main>
    )
  }

  const tracking = camera.status === 'live' && pose.status === 'ready'
  const calibrating = stage === 'calibrate'
  const inWorkout = stage === 'active' || stage === 'paused'

  return (
    <main className="flex min-h-dvh flex-col lg:h-dvh lg:flex-row">
      <div className={`relative shrink-0 lg:h-full lg:flex-1 ${calibrating || stage === 'guide' ? 'h-[60dvh]' : 'h-[76dvh]'}`}>
        <CameraStage
          videoRef={videoRef} canvasRef={canvasRef} camera={camera} pose={pose}
          mirror={settings.mirror} showFrame={calibrating} ready={live.ready}
        >
          {stage === 'guide' && <GuideIntro exercise={exercise} view={view} step={step} />}
          {tracking && calibrating && <GuidePanel exercise={exercise} view={view} mode="loop" />}
          {stage === 'active' && tracking && (live.fix
            ? <GuidePanel key={live.fix} exercise={exercise} view={view} mode="fix" fault={faults[live.fix]} />
            : alwaysGuide && <GuidePanel exercise={exercise} view={view} mode="follow" depth={live.depth} phase={live.phase} />)}
          {tracking && calibrating && (
            <FeedbackPanel
              tone={live.hand ? 'info' : live.ready ? 'good' : 'warn'} progress={live.hand}
              message={live.hand ? 'Keep your hand up' : live.ready ? 'Raise one hand to start' : live.position.message}
            />
          )}
          {stage === 'active' && (
            <FeedbackPanel
              tone={live.hand ? 'info' : tracking ? live.message?.tone ?? 'info' : 'warn'} progress={live.hand}
              message={live.hand ? 'Keep your hand up to pause' : tracking ? live.message?.text ?? 'Tracking your body' : 'Body tracking is not running.'}
            />
          )}
          {stage === 'active' && !isHold && tracking && <DepthGauge depth={live.depth} goodDepth={thresholds.goodDepth} direction={getDirection(exercise.id)} />}
          {stage === 'paused' && <FeedbackPanel tone="info" progress={live.hand} message={live.hand ? 'Keep your hand up' : 'Paused. Raise one hand to continue'} />}
          {inWorkout && (isHold
            ? <BigReadout value={formatClock(hold.heldMs)} note={hold.heldMs >= 1000 ? `${plural(points, 'point')}, ${Math.round(formScore)}% good form` : null} />
            : <BigReadout value={reps} note={results.length ? `${plural(points, 'point')}, ${wrongReps} wrong` : null} />)}
          {stage === 'countdown' && (
            <div className="absolute inset-0 grid place-items-center bg-black/40">
              <output aria-live="assertive" className="numeral text-[min(50vw,40dvh)] text-lime">{count}</output>
            </div>
          )}
        </CameraStage>
      </div>

      <aside className="flex flex-col gap-7 p-5 sm:p-7 lg:w-96 lg:shrink-0 lg:overflow-y-auto">
        <header className="flex items-start justify-between gap-3">
          <div>
            {(calibrating || stage === 'guide') && (
              <Link to={backTo} className="mb-3 inline-flex items-center gap-1.5 text-mute hover:text-white">
                <ArrowLeft aria-hidden="true" className="size-4" /> All exercises
              </Link>
            )}
            <h1 className="display text-2xl">{exercise.name}</h1>
          </div>
          <button
            type="button" className="btn btn-quiet size-11 shrink-0 p-0" aria-pressed={settings.voice}
            aria-label="Voice feedback" title={settings.voice ? 'Turn voice feedback off' : 'Turn voice feedback on'}
            onClick={() => {
              if (settings.voice) stopSpeaking()
              updateSettings({ voice: !settings.voice })
            }}
          >
            {settings.voice ? <Volume2 aria-hidden="true" className="size-5" /> : <VolumeX aria-hidden="true" className="size-5 text-mute" />}
          </button>
        </header>

        {stage === 'guide' && (
          <>
            <section>
              <h2 className="mb-3 font-semibold">Watch first</h2>
              <ol className="list-decimal space-y-2 pl-5">
                {STEPS[exercise.id].map(([text], i) => <li key={text} aria-current={i === step ? 'step' : undefined} className={i === step ? 'font-semibold' : 'text-mute'}>{text}</li>)}
              </ol>
            </section>
            <button type="button" className="btn btn-primary w-full" onClick={endGuide}>Skip to camera setup</button>
          </>
        )}

        {(calibrating || stage === 'countdown') && (
          <>
            <div className="flex items-center justify-between gap-4">
              <p>Aim for {describeTarget(exercise.id)}</p>
              <button type="button" className="btn btn-quiet min-h-11 px-3 text-sm" disabled={!calibrating} onClick={replayGuide}>Watch how</button>
            </div>
            <section>
              <h2 className="mb-3 font-semibold">Get into position</h2>
              {exercise.views.length > 1 && (
                <div role="group" aria-label="Camera angle" className="mb-3 flex gap-1 rounded-lg bg-raised p-1">
                  {exercise.views.map((v) => (
                    <button
                      key={v} type="button" aria-pressed={view === v} disabled={!calibrating} onClick={() => setView(v)}
                      className={`flex-1 cursor-pointer rounded-md px-3 py-2 font-medium ${view === v ? 'bg-white text-black' : 'text-mute hover:text-white'}`}
                    >
                      {v === 'side' ? 'Side view' : 'Front view'}
                    </button>
                  ))}
                </div>
              )}
              <p className="text-mute">
                {placement.text} Place the camera 2 to 3 meters away. {exercise.cameraTip}
              </p>
            </section>

            <section aria-label="Position checks">
              <PositionChecklist checks={live.position.checks} />
            </section>

            {exercise.weighted && (
              <div>
                <label className="block">
                  <span className="mb-1.5 block text-mute">{exercise.each ? 'Weight in each hand (kg)' : 'Weight you are lifting (kg)'}</span>
                  <input className="field w-full" type="number" inputMode="decimal" min="0" max="500" step="any" value={loadText} onChange={(e) => setLoadText(e.target.value)} />
                </label>
                <div className="mt-3 flex items-center justify-between gap-4">
                  <p className="text-sm text-mute"><span className="block text-base font-medium text-white">Try {describeLoad(exercise.id, suggested.kg)}</span>{suggested.why}</p>
                  {loadKg !== suggested.kg && <button type="button" className="btn btn-quiet min-h-11 shrink-0 px-3 text-sm" onClick={() => setLoadText(String(suggested.kg))}>Use {suggested.kg} kg</button>}
                </div>
              </div>
            )}

            {camera.devices.length > 1 && (
              <label className="block">
                <span className="mb-1.5 block text-mute">Camera</span>
                <select className="field w-full" value={camera.activeId} disabled={!calibrating} onChange={(e) => updateSettings({ cameraId: e.target.value })}>
                  {camera.devices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}
                </select>
              </label>
            )}

            <div className="sticky bottom-0 -mb-5 mt-auto space-y-3 bg-black py-4 lg:static lg:mb-0 lg:py-0">
              {stage === 'countdown' ? (
                <button type="button" className="btn btn-quiet w-full" onClick={() => setStage('calibrate')}>Cancel</button>
              ) : (
                <>
                  <button type="button" className={`btn w-full ${live.ready ? 'btn-primary' : 'btn-quiet'}`} disabled={!tracking} onClick={begin}>
                    {live.ready ? 'Start workout' : 'Start without full tracking'}
                  </button>
                  <p className="text-sm text-mute">
                    Phone out of reach? Step back and raise one hand above your head for 2 seconds. You then get{' '}
                    {plural(settings.countdown, 'second')} to get ready.
                  </p>
                </>
              )}
            </div>
          </>
        )}

        {inWorkout && (
          <>
            {!isHold && (
              <RepCounter reps={reps} set={sets.length + 1} onChange={setReps} disabled={stage === 'paused'} />
            )}
            <WorkoutTimer elapsed={elapsed} paused={stage === 'paused'} />
            <p className="text-mute">{isHold ? 'Stand up and raise one hand to pause.' : 'Raise one hand to finish the set and pause.'}</p>
            <section>
              <h2 className="text-mute">Form</h2>
              {formScore === null && <p className="font-semibold">{isHold ? 'Scored once you hold the position' : 'Scored after your first rep'}</p>}
              {formScore !== null && (
                <p>
                  <span className="numeral text-5xl">{Math.round(formScore)}%</span>
                  {!isHold && <span className="ml-3 text-mute">last rep {results.at(-1).score}%</span>}
                </p>
              )}
              <ul className="mt-3 list-disc space-y-1 pl-5 text-mute">
                {exercise.cues.map((cue) => <li key={cue}>{cue}</li>)}
              </ul>
            </section>
            <div className="sticky bottom-0 -mb-5 mt-auto grid grid-cols-2 gap-3 bg-black py-4 lg:static lg:mb-0 lg:py-0">
              {!isHold && (
                <button type="button" className="btn btn-quiet col-span-2" disabled={reps === 0 || stage === 'paused'} onClick={finishSet}>Finish set</button>
              )}
              <button type="button" className="btn btn-quiet" onClick={togglePause}>
                {stage === 'paused' ? <><Play aria-hidden="true" className="size-5" /> Resume</> : <><Pause aria-hidden="true" className="size-5" /> Pause</>}
              </button>
              <button type="button" className="btn btn-primary" onClick={stop}>
                <Square aria-hidden="true" className="size-4 fill-current" /> Stop
              </button>
            </div>
          </>
        )}

        {tracking && (
          <p className="text-sm text-mute">Tracking at {plural(pose.fps, 'frame')} per second on your {pose.delegate}</p>
        )}
      </aside>
    </main>
  )
}

function SummaryRow({ label, value }) {
  return (
    <div className="flex justify-between gap-4 py-3.5">
      <dt className="text-mute">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  )
}
