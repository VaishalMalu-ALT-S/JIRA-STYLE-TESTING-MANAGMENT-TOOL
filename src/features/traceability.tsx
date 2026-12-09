import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, ExportButtons, label, Page, QueryState, Table } from '../components/ui'
import { must, supabase } from '../lib/supabase'
import type { Execution, WorkItem } from '../lib/types'
import { coverageOf, latestResults } from '../lib/coverage'
import { useProject } from './context'
import { useCases, useLookup } from './tests'

const TONE: Record<string, string> = { covered: 'bg-peacock', failing: 'bg-failure', in_progress: 'bg-diya', not_covered: 'bg-slate-400' }

export function Traceability() {
  const { projectId } = useProject()
  const reqs = useLookup<{ id: string; code: string; title: string }>('requirements', projectId)
  const cases = useCases(projectId)
  const q = useQuery({ queryKey: ['trace', projectId], queryFn: async () => {
    const [runs, bugs] = await Promise.all([
      supabase.from('executions').select('*').eq('project_id', projectId).not('completed_at', 'is', null).order('completed_at').limit(1000),
      supabase.from('work_items').select('*').eq('project_id', projectId).eq('type', 'bug'),
    ])
    return { runs: must(runs) as Execution[], bugs: must(bugs) as WorkItem[] }
  } })
  const [filter, setFilter] = useState('')
  const latest = latestResults(q.data?.runs ?? [])
  const rows = (reqs.data ?? []).map((r) => {
    const linked = (cases.data ?? []).filter((c) => c.requirement_id === r.id && c.status !== 'archived')
    const bugs = (q.data?.bugs ?? []).filter((b) => linked.some((c) => c.id === b.test_case_id))
    return { ...r, linked, bugs, coverage: coverageOf(linked.map((c) => latest.get(c.id))) }
  }).filter((r) => !filter || r.coverage === filter).sort((a, b) => a.code.localeCompare(b.code))

  return (
    <Page title="Traceability matrix" actions={<ExportButtons name="traceability" rows={rows.map((r) => ({ story: r.code, title: r.title, coverage: r.coverage,
      tests: r.linked.map((c) => `${c.key}:${latest.get(c.id) ?? 'not_run'}`).join(' '), bugs: r.bugs.map((b) => b.key).join(' ') }))} />}>
      <p className="text-slate-500">Follow each story to its tests, their latest results and any bugs.</p>
      <select aria-label="Coverage" className="input w-48" value={filter} onChange={(e) => setFilter(e.target.value)}>
        <option value="">All coverage</option>{Object.keys(TONE).map((k) => <option key={k} value={k}>{label(k)}</option>)}
      </select>
      <QueryState q={q}>
        <Table rows={rows} rowKey={(r) => r.id} search={(r) => `${r.code} ${r.title}`} empty="No stories yet. Add requirements in Settings and link test cases to them." columns={[
          { head: 'Story / requirement', cell: (r) => <><strong>{r.code}</strong> {r.title}</>, sort: (r) => r.code },
          { head: 'Coverage', cell: (r) => <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><span className={`size-2.5 rounded-full ${TONE[r.coverage]}`} />{label(r.coverage)}</span>, sort: (r) => r.coverage },
          { head: 'Test cases and latest run', cell: (r) => r.linked.length ? <ul className="space-y-1">{r.linked.map((c) => <li key={c.id} className="flex items-center gap-2"><Link className="text-primary" to={`/p/${projectId}/tests/${c.id}`}>{c.key}</Link><Badge value={latest.get(c.id) ?? 'not_run'} /></li>)}</ul> : '—' },
          { head: 'Bugs', cell: (r) => r.bugs.length ? <ul className="space-y-1">{r.bugs.map((b) => <li key={b.id} className="flex items-center gap-2"><Link className="text-primary" to={`/p/${projectId}/items/${b.id}`}>{b.key}</Link><Badge value={b.status} /></li>)}</ul> : '—' },
        ]} />
      </QueryState>
    </Page>
  )
}
