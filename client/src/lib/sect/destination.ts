/**
 * Which of the old scene's chunks a settled place is made of (settle.ts says when they are all in). Only
 * the old streamer asks.
 */
import { gapToRange, planChunks, windowCentreAt, type PlanInput } from "./chunks";

/**
 * The chunks a camera resting at `input.frame` draws once streaming there has run its course: those
 * the plan at rest (planChunks with no jump target, nobody looking back) needs, keeps (resident, or
 * still loading and not cancelled: a prefetch under way) or loads whose need range holds the frame,
 * and its prefetch too when the budget fetches ahead at rest (`fetchAhead`: a prefetch whose need
 * range holds the frame is drawn there once it arrives). Handover chunks are not among them: they
 * stay only until the others are ready. `around`: only areas at most that many places from the
 * frame's own (lib/sect/chunks.ts windowCentreAt) in flight order are wanted (the others the plan
 * keeps stream in after; absent: all).
 * `leaving`: the resident chunks ready and drawn at the frame now that the plan does not keep (they
 * go, and the backdrop's stand-ins show in their place).
 */
export function destinationChunks(
  input: Omit<PlanInput, "target" | "lookingBack">,
  fetchAhead: boolean,
  around = Infinity,
): { want: string[]; leaving: string[] } {
  const plan = planChunks({ ...input, target: null, lookingBack: false });
  const margin = input.window?.drawMargin ?? 0;
  const byId = new Map(input.chunks.map((c) => [c.id, c]));
  const holds = (id: string) => {
    const c = byId.get(id);
    return c !== undefined && gapToRange(input.frame, c.need) <= margin;
  };
  const order = new Map(input.chunks.map((c, i) => [c.id, i]));
  const here = windowCentreAt(input.chunks, input.frame);
  const near = (id: string) => Math.abs((order.get(id) ?? Infinity) - here) <= around;
  const handover = new Set(plan.handover);
  const cancel = new Set(plan.cancel);
  const kept = [...input.loading].filter((id) => !cancel.has(id));
  // Everything drawn there once streaming has run its course, and of that what the wait covers.
  const drawn = new Set<string>();
  for (const id of [...plan.need, ...plan.keep, ...kept, ...(fetchAhead && plan.prefetch ? [plan.prefetch] : [])]) {
    if (!handover.has(id) && holds(id)) drawn.add(id);
  }
  const want = [...drawn].filter(near);
  const sorted = (ids: Iterable<string>) => [...ids].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  const ready = input.ready ?? input.resident;
  const leaving = [...input.resident].filter((id) => ready.has(id) && holds(id) && !drawn.has(id));
  return { want: sorted(want), leaving: sorted(leaving) };
}
