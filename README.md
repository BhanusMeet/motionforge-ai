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
- 13 exercises. Reps are counted and holds are timed automatically, with form checks and spoken coaching
- Workout flow: calibrate, countdown, timer, sets, save
- Progress, records, history and form trend from saved workouts

### Exercise analysis

Each exercise has its own module in `src/exercises/`: what to measure, its start position, its limits and its
faults. `src/engine/analyzers.js` holds the parts they share (smoothing, timing, scoring).

| Exercise | Checked besides range and speed |
| --- | --- |
| Push-up, plank | Hips sagging or too high |
| Lunge | Forward lean, step length |
| Glute bridge | Feet too far away |
| Jumping jack | Foot width (speed isn't judged) |
| Bicep curl | Elbows drifting; body swing from the side only |
| Shoulder press | Uneven arms, tilted shoulders |
| Lateral raise | Bent elbows, raising too high, uneven arms, tilted shoulders |
| Romanian deadlift | Too much knee bend, weight away from the legs |
| Horse stance | Knees, lean, shoulder tilt, height (experimental) |
| Front kick | Knee lift, leg extension, lean (experimental; speed isn't judged) |

All of these are checked against simulated movement in `src/exercises/movements.test.js`. The limits still need
tuning with real people.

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

To add an exercise: write a module like `src/exercises/lunge.js`, add it to `catalog.js` and `figures.js`, and
list it in `src/engine/movementAnalyzer.js`. `src/testing/` holds simulated movement for tests and is never in the app.

## Layout

```
src/engine/      Detection, angles, positioning checks, feedback timing. No React.
src/exercises/   What each exercise needs from the camera, and its movement logic
src/hooks/       Camera, detection loop, timer, stored data
src/components/  UI parts
src/pages/       One file per screen; LiveSession.jsx is the workout
src/utils/       Geometry, statistics, storage, formatting
```

For Android, the built app can be wrapped with Capacitor. `utils/storage.js` and `engine/speech.js` are the
only files that touch browser storage and audio, so they are the ones to replace with native versions.

Positioning thresholds are in `engine/positionCheck.js`; an exercise overrides them with `positioning`.
