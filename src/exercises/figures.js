/**
 * Illustrated positions for each exercise, on a 100 x 100 grid with the floor at y = 92.
 * Drawings only: they are not detection output and not target angles.
 * Limbs run shoulder-elbow-wrist and hip-knee-ankle-toe. `arc` marks the joint that does the work.
 */

const mirror = (points) => points.map(([x, y]) => [100 - x, y])
const front = ({ head, arm, leg, ...rest }) => ({ head, arms: [arm, mirror(arm)], legs: [leg, mirror(leg)], front: true, ...rest })

const STANDING_LEG = [[43, 54], [42, 72], [42, 88], [37, 91]]

export const FIGURES = {
  squat: {
    head: [57, 22],
    arms: [[[50, 34], [64, 39], [78, 37]]],
    legs: [[[34, 60], [58, 64], [48, 88], [60, 91]]],
    arc: 'knee',
  },
  'goblet-squat': front({
    head: [50, 19], arm: [[40, 32], [36, 47], [46, 40]], leg: [[43, 58], [27, 66], [32, 87], [26, 91]],
    weights: [[50, 40, 5]], arc: 'knee',
  }),
  pushup: {
    head: [84, 54],
    arms: [[[73, 62], [60, 70], [73, 89]]],
    legs: [[[47, 69], [29, 76], [12, 82], [13, 91]]],
    arc: 'elbow',
  },
  lunge: {
    head: [50, 13],
    arms: [[[50, 27], [43, 41], [53, 52]]],
    legs: [[[50, 56], [73, 62], [71, 88], [82, 91]], [[50, 56], [44, 82], [21, 84], [20, 91]]],
    arc: 'knee',
  },
  'glute-bridge': {
    head: [10, 84],
    arms: [[[22, 86], [35, 89], [48, 90]]],
    legs: [[[50, 64], [73, 50], [74, 87], [86, 91]]],
    arc: 'hip',
  },
  'jumping-jack': front({
    head: [50, 20], arm: [[41, 33], [28, 23], [20, 8]], leg: [[44, 57], [34, 73], [26, 88], [20, 91]],
    arc: 'shoulder',
  }),
  'bicep-curl': front({
    head: [50, 12], arm: [[40, 26], [35, 44], [37, 29]], leg: STANDING_LEG,
    weights: [[37, 27, 4], [63, 27, 4]], arc: 'elbow',
  }),
  'shoulder-press': front({
    head: [50, 21], arm: [[40, 33], [28, 24], [33, 7]], leg: [[43, 58], [42, 74], [42, 88], [37, 91]],
    weights: [[33, 5, 4], [67, 5, 4]], arc: 'elbow',
  }),
  'lateral-raise': front({
    head: [50, 12], arm: [[40, 27], [26, 29], [11, 28]], leg: STANDING_LEG,
    weights: [[10, 28, 4], [90, 28, 4]], arc: 'shoulder',
  }),
  'romanian-deadlift': {
    head: [76, 32],
    arms: [[[64, 39], [63, 54], [62, 68]]],
    legs: [[[36, 50], [50, 69], [46, 88], [58, 91]]],
    weights: [[62, 69, 5]], arc: 'hip',
  },
  plank: {
    head: [85, 61],
    arms: [[[73, 67], [73, 90], [88, 90]]],
    legs: [[[48, 73], [30, 78], [12, 83], [13, 91]]],
    arc: 'hip',
  },
  'horse-stance': front({
    head: [50, 22], arm: [[40, 35], [32, 49], [43, 54]], leg: [[43, 62], [23, 65], [24, 87], [17, 91]],
    arc: 'knee',
  }),
  'front-kick': {
    head: [38, 14],
    arms: [[[37, 28], [47, 38], [56, 28]]],
    legs: [[[42, 55], [63, 46], [84, 40], [87, 31]], [[42, 55], [43, 73], [39, 88], [50, 91]]],
    arc: 'knee',
  },
}
