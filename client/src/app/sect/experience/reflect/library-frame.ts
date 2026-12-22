import { FOOTGATE_POSE } from "../footgate-poses";

/** Both walks use the same coordinates. +z looks out into the valley.
 * The inner balustrade follows the terrace curve between the two gates. */
function axis(ox: number, oz: number, angle: number) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return {
    angle, c, s,
    point: (x: number, z: number, y: number) => ({ x: ox+c*x-s*z, y, z: oz+s*x+c*z }),
  };
}

const [x,,z,yaw] = FOOTGATE_POSE.library;
export const gallery = axis(x,z,Math.PI-yaw);
export const arrival = axis(87.12557,-745.71847,Math.atan2(275,140));
export type Walk = typeof gallery;

export function postLine(site: Walk, hand: number, span: number) {
  if (site===arrival) return 6.30;
  const d = span-6.6;
  return hand<0 ? .846-.17*d-.010*d*d : 1.32-.097*d-.0103*d*d;
}
