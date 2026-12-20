# MotionForge AI

Live body tracking for gym and martial arts practice, using only a camera. Video is processed on the
device with MediaPipe Pose Landmarker and is never recorded or uploaded. Accounts, profiles and workout
history are kept in Supabase.

## Run it

```
npm install
cp .env.example .env.local     # then fill in your Supabase project's address and publishable key
npm run dev
```

The first `dev` or `build` downloads the two pose models (15 MB) from Google into `public/mediapipe`.
Browsers allow the camera only on `localhost` or over HTTPS.

| Command | Does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` then `npm run preview` | Production build, served locally |
| `npm test` | Unit tests, and database access rules on an in-memory Postgres |
| `node supabase/tests/server.js` | Stand-in Supabase for trying the app without a project. Point `VITE_SUPABASE_URL` at `http://localhost:54321`; its emails are at `/test/mail` |
| `npm run lint` | Lint |

## What works

- Camera with device choice and clear errors
- 33-landmark skeleton and joint angles drawn live
- Positioning checks per exercise, with spoken advice
- 13 exercises. Reps are counted and holds are timed automatically, with form checks and spoken coaching
- Workout flow: calibrate, countdown, timer, sets, save
- Accounts: sign-up, login, password reset, editable profile, dashboard
- Workouts are saved on the device first, then uploaded, so none is lost without a connection
- Voluntary sharing of movement data, off by default, with an admin review page
- A personal model that learns from every session, and a shared one that learns from reviewed samples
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

### Set up Supabase

1. Create a project, then `npx supabase link --project-ref <ref>` and `npx supabase db push --remote`.
2. Copy the project URL and **publishable** key to `.env.local`, and set the same two variables where you host
   the app. Never use the secret or `service_role` key here.
3. Authentication, URL configuration: set the Site URL to your address and allow `https://<address>/**`.
   Don't push `supabase/config.jsonc` to a hosted project; it holds local addresses.
4. Authentication, SMTP: add an email sender. The built-in one only reaches members of your Supabase team.
5. Sign up in the app, then make yourself an admin in the SQL editor:

   ```sql
   insert into private.admins (user_id) select id from auth.users where email = 'you@example.com';
   ```

Every table has Row Level Security. People reach only their own rows; admins see shared samples, never who they
came from. The rules are tested in `supabase/tests/access.test.js`.

### Learning

Three things learn, from most personal to most shared:

1. **Limits.** Three corrections of the same kind move that limit toward your body, within fixed bounds
   (`src/engine/personalize.js`).
2. **Personal model** (`src/training/personalModel.js`). Each rep is recorded as body points, in memory only. On
   save, the model learns from the session and the recording is dropped. It keeps running averages of your right
   and wrong reps, so it never needs the old recordings. It has a say only while it agrees with you more often
   than the rules do, tested on each session before learning from it.
3. **Shared model** (`src/training/formModel.js`), per exercise and camera angle. Only reps that someone chose to
   share and an admin approved count. Each approval trains it again in the admin's browser, so it costs nothing.
   It is tested on people left out of training and compared with the rules. An admin can use it in workouts once
   it has 50 right and 50 wrong reps from 10 people, 80% accuracy, and beats the rules by 2 points; the database
   counts the reps and people itself. After training, about a hundred numbers replace each recording.

Holds (plank, horse stance) keep the fixed rules. If you change `src/training/features.js`, raise
`FEATURE_VERSION`: older models stop, and samples whose recording is gone can't be used for the new version.

To add an exercise: write a module like `src/exercises/lunge.js`, add it to `catalog.js` and `figures.js`, and
list it in `src/engine/movementAnalyzer.js`. Add its movement to
`src/guide/movements.js` and its steps to `src/guide/steps.js`: the moving guide is drawn from them, and tests play the
same movement to the checks. Targets and starting weights are in `src/coach/plan.js`.

## Layout

```
src/engine/      Detection, angles, positioning checks, feedback timing. No React.
src/exercises/   What each exercise needs from the camera, and its movement logic
src/guide/       The moving guide: jointed figures and the steps it explains
src/coach/       Beginner plan, targets and suggested weights
src/hooks/       Camera, detection loop, timer, stored data
src/components/  UI parts
src/pages/       One file per screen; LiveSession.jsx is the workout
src/data/        Account, workouts, samples, reviews and models: everything that talks to Supabase
src/training/    The models that learn, and what they read from a rep
supabase/        Database migrations and access tests
src/utils/       Geometry, statistics, storage, formatting
```

For Android, the built app can be wrapped with Capacitor. `lib/store.js` and `engine/speech.js` are the
only files that touch browser storage and audio, so they are the ones to replace with native versions.

Positioning thresholds are in `engine/positionCheck.js`; an exercise overrides them with `positioning`.
