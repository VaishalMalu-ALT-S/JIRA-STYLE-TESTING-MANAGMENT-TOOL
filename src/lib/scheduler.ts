// Deterministic scheduling: the same input always yields the same proposal. Times are the planner's local time.
export type Priority = 'low' | 'medium' | 'high' | 'critical'
export interface Job { caseId: string; minutes: number; priority: Priority; skill?: string; dependsOn?: string | null; defectId?: string | null }
export interface Tester { id: string; skills: string[]; leaves: { start: string; end: string }[] }
export interface Busy { assigneeId: string; start: Date; end: Date }
export interface Calendar { from: Date; until: Date; workDays: number[]; dayStart: string; dayEnd: string; holidays: string[] }
export interface Slot { caseId: string; assigneeId: string; start: Date; end: Date; defectId: string | null }
export interface Plan { slots: Slot[]; unplaced: { caseId: string; reason: string }[]; utilization: Record<string, number> }

const RANK: Record<Priority, number> = { critical: 0, high: 1, medium: 2, low: 3 }

export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const at = (day: Date, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m)
}

function workingWindows(c: Calendar) {
  const out: { day: string; start: Date; end: Date }[] = []
  for (let d = new Date(c.from.getFullYear(), c.from.getMonth(), c.from.getDate()); d <= c.until; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    // work_days uses ISO numbering: Monday = 1 ... Sunday = 7
    if (!c.workDays.includes(d.getDay() || 7) || c.holidays.includes(isoDay(d))) continue
    const start = new Date(Math.max(at(d, c.dayStart).getTime(), c.from.getTime()))
    const end = at(d, c.dayEnd)
    if (start < end) out.push({ day: isoDay(d), start, end })
  }
  return out
}

/** Retests first, then priority, while every dependency is placed before the test that needs it. */
function order(jobs: Job[]) {
  const sorted = [...jobs].sort((a, b) =>
    Number(!!b.defectId) - Number(!!a.defectId) || RANK[a.priority] - RANK[b.priority] || a.caseId.localeCompare(b.caseId))
  const byId = new Map(sorted.map((j) => [j.caseId, j]))
  const seen = new Set<string>()
  const out: Job[] = []
  const visit = (j: Job) => {
    if (seen.has(j.caseId)) return
    seen.add(j.caseId)
    const dep = j.dependsOn ? byId.get(j.dependsOn) : undefined
    if (dep) visit(dep)
    out.push(j)
  }
  sorted.forEach(visit)
  return out
}

export function propose(jobs: Job[], testers: Tester[], busy: Busy[], cal: Calendar): Plan {
  const windows = workingWindows(cal)
  const taken = [...busy]
  const slots: Slot[] = []
  const unplaced: Plan['unplaced'] = []
  const load: Record<string, number> = Object.fromEntries(testers.map((t) => [t.id, 0]))

  const earliest = (t: Tester, ms: number, notBefore: number) => {
    for (const w of windows) {
      if (t.leaves.some((l) => w.day >= l.start && w.day <= l.end)) continue
      let cursor = Math.max(w.start.getTime(), notBefore)
      const clashes = taken.filter((b) => b.assigneeId === t.id && b.end > w.start && b.start < w.end).sort((a, b) => +a.start - +b.start)
      for (const b of clashes) {
        if (cursor + ms <= b.start.getTime()) break
        cursor = Math.max(cursor, b.end.getTime())
      }
      if (cursor + ms <= w.end.getTime()) return cursor
    }
    return null
  }

  for (const job of order(jobs)) {
    const skilled = testers.filter((t) => !job.skill || t.skills.some((s) => s.toLowerCase() === job.skill!.toLowerCase()))
    if (!skilled.length) { unplaced.push({ caseId: job.caseId, reason: `No tester has the skill "${job.skill}"` }); continue }
    let notBefore = cal.from.getTime()
    if (job.dependsOn && jobs.some((j) => j.caseId === job.dependsOn)) {
      const dep = slots.find((s) => s.caseId === job.dependsOn)
      if (!dep) { unplaced.push({ caseId: job.caseId, reason: 'Its dependency could not be scheduled' }); continue }
      notBefore = dep.end.getTime()
    }
    const ms = job.minutes * 60_000
    const options = skilled
      .map((t) => ({ t, start: earliest(t, ms, notBefore) }))
      .filter((o): o is { t: Tester; start: number } => o.start !== null)
      .sort((a, b) => a.start - b.start || load[a.t.id] - load[b.t.id] || a.t.id.localeCompare(b.t.id))
    if (!options.length) { unplaced.push({ caseId: job.caseId, reason: 'No free slot before the deadline (a test must fit within one working day)' }); continue }
    const { t, start } = options[0]
    const slot = { caseId: job.caseId, assigneeId: t.id, start: new Date(start), end: new Date(start + ms), defectId: job.defectId ?? null }
    slots.push(slot)
    taken.push({ assigneeId: t.id, start: slot.start, end: slot.end })
    load[t.id] += job.minutes
  }

  const utilization = Object.fromEntries(testers.map((t) => {
    const capacity = windows.filter((w) => !t.leaves.some((l) => w.day >= l.start && w.day <= l.end))
      .reduce((sum, w) => sum + (w.end.getTime() - w.start.getTime()) / 60_000, 0)
    const used = taken.filter((b) => b.assigneeId === t.id && b.start >= cal.from && b.start <= cal.until)
      .reduce((sum, b) => sum + (b.end.getTime() - b.start.getTime()) / 60_000, 0)
    return [t.id, capacity ? Math.round((used / capacity) * 100) : 0]
  }))
  return { slots, unplaced, utilization }
}

/** Next due date for a recurring test: the first working day on or after last run + interval. */
export function nextDueDate(lastRun: Date, intervalDays: number, workDays: number[], holidays: string[]) {
  let d = new Date(lastRun.getFullYear(), lastRun.getMonth(), lastRun.getDate() + intervalDays)
  for (let i = 0; i < 370 && (!workDays.includes(d.getDay() || 7) || holidays.includes(isoDay(d))); i++)
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
  return d
}
