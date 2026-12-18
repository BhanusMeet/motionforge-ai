# MotionForge AI

Live body tracking for gym and martial arts practice, using only a camera. Video is processed on the
device with MediaPipe Pose Landmarker and is never recorded or uploaded.

## Run it

```
npm install
npm run dev
```

The first `dev` or `build` downloads the two pose models (15 MB) from Google into `public/mediapipe`.
After that the app works offline. Browsers allow the camera only on `localhost` or over HTTPS.

| Command | Does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` then `npm run preview` | Production build, served locally |
| `npm test` | Unit tests |
| `npm run lint` | Lint |

## What works

- Camera with device choice and clear errors
- 33-landmark skeleton and joint angles drawn live
- Positioning checks per exercise, with spoken advice
- Bodyweight squat: automatic rep counting, depth gauge, form checks and spoken coaching
- Workout flow: calibrate, countdown, timer, sets, save
- Progress, records, history and form trend from saved workouts

Other exercises have tracking only; reps are counted by hand, and the app says so. Push-up and lunge
analysis is next.

### Squat analysis

Depth is how far the hips drop toward knee height, measured against your own standing position. Every rep is
marked right or wrong, and the body part at fault turns red.

- Side view: depth, forward lean, heels, hips rising first, bending over instead of squatting, tempo
- Front view: depth, knees caving in, shoulder tilt, sideways shift, foot spacing, tempo

Limits are in `SQUAT_THRESHOLDS` in `src/exercises/squat.js`. A rounded back can't be detected, because the
model has no landmarks along the spine.

### Hands-free

One hand held above the head for about 2 seconds starts the workout, ends a set and pauses, or resumes
(`src/engine/handRaise.js`).

### Profiles and learning

Each person has their own weight, height, level, history and limits. After a workout they can correct each
verdict. Three corrections of the same kind move that limit toward their body, within fixed bounds
(`src/engine/personalize.js`). This adjusts limits; it doesn't retrain the pose model. Measurements and
corrections for every rep can be exported from Settings, as a dataset for training a form model later.

To add an exercise: write a module with its own `createAnalyzer`, then list it in
`src/engine/movementAnalyzer.js`. `src/testing/` holds simulated movement for tests and is never in the app.

## Layout

```
src/engine/      Detection, angles, positioning checks, feedback timing. No React.
src/exercises/   What each exercise needs from the camera; analyzers will go here.
src/hooks/       Camera, detection loop, timer, stored data
src/components/  UI parts
src/pages/       One file per screen; LiveSession.jsx is the workout
src/utils/       Geometry, statistics, storage, formatting
```

For Android, the built app can be wrapped with Capacitor. `utils/storage.js` and `engine/speech.js` are the
only files that touch browser storage and audio, so they are the ones to replace with native versions.

Positioning thresholds are in `engine/positionCheck.js`; an exercise overrides them with `positioning`.
