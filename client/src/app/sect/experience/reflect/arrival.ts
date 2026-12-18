import { sliceBudget, yieldToBrowser, type SliceOptions } from "../prepare";

/** The moving flight can tighten the budget during an arrival.
 * Release an aborted iterator at the next slice boundary. */
export async function assembleGarden(steps: Generator<void>, slice: SliceOptions) {
  if (slice.signal?.aborted) return;
  const now = slice.now ?? (() => performance.now());
  const budget = sliceBudget(slice.budgetMs);
  const pause = slice.pause ?? yieldToBrowser;
  for (;;) {
    const ms = budget();
    const deadline = now() + (ms > 5 ? ms : Math.min(ms, 2));
    do {
      if (steps.next().done) return;
    } while (now() < deadline);
    await pause();
    if (slice.signal?.aborted) {
      steps.return(undefined);
      return;
    }
  }
}
