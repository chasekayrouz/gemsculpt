import dog from './model/dog.js';

// One level for the demo.
// - title: the secret name, revealed only when the sculpture is complete.
// - defaultView: starting yaw/pitch in radians.
// - colorNames: neutral gem names for the UI (the palette's own names would
//   give the picture away, e.g. "pink tongue").
// - secret: surface voxels disguised as `disguise` until the reveal. Here,
//   the name lettered on the cushion (dark voxels in the cushion's height).
export const levels = [
  {
    ...dog,
    title: 'Olly',
    hiddenTitle: 'Mystery',
    defaultView: { yaw: -0.32, pitch: 0.24 },
    colorNames: ['golden', 'cream', 'amber', 'espresso', 'rosewood', 'pink', 'blue', 'cherry'],
    secret: (v) => v.c === 3 && v.y <= 6,
    disguise: 6,
  },
];
