export const FIELDS = ['title', 'module', 'requirement', 'priority', 'type', 'est_minutes', 'preconditions', 'step_action', 'step_expected'] as const
export type Field = (typeof FIELDS)[number]
export type Mapping = Partial<Record<Field, string>>
export type Row = Record<string, string>
export interface ImportCase {
  row: number; title: string; module: string; requirement: string; priority: string; type: string; est_minutes: string; preconditions: string
  steps: { action: string; expected: string }[]
}
export interface CheckedCase extends ImportCase { errors: string[]; duplicate: boolean }

const ALIASES: Record<Field, string[]> = {
  title: ['title', 'testcase', 'testcasetitle', 'testname', 'name', 'scenario'],
  module: ['module', 'component', 'feature'],
  requirement: ['requirement', 'requirementcode', 'reqid'],
  priority: ['priority'],
  type: ['type', 'testtype'],
  est_minutes: ['estminutes', 'duration', 'estimatedminutes', 'estimate'],
  preconditions: ['preconditions', 'precondition'],
  step_action: ['stepaction', 'step', 'action', 'teststep', 'steps'],
  step_expected: ['stepexpected', 'expected', 'expectedresult'],
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export function detectColumns(headers: string[]): Mapping {
  const map: Mapping = {}
  for (const f of FIELDS) {
    const hit = ALIASES[f].map((a) => headers.find((h) => norm(h) === a)).find(Boolean)
    if (hit) map[f] = hit
  }
  return map
}

/** A row with a title starts a case; following rows with a blank or equal title add steps to it. */
export function groupRows(rows: Row[], map: Mapping): ImportCase[] {
  const get = (r: Row, f: Field) => (map[f] ? String(r[map[f]!] ?? '').trim() : '')
  const cases: ImportCase[] = []
  rows.forEach((r, i) => {
    if (Object.values(r).every((v) => !String(v ?? '').trim())) return
    const title = get(r, 'title')
    let current = cases.at(-1)
    if (!current || (title && title.toLowerCase() !== current.title.toLowerCase())) {
      current = {
        row: i + 2, title, module: get(r, 'module'), requirement: get(r, 'requirement'), priority: get(r, 'priority').toLowerCase(),
        type: get(r, 'type').toLowerCase(), est_minutes: get(r, 'est_minutes'), preconditions: get(r, 'preconditions'), steps: [],
      }
      cases.push(current)
    }
    const action = get(r, 'step_action')
    if (action) current.steps.push({ action, expected: get(r, 'step_expected') })
  })
  return cases
}

const PRIORITIES = ['low', 'medium', 'high', 'critical']
const TYPES = ['functional', 'regression', 'smoke', 'integration', 'performance', 'security', 'usability']

/** Preview checks. The database repeats them; this only lets the user fix problems before importing. */
export function validate(cases: ImportCase[], known: { titles: string[]; modules: string[]; requirements: string[] }): CheckedCase[] {
  const lower = (xs: string[]) => new Set(xs.map((x) => x.toLowerCase()))
  const titles = lower(known.titles), modules = lower(known.modules), reqs = lower(known.requirements)
  const inFile = new Set<string>()
  return cases.map((c) => {
    const errors: string[] = []
    const key = c.title.toLowerCase()
    if (!c.title) errors.push('Title is required')
    if (!c.steps.length) errors.push('At least one step is required')
    if (c.priority && !PRIORITIES.includes(c.priority)) errors.push(`Invalid priority "${c.priority}"`)
    if (c.type && !TYPES.includes(c.type)) errors.push(`Invalid type "${c.type}"`)
    if (c.est_minutes && !(/^\d+$/.test(c.est_minutes) && +c.est_minutes >= 1 && +c.est_minutes <= 2400)) errors.push('Duration must be 1-2400 minutes')
    if (c.module && !modules.has(c.module.toLowerCase())) errors.push(`Unknown module "${c.module}"`)
    if (c.requirement && !reqs.has(c.requirement.toLowerCase())) errors.push(`Unknown requirement "${c.requirement}"`)
    if (key && inFile.has(key)) errors.push('Duplicate title within this file')
    inFile.add(key)
    return { ...c, errors, duplicate: titles.has(key) }
  })
}

/** JSON may be flat rows or cases with a nested "steps" array. */
export function jsonToRows(data: unknown): Row[] {
  if (!Array.isArray(data)) throw new Error('JSON must be an array')
  return data.flatMap((item: Record<string, unknown>) => {
    const { steps, ...rest } = item ?? {}
    const base = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, String(v ?? '')]))
    if (!Array.isArray(steps) || !steps.length) return [base]
    return steps.map((s: { action?: unknown; expected?: unknown }, i) => ({
      ...(i === 0 ? base : {}), step_action: String(s?.action ?? ''), step_expected: String(s?.expected ?? ''),
    })) as Row[]
  })
}

export const TEMPLATE: Row[] = [
  { title: 'Sign in with valid credentials', module: '', requirement: '', priority: 'high', type: 'smoke', est_minutes: '15', preconditions: 'A registered user exists', step_action: 'Open the sign-in page', step_expected: 'The form is shown' },
  { title: '', module: '', requirement: '', priority: '', type: '', est_minutes: '', preconditions: '', step_action: 'Enter email and password, then submit', step_expected: 'The dashboard opens' },
]
