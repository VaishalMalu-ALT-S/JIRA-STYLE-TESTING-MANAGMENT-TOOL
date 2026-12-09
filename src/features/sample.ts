import { check, must, supabase } from '../lib/supabase'

const FOLDERS: [string, string | null][] = [['Authentication', null], ['Checkout', null], ['Payments', 'Checkout'], ['Catalogue', null]]
const STORIES: [string, string][] = [['US-1', 'Shoppers can sign in securely'], ['US-2', 'Shoppers can buy what is in their cart'], ['US-3', 'Payments are safe and clear'], ['US-4', 'Shoppers can find products']]
// title, folder, story, priority
const CASES: [string, string, string, string][] = [
  ['Sign in with a valid password', 'Authentication', 'US-1', 'critical'], ['Reject a wrong password', 'Authentication', 'US-1', 'high'],
  ['Reset a forgotten password', 'Authentication', 'US-1', 'high'], ['Lock the account after five attempts', 'Authentication', 'US-1', 'medium'],
  ['Add an item to the cart', 'Checkout', 'US-2', 'critical'], ['Change quantity in the cart', 'Checkout', 'US-2', 'medium'],
  ['Apply a Diwali coupon', 'Checkout', 'US-2', 'high'], ['Check out as a guest', 'Checkout', 'US-2', 'high'],
  ['Pay with UPI', 'Payments', 'US-3', 'critical'], ['Pay with a card', 'Payments', 'US-3', 'critical'],
  ['Show a clear message when payment fails', 'Payments', 'US-3', 'high'], ['Send the GST invoice', 'Payments', 'US-3', 'medium'],
  ['Search by product name', 'Catalogue', 'US-4', 'high'], ['Filter by price', 'Catalogue', 'US-4', 'low'],
  ['Show out-of-stock products', 'Catalogue', 'US-4', 'medium'], ['Open a product from a shared link', 'Catalogue', 'US-4', 'low'],
]
const FAILING = new Set(['Apply a Diwali coupon', 'Pay with UPI', 'Filter by price'])
const MANUAL_BUGS: [string, string, string][] = [
  ['Cart total ignores delivery charge', 'critical', 'high'], ['Password reset email arrives twice', 'minor', 'low'],
  ['Invoice shows the wrong GSTIN format', 'major', 'medium'], ['Search box loses focus on mobile', 'minor', 'medium'], ['Checkout button hidden behind keyboard', 'major', 'high'],
]

/** Builds a clearly labelled demo project through the same APIs and rules the app uses. */
export async function loadSampleProject(orgId: string, userId: string) {
  const key = `DEMO${Math.floor(Math.random() * 900 + 100)}`
  const { id: p } = must(await supabase.from('projects').insert({ org_id: orgId, key, name: `Sample: Rangoli Store (${key})`, description: 'Demo e-commerce data. Safe to archive.' }).select('id').single())
  check(await supabase.from('project_members').insert({ project_id: p, user_id: userId, role: 'tester' }))
  const folders: Record<string, string> = {}
  for (const [name, parent] of FOLDERS) folders[name] = must(await supabase.from('modules').insert({ project_id: p, name, parent_id: parent ? folders[parent] : null }).select('id').single()).id
  check(await supabase.from('requirements').insert(STORIES.map(([code, title]) => ({ project_id: p, code, title }))))
  check(await supabase.rpc('import_test_cases', { p, file_name: 'sample-data', mode: 'skip', cases: CASES.map(([title, module, requirement, priority], i) => ({
    row: i + 1, title, module, requirement, priority, est_minutes: '20',
    steps: [{ action: 'Open the store on the test environment', expected: 'The home page loads' }, { action: title, expected: 'It works as described' }] })) }))
  const cases = must(await supabase.from('test_cases').select('id, title').eq('project_id', p)) as { id: string; title: string }[]
  const id = (title: string) => cases.find((c) => c.title === title)!.id
  for (const c of cases) check(await supabase.rpc('organize_case', { case_id: c.id, new_module: folders[CASES.find((x) => x[0] === c.title)![1]], new_tags: ['sample'] }))

  const sets = must(await supabase.from('test_sets').insert([{ project_id: p, name: 'Cycle 1: Sign-in and catalogue' }, { project_id: p, name: 'Cycle 2: Checkout and payments' }]).select('id, name'))
  const cycle1 = sets.find((s) => s.name.startsWith('Cycle 1'))!.id, cycle2 = sets.find((s) => s.name.startsWith('Cycle 2'))!.id
  check(await supabase.from('test_set_cases').insert(CASES.map(([title, folder]) => ({ project_id: p, test_set_id: folder === 'Authentication' || folder === 'Catalogue' ? cycle1 : cycle2, test_case_id: id(title) }))))

  for (const [title] of CASES.slice(0, 14)) {
    const failed = FAILING.has(title)
    const run = must(await supabase.rpc('start_execution', { p, case_id: id(title), build_ref: '2.4.0' }))
    check(await supabase.rpc('complete_execution', { eid: run, outcome: failed ? 'fail' : 'pass', actual: failed ? 'The app showed an error instead' : '', note: '',
      steps: [{ position: 1, result: 'pass' }, { position: 2, result: failed ? 'fail' : 'pass' }] }))
  }
  check(await supabase.from('work_items').insert(MANUAL_BUGS.map(([summary, severity, priority]) => ({ project_id: p, type: 'bug', summary, severity, priority }))))
  check(await supabase.from('work_items').insert(STORIES.map(([code, title]) => ({ project_id: p, type: 'task', summary: `${code} ${title}`, priority: 'medium' }))))
  return p as string
}
