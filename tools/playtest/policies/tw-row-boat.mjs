// The same outing as tw-row, in the rowboat: a shorter trip (she is a slower boat), a nearer mark.
import scull from './tw-row.mjs';
export default { ...scull, name: 'tw-row-boat', describe: 'Swim to the float, board the rowboat by raising both arms, row out round a mark 45 m off and back, and step off.', goal: { boat: 'rowboat', mark: { x: 12, z: 34 }, spm: 26 } };
