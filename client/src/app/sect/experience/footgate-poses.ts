/** Landing centres and world yaw, shared with the vegetation worker. */
export const FOOTGATE_POSE = {
  gate: [0, 40, -38.5, 0],
  mirror: [-55.570543, 69.6, -219.86141, -1.09639644],
  mission: [-98.724094, 139.6, -651.590062, -0.88312507],
  library: [93.398772, 164.6, -801.770991, 0.74614591],
  abode: [143.620515, 249.6, -1370.46813, 0.86217005],
} satisfies Record<string, [x: number, y: number, z: number, yaw: number]>;

/** The lawn continues 40 cm below the paving. Exclude the buried roots
 * at the two upper courts, gate platforms and garden landings. */
export function landingFootprint(id: string) {
  if (id === "formation") {
    // formation.py R_PLAZA, APRON_HW and APRON_Y. The 14 m front
    // apron points down the stair to the scroll, the 12 m one away.
    const scale = 1 / Math.hypot(190, 150);
    return (x: number, y: number, z: number) => {
      if (Math.abs(y-219.6) > .21) return false;
      const a = x - 65, b = z + 1195;
      if (a*a + b*b <= 50.2**2) return true;
      const along = (150*b - 190*a)*scale;
      const across = Math.abs(150*a + 190*b)*scale;
      return Math.abs(along) < 62.2 && across < (along > 0 ? 7.2 : 6.2);
    };
  }
  if (id === "scroll") {
    // Grass grows immediately under the paving from the sword court
    // to the lower landing. Allow for the width of the windblown tips.
    const scale = 1 / Math.hypot(190, 150);
    return (x: number, y: number, z: number) => {
      if (y < 203.5 || y > 205.5) return false;
      const a = x + 125, b = z + 1045;
      // The same local frame as pavilionSpace. The broad terrace and
      // the 6 m entry path are offset from the axis of the exit stairs.
      if (Math.abs(y-204.6) <= .21) {
        const u = .73279349*a - .6804511*b, v = -.6804511*a - .73279349*b;
        if (Math.abs(u) < 27.2 && v > -19.2 && v < 24.2) return true;
        if (Math.abs(u-12) < 3.2 && v > -44.2 && v < -19) return true;
      }
      if (x < -108 || x > -79 || z > -1056 || z < -1085) return false;
      const along = (190*a - 150*b)*scale, across = Math.abs(150*a + 190*b)*scale;
      return along > 26.7 && along < 52.2 && across < (along > 42.4 ? 3.91 : 3.28);
    };
  }
  if (!Object.hasOwn(FOOTGATE_POSE, id)) return;
  const [px, py, pz, yaw] = FOOTGATE_POSE[id as keyof typeof FOOTGATE_POSE];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const mirror = id === "mirror", abode = id === "abode";
  return (x: number, y: number, z: number) => {
    if (y < py - 1.6 || y > py + 0.9) return false;
    if (mirror && z > -141 && z < -132 && x > -79.5 && x < -72.45) return true;
    const dx = x - px, dz = z - pz;
    if (Math.abs(dx) > 15 || Math.abs(dz) > 15) return false;
    const across = Math.abs(c * dx - s * dz), along = s * dx + c * dz;
    if (across < 5.83 && Math.abs(along) < 2.74) return true;
    if (along <= 2.2 || (!mirror && !abode)) return false;
    if (along < 10.3 && across < 3.22) return true;
    return abode && along < 14.6 && across < 1.5;
  };
}
