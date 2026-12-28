import type { App } from './index.ts';
import type { Ms } from './types.ts';

/**
 * Starts the timers next to the server and hands back a function that stops
 * them. Errors are in the log already when they get here.
 */
export function startJobs(app: App): () => void {
  const every = (gap: Ms, job: () => Promise<unknown>) =>
    setInterval(() => void job().catch(() => {}), gap);

  const timers = [
    every(app.settings.holdsEvery, app.releaseHolds),
    every(app.settings.remindersEvery, app.runReminders),
    every(app.settings.refundsEvery, app.retryRefunds),
  ];
  return () => {
    for (const timer of timers) clearInterval(timer);
  };
}
