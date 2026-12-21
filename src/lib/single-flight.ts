/**
 * Share one running job between callers that ask for the same thing at the same
 * time: the second caller gets the first one's promise instead of repeating the work
 * (and the external request behind it). The entry goes away when the job settles.
 */
export function singleFlight<T>(flights: Map<string, Promise<T>>, key: string, job: () => Promise<T>): Promise<T> {
  const running = flights.get(key);
  if (running) return running;
  const run = job().finally(() => flights.delete(key));
  flights.set(key, run);
  return run;
}
