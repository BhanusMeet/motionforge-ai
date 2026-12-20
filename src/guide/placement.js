/** Where to be for the camera, for this exercise and angle: { short, text }. Shown and read out before a workout. */
export function getPlacement(exercise, view) {
  if (exercise.floor) {
    return {
      short: 'Side-on, whole body in view',
      text: 'Get down side-on, so the camera sees your whole body from head to feet. Turn the phone sideways to fit it all in.',
    }
  }
  return view === 'side'
    ? { short: 'Stand side-on', text: 'Stand side-on, so the camera sees your profile.' }
    : { short: 'Face the camera', text: 'Stand facing the camera.' }
}
