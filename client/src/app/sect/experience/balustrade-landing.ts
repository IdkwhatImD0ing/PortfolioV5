// areas/mirror.py, _landings. The two sloping flights are in a stone
// primitive, outside the flat paving chart traced by walks(). Include the
// three 33 cm treads and both cheek walls in the path's plant exclusions.
const length = Math.hypot(95,185);
const c = 185/length, s = 95/length;

export function mirrorSteps() {
  if (typeof window !== "undefined" && /[?&]mirrorSteps=0\b/.test(window.location.search)) return;
  return (x: number, z: number) => {
    const u = (x+95)*c - (z+185)*s;
    const v = -(x+95)*s - (z+185)*c;
    // A 5 m flight with a little clearance for jutting chips and leaves.
    // Keep the coping along the exposed ends of the 7 m and 6 m aprons.
    return (Math.abs(u+5)<2.78 && v< -50.46 && v> -51.81) ||
      (Math.abs(v-13)<2.78 && u>46.96 && u<48.31);
  };
}
