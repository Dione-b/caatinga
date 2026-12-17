/**
 * Formats a duration for progress lines such as `Contract built: counter (12.3s)`.
 * Under a minute it shows tenths of a second; from a minute up, minutes and whole seconds.
 */
export function formatElapsed(milliseconds: number): string {
  const safe = Math.max(0, milliseconds);

  if (safe < 60_000) {
    return `${(Math.round(safe / 100) / 10).toFixed(1)}s`;
  }

  const totalSeconds = Math.round(safe / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}
