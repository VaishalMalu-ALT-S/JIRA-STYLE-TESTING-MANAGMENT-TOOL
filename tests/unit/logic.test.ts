import { describe, expect, it } from 'vitest'
import { detectColumns, groupRows, jsonToRows, validate } from '../../src/lib/importer'
import { nextDueDate, propose, type Calendar, type Job, type Tester } from '../../src/lib/scheduler'
import { toCsv } from '../../src/lib/csv'

// Monday 4 January 2027
const cal: Calendar = { from: new Date(2027, 0, 4, 0, 0), until: new Date(2027, 0, 8, 23, 59), workDays: [1, 2, 3, 4, 5], dayStart: '09:00', dayEnd: '17:00', holidays: [] }
const t = (id: string, extra: Partial<Tester> = {}): Tester => ({ id, skills: [], leaves: [], ...extra })
const job = (caseId: string, extra: Partial<Job> = {}): Job => ({ caseId, minutes: 240, priority: 'medium', ...extra })

describe('scheduler', () => {
  it('is deterministic and orders retests, then priority', () => {
    const jobs = [job('low', { priority: 'low' }), job('crit', { priority: 'critical' }), job('retest', { defectId: 'd' })]
    const a = propose(jobs, [t('a')], [], cal)
    expect(a.slots.map((s) => s.caseId)).toEqual(['retest', 'crit', 'low'])
    expect(propose([...jobs].reverse(), [t('a')], [], cal)).toEqual(a)
  })
  it('skips holidays and leave and avoids existing bookings', () => {
    const plan = propose([job('x')], [t('a', { leaves: [{ start: '2027-01-05', end: '2027-01-05' }] })],
      [{ assigneeId: 'a', start: new Date(2027, 0, 6, 9), end: new Date(2027, 0, 6, 14) }], { ...cal, holidays: ['2027-01-04'] })
    expect(plan.slots[0].start).toEqual(new Date(2027, 0, 7, 9))
  })
  it('places dependencies first and reports what cannot fit', () => {
    const plan = propose([job('b', { priority: 'critical', dependsOn: 'a' }), job('a'), job('huge', { minutes: 600 }), job('sec', { skill: 'security' })], [t('1'), t('2')], [], cal)
    const by = Object.fromEntries(plan.slots.map((s) => [s.caseId, s]))
    expect(by.b.start.getTime()).toBeGreaterThanOrEqual(by.a.end.getTime())
    expect(plan.unplaced.map((u) => u.caseId).sort()).toEqual(['huge', 'sec'])
    expect(plan.utilization['1']).toBeGreaterThan(0)
  })
  it('moves the next due date to a working day', () => {
    expect(nextDueDate(new Date(2027, 0, 4), 5, [1, 2, 3, 4, 5], ['2027-01-11'])).toEqual(new Date(2027, 0, 12))
  })
})

describe('importer', () => {
  const rows = [
    { 'Test Case': 'Login', Step: 'open', 'Expected Result': 'ok', Priority: 'High' },
    { 'Test Case': '', Step: 'submit', 'Expected Result': 'in', Priority: '' },
    { 'Test Case': 'Logout', Step: '', 'Expected Result': '', Priority: 'urgent' },
    { 'Test Case': 'login', Step: 'again', 'Expected Result': '', Priority: '' },
  ]
  const map = detectColumns(Object.keys(rows[0]))
  it('detects columns and groups steps', () => {
    expect(map).toMatchObject({ title: 'Test Case', step_action: 'Step', step_expected: 'Expected Result' })
    expect(groupRows(rows, map).map((c) => [c.title, c.steps.length, c.row])).toEqual([['Login', 2, 2], ['Logout', 0, 4], ['login', 1, 5]])
  })
  it('separates invalid and duplicate cases', () => {
    const out = validate(groupRows(rows, map), { titles: ['LOGIN'], modules: [], requirements: [] })
    expect(out[0]).toMatchObject({ errors: [], duplicate: true })
    expect(out[1].errors).toHaveLength(2)
    expect(out[2].errors).toContain('Duplicate title within this file')
  })
  it('flattens nested JSON steps', () => {
    expect(jsonToRows([{ title: 'A', steps: [{ action: '1' }, { action: '2' }] }])).toHaveLength(2)
    expect(() => jsonToRows({})).toThrow()
  })
  it('neutralises spreadsheet formulas in CSV exports', () => {
    expect(toCsv([{ a: '=HYPERLINK("x")', b: 'q,"r"', c: -5 }])).toBe('a,b,c\r\n"\'=HYPERLINK(""x"")","q,""r""",-5')
  })
})
