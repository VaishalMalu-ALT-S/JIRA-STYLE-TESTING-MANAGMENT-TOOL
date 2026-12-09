import { useQuery } from '@tanstack/react-query'
import { Download, Upload } from 'lucide-react'
import Papa from 'papaparse'
import { useState, type ChangeEvent, type DragEvent } from 'react'
import { Badge, Button, download, downloadXlsx, ExportButtons, Field, fmtDateTime, label, Modal, Page, QueryState, Table, useAction, useToast } from '../components/ui'
import { toCsv } from '../lib/csv'
import { detectColumns, FIELDS, groupRows, jsonToRows, TEMPLATE, validate, type Mapping, type Row } from '../lib/importer'
import { must, supabase } from '../lib/supabase'
import { useProject } from './context'
import { useCases, useLookup } from './tests'

const MAX_BYTES = 5 * 1024 * 1024

async function parseFile(file: File): Promise<Row[]> {
  if (file.size > MAX_BYTES) throw new Error('File is larger than 5 MB')
  const ext = file.name.split('.').pop()?.toLowerCase()
  if (ext === 'json') return jsonToRows(JSON.parse(await file.text()))
  if (ext === 'csv') {
    const out = Papa.parse<Row>(await file.text(), { header: true, skipEmptyLines: false })
    const bad = out.errors.find((e) => e.type === 'Quotes')
    if (bad) throw new Error(`CSV quoting error near row ${(bad.row ?? 0) + 2}`)
    return out.data
  }
  if (ext === 'xlsx') {
    const { readSheet } = await import('read-excel-file/browser')
    const [head, ...body] = await readSheet(file)
    if (!head) return []
    return body.map((r) => Object.fromEntries(head.map((h, i) => [String(h ?? `Column ${i + 1}`), String(r[i] ?? '')])))
  }
  throw new Error('Choose a .xlsx, .csv or .json file. Save old .xls files as .xlsx first.')
}

