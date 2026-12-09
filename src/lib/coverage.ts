/** Latest result per test case; runs must be ordered oldest first. */
export const latestResults = (runs: { test_case_id: string; result: string }[]) => new Map(runs.map((r) => [r.test_case_id, r.result]))

export type Coverage = 'covered' | 'failing' | 'in_progress' | 'not_covered'

export function coverageOf(results: (string | undefined)[]): Coverage {
  if (!results.length) return 'not_covered'
  if (results.some((r) => r === 'fail' || r === 'blocked')) return 'failing'
  return results.every((r) => r === 'pass') ? 'covered' : 'in_progress'
}
