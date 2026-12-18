import { measureJointAngles } from '../../engine/angleCalculator.js'
import { JOINTS, SKELETON } from '../../engine/landmarks.js'

const LIME = '#c4f82a'
const BAD = '#ff5a4d'
const MIN_VISIBILITY = 0.5

/**
 * Draws one detected pose on a canvas stretched over the video (both use object-fit: contain).
 * `alert` lists landmarks where something is wrong: those points and the bones between them turn red.
 * Landmarks below the confidence threshold are left out rather than drawn where the model guesses.
 */
export function drawPose(canvas, video, pose, { mirror, joints = [], view = 'front', alert = [] }) {
  const { videoWidth: vw, videoHeight: vh } = video
  if (!canvas || !vw || !vh) return
  const fit = Math.min(canvas.clientWidth / vw, canvas.clientHeight / vh) * (window.devicePixelRatio || 1)
  const width = Math.round(vw * fit)
  const height = Math.round(vh * fit)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, width, height)
  if (!pose) return

  const { landmarks } = pose
  const unit = Math.min(width, height) / 100
  const at = (i) => ({ x: (mirror ? 1 - landmarks[i].x : landmarks[i].x) * width, y: landmarks[i].y * height })
  const seen = (i) => (landmarks[i].visibility ?? 0) >= MIN_VISIBILITY

  ctx.lineCap = 'round'
  // Dark underlay first, so the skeleton reads against light clothing and walls.
  for (const [color, w] of [['rgb(0 0 0 / 0.55)', 1.3], ['#ffffff', 0.65]]) {
    ctx.strokeStyle = color
    ctx.lineWidth = w * unit
    ctx.beginPath()
    for (const [a, b] of SKELETON) {
      if (!seen(a) || !seen(b)) continue
      const p = at(a)
      const q = at(b)
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(q.x, q.y)
    }
    ctx.stroke()
  }
  if (alert.length) {
    ctx.strokeStyle = BAD
    ctx.lineWidth = 1.8 * unit
    ctx.beginPath()
    for (const [a, b] of SKELETON) {
      if (!alert.includes(a) || !alert.includes(b) || !seen(a) || !seen(b)) continue
      const p = at(a)
      const q = at(b)
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(q.x, q.y)
    }
    ctx.stroke()
  }

  ctx.strokeStyle = '#000'
  ctx.lineWidth = 0.25 * unit
  for (let i = 0; i < landmarks.length; i++) {
    if (!seen(i)) continue
    const p = at(i)
    const wrong = alert.includes(i)
    ctx.fillStyle = wrong ? BAD : LIME
    ctx.beginPath()
    ctx.arc(p.x, p.y, (wrong ? 1.8 : i < 11 ? 0.55 : 1) * unit, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }

  const angles = measureJointAngles(landmarks, joints, { aspect: vw / vh, minVisibility: MIN_VISIBILITY })
  const size = Math.max(3.4 * unit, 13 * (window.devicePixelRatio || 1))
  ctx.font = `700 ${size}px "Archivo Variable", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const name of joints) {
    for (const side of sidesToLabel(landmarks, name, view)) {
      const value = angles[name][side]
      if (value === null) continue
      const [a, b, c] = JOINTS[name][side].map(at)
      drawAngle(ctx, a, b, c, `${Math.round(value)}°`, unit, size)
    }
  }
}

/** Both sides from the front; from the side only the limb nearer the camera. */
function sidesToLabel(landmarks, joint, view) {
  if (view !== 'side') return ['left', 'right']
  const confidence = (side) => JOINTS[joint][side].reduce((sum, i) => sum + (landmarks[i].visibility ?? 0), 0)
  return confidence('left') >= confidence('right') ? ['left'] : ['right']
}

function drawAngle(ctx, a, b, c, text, unit, size) {
  const t1 = Math.atan2(a.y - b.y, a.x - b.x)
  const t2 = Math.atan2(c.y - b.y, c.x - b.x)
  let sweep = t2 - t1
  if (sweep > Math.PI) sweep -= 2 * Math.PI
  if (sweep < -Math.PI) sweep += 2 * Math.PI

  ctx.strokeStyle = LIME
  ctx.lineWidth = 0.6 * unit
  ctx.beginPath()
  ctx.arc(b.x, b.y, 4 * unit, t1, t1 + sweep, sweep < 0)
  ctx.stroke()

  const mid = t1 + sweep / 2
  const reach = 4 * unit + size * 1.3
  const x = b.x + Math.cos(mid) * reach
  const y = b.y + Math.sin(mid) * reach
  const w = ctx.measureText(text).width + size * 0.6
  ctx.fillStyle = 'rgb(0 0 0 / 0.75)'
  ctx.beginPath()
  ctx.roundRect(x - w / 2, y - size * 0.7, w, size * 1.4, size * 0.3)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.fillText(text, x, y)
}
