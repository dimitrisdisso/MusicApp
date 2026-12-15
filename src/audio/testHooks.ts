/**
 * Test seam (web preview only). An e2e harness sets `globalThis.__ETUDE_TEST__ = true` before load.
 * Runners then publish what they are currently asking (so tests can answer correctly) and the web
 * engine swaps getUserMedia for a synthetic real-time microphone that feeds the real MicPipeline.
 * Inert unless the flag is set.
 */
export const testing = (): boolean => !!(globalThis as any).__ETUDE_TEST__;
export function publish(key: string, value: unknown) {
  if (testing()) ((globalThis as any).__etude ||= {})[key] = value;
}