export function ImportPage() {
  const { projectId, name } = useProject()
  const toast = useToast()
  const cases = useCases(projectId)
  const modules = useLookup<{ id: string; name: string }>('modules', projectId)
  const reqs = useLookup<{ id: string; code: string }>('requirements', projectId)
  const [file, setFile] = useState<{ name: string; rows: Row[]; headers: string[] }>()
  const [map, setMap] = useState<Mapping>({})
  const [mode, setMode] = useState<'skip' | 'update'>('skip')
  const [viewing, setViewing] = useState<string>()
  const history = useQuery({ queryKey: ['imports', projectId], queryFn: async () =>
    must(await supabase.from('import_batches').select('*').eq('project_id', projectId).order('created_at', { ascending: false }).limit(100)) })
  const errors = useQuery({ queryKey: ['importErrors', viewing], enabled: !!viewing, queryFn: async () =>
    must(await supabase.from('import_errors').select('row_number, title, message').eq('batch_id', viewing!).order('row_number')) })

  const [over, setOver] = useState(false)
  // several files are merged into one preview; a file that cannot be read is reported and skipped
  async function load(list: File[]) {
    if (!list.length) return
    const rows: Row[] = []
    const used: string[] = []
    for (const f of list) {
      try {
        const part = await parseFile(f)
        if (!part.length) throw new Error('has no data rows')
        rows.push(...part)
        used.push(f.name)
      } catch (err) {
        toast(`${f.name}: ${err instanceof Error ? err.message : 'could not be read'}`, true)
      }
    }
    if (!rows.length) return
    const headers = [...new Set(rows.flatMap(Object.keys))]
    setFile({ name: (used.length > 1 ? `${used.length} files: ${used.join(', ')}` : used[0]).slice(0, 200), rows, headers })
    setMap(detectColumns(headers))
  }
  const choose = (e: ChangeEvent<HTMLInputElement>) => { const list = [...(e.target.files ?? [])]; e.target.value = ''; void load(list) }
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); void load([...e.dataTransfer.files]) }

  const checked = file ? validate(groupRows(file.rows, map), {
    titles: (cases.data ?? []).filter((c) => c.status !== 'archived').map((c) => c.title),
    modules: (modules.data ?? []).map((m) => m.name), requirements: (reqs.data ?? []).map((r) => r.code),
  }) : []
  const invalid = checked.filter((c) => c.errors.length)

  // Invalid cases are sent too, so the server records every rejection in the import history.
  const run = useAction(async () => {
    const batch = must(await supabase.rpc('import_test_cases', { p: projectId, file_name: file!.name, mode, cases: checked.map(({ errors: e, duplicate, ...c }) => {
      void duplicate
      return e.includes('Duplicate title within this file') ? { ...c, title: '', steps: [] } : c
    }) }))
    setViewing(batch)
  }, 'Import finished', () => setFile(undefined))

  return (
    <Page title="Bulk upload" actions={<>
      <Button onClick={() => download('test-case-template.csv', toCsv(TEMPLATE))}><Download className="size-4" />CSV template</Button>
      <Button onClick={() => downloadXlsx('test-case-template.xlsx', TEMPLATE)}><Download className="size-4" />Excel template</Button>
      <Button onClick={() => download('test-case-template.json', JSON.stringify([{ title: TEMPLATE[0].title, priority: 'high', steps: [{ action: 'Open the sign-in page', expected: 'The form is shown' }] }], null, 2), 'application/json')}><Download className="size-4" />JSON template</Button>
    </>}>
      <div className="card space-y-3 p-4">
        <label onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop}
          className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${over ? 'border-primary bg-primary/5' : 'border-line'}`}>
          <Upload className="size-7 text-primary" />
          <span className="font-semibold">Drop test scripts here, or click to choose files</span>
          <span className="text-slate-500">.xlsx, .csv or .json · several files at once · up to 5 MB each, 2000 test cases per upload</span>
          <input type="file" multiple accept=".xlsx,.csv,.json" className="sr-only" aria-label="Upload files" onChange={choose} />
        </label>
        <p className="text-slate-500">One row per step. A row with a new title starts a test case; rows with a blank title add steps to it.</p>
      </div>

      {file && <>
        <div className="card p-4">
          <h2 className="mb-2 font-semibold">Map columns · {file.name}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {FIELDS.map((f) => <Field key={f} label={label(f) + (f === 'title' || f === 'step_action' ? ' *' : '')}>
              <select className="input" value={map[f] ?? ''} onChange={(e) => setMap({ ...map, [f]: e.target.value || undefined })}>
                <option value="">Not imported</option>{file.headers.map((h) => <option key={h}>{h}</option>)}
              </select></Field>)}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <strong>{checked.length - invalid.length} valid · {invalid.length} invalid · {checked.filter((c) => c.duplicate).length} already exist</strong>
          <select aria-label="Existing test cases" className="input w-64" value={mode} onChange={(e) => setMode(e.target.value as 'skip' | 'update')}>
            <option value="skip">Skip existing test cases</option><option value="update">Update existing (new version)</option>
          </select>
          <Button variant="primary" disabled={run.isPending || checked.length === invalid.length || checked.length > 2000} onClick={() => run.mutate()}>{run.isPending ? 'Importing…' : 'Confirm import'}</Button>
          <Button onClick={() => setFile(undefined)}>Cancel</Button>
          <ExportButtons name="import-errors" rows={invalid.map((c) => ({ row: c.row, title: c.title, errors: c.errors.join('; ') }))} />
        </div>
        {checked.length > 2000 && <p role="alert" className="text-failure">Split the file: at most 2000 test cases per import.</p>}
        <Table rows={checked} rowKey={(c) => String(c.row)} search={(c) => c.title} columns={[
          { head: 'Row', cell: (c) => c.row, sort: (c) => c.row }, { head: 'Title', cell: (c) => c.title || '—' }, { head: 'Steps', cell: (c) => c.steps.length },
          { head: 'Check', cell: (c) => c.errors.length ? <span className="text-failure">{c.errors.join('; ')}</span> : c.duplicate ? <span className="text-amber-700">Already exists</span> : <span className="text-green-700">Ready</span>, sort: (c) => c.errors.length },
        ]} />
      </>}

      <h2 className="font-semibold">Import history</h2>
      <QueryState q={history}>
        <Table rows={history.data ?? []} rowKey={(b) => b.id} empty="No imports yet." columns={[
          { head: 'When', cell: (b) => fmtDateTime(b.created_at) }, { head: 'File', cell: (b) => b.file_name }, { head: 'By', cell: (b) => name(b.created_by) },
          { head: 'Created', cell: (b) => b.created }, { head: 'Updated', cell: (b) => b.updated }, { head: 'Skipped', cell: (b) => b.skipped },
          { head: 'Failed', cell: (b) => (b.failed ? <Badge value="fail" /> : null) ?? 0 }, { head: 'Details', cell: (b) => <Button onClick={() => setViewing(b.id)}>View report</Button> },
        ]} />
      </QueryState>
      {viewing && <Modal wide title="Import report" onClose={() => setViewing(undefined)}>
        <QueryState q={errors}>
          <div className="flex gap-2"><ExportButtons name="import-report" rows={errors.data ?? []} /></div>
          <Table rows={errors.data ?? []} rowKey={(r) => `${r.row_number}${r.title}`} empty="Every test case was imported."
            columns={[{ head: 'Row', cell: (r) => r.row_number }, { head: 'Title', cell: (r) => r.title }, { head: 'Problem', cell: (r) => r.message }]} />
        </QueryState>
      </Modal>}
    </Page>
  )
}
