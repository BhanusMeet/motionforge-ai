// Puts everything MediaPipe needs under public/, so the app never calls a CDN at runtime.
// Runs automatically before `dev` and `build`; does nothing when the files are already there.
import { copyFile, mkdir, rename, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const wasmSrc = join(root, 'node_modules/@mediapipe/tasks-vision/wasm')
const wasmOut = join(root, 'public/mediapipe/wasm')
const modelOut = join(root, 'public/mediapipe/models')

const WASM_FILES = [
  'vision_wasm_internal.js',
  'vision_wasm_internal.wasm',
  'vision_wasm_module_internal.js',
  'vision_wasm_module_internal.wasm',
]
// Pinned version ("/1/") with the published byte sizes, to catch truncated downloads.
const MODELS = { lite: 5777746, full: 9398198 }

const sizeOf = (path) => stat(path).then((s) => s.size, () => -1)

await mkdir(wasmOut, { recursive: true })
await mkdir(modelOut, { recursive: true })

for (const file of WASM_FILES) {
  const from = join(wasmSrc, file)
  const to = join(wasmOut, file)
  if ((await sizeOf(from)) !== (await sizeOf(to))) await copyFile(from, to)
}

for (const [variant, bytes] of Object.entries(MODELS)) {
  const name = `pose_landmarker_${variant}.task`
  const to = join(modelOut, name)
  if ((await sizeOf(to)) === bytes) continue
  const url = `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${variant}/float16/1/${name}`
  console.log(`Downloading ${name} (${(bytes / 1e6).toFixed(1)} MB)`)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url} returned ${res.status}`)
  const data = Buffer.from(await res.arrayBuffer())
  if (data.length !== bytes) throw new Error(`${name}: expected ${bytes} bytes, got ${data.length}`)
  await writeFile(`${to}.part`, data)
  await rename(`${to}.part`, to)
}
