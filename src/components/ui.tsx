import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ChevronUp, Download, Inbox, Loader2, X } from 'lucide-react'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { toCsv } from '../lib/csv'

const NAMES: Record<string, string> = { todo: 'Backlog', ready_for_qa: 'Ready for QA', in_testing: 'In testing', bug_found: 'Bug found', done: 'Verified & done', pm: 'PM', qa_lead: 'QA lead', viewer: 'Client / viewer', admin: 'Admin', in_review: 'In review' }
export const label = (s: string) => NAMES[s] ?? s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
export const fmtDateTime = (s: string | null) => (s ? new Date(s).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—')

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-linear-to-r from-primary to-rani text-white shadow-lg shadow-primary/30 hover:brightness-110',
  secondary: 'border border-line bg-surface hover:bg-slate-50',
  danger: 'bg-failure text-white hover:bg-failure/90',
  ghost: 'text-primary hover:bg-primary/10',
}
export function Button({ variant = 'secondary', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" {...p} className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 font-medium whitespace-nowrap disabled:opacity-50 ${VARIANTS[variant]} ${className}`} />
}

const TONES: Record<string, string> = {
  pass: 'success', verified: 'success', done: 'success', completed: 'success', confirmed: 'primary', approved: 'primary', paid: 'success', active: 'success',
  fail: 'failure', missed: 'failure', open: 'failure', reopened: 'failure', critical: 'failure', blocker: 'failure',
  blocked: 'warning', high: 'warning', proposed: 'warning', ready_for_retest: 'warning', on_hold: 'warning',
  in_progress: 'warning', in_testing: 'warning', bug_found: 'failure', ready_for_qa: 'primary', fix_in_progress: 'primary', analysis: 'primary', in_review: 'primary',
}
const TONE_CLASS: Record<string, string> = {
  success: 'bg-success/10 text-green-700', failure: 'bg-failure/10 text-red-700', warning: 'bg-warning/15 text-amber-800',
  primary: 'bg-marigold/15 text-primary', neutral: 'bg-slate-100 text-slate-600',
}
export const Badge = ({ value }: { value: string }) => (
  <span className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_CLASS[TONES[value] ?? 'neutral']}`}>{label(value)}</span>
)

export const Loading = () => <div role="status" className="flex items-center justify-center gap-2 p-10 text-slate-500"><Loader2 className="size-4 animate-spin" />Loading…</div>
export const ErrorBox = ({ error }: { error: unknown }) => (
  <div role="alert" className="m-2 rounded-md border border-failure/30 bg-failure/5 p-3 text-red-700">{error instanceof Error ? error.message : 'Something went wrong'}</div>
)
export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col items-center gap-2 p-10 text-center text-slate-500"><Inbox className="size-6" />{children}</div>
)
export function QueryState({ q, children }: { q: { isPending: boolean; error: unknown }; children: ReactNode }) {
  if (q.error) return <ErrorBox error={q.error} />
  return q.isPending ? <Loading /> : <>{children}</>
}

export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">{title}</h1>
        <div className="flex flex-wrap gap-2">{actions}</div>
      </div>
      {children}
    </div>
  )
}

export const Field = ({ label: text, error, children }: { label: string; error?: string; children: ReactNode }) => (
  <label className="block space-y-1"><span className="font-medium">{text}</span>{children}{error && <span className="block text-xs text-failure">{error}</span>}</label>
)

export function Modal({ title, onClose, children, wide, drawer }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; drawer?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title} className={`card p-0 text-navy ${drawer ? 'my-0 mr-0 ml-auto h-dvh max-h-dvh w-full max-w-2xl rounded-r-none' : `m-auto max-h-[90vh] w-[calc(100%-2rem)] ${wide ? 'max-w-3xl' : 'max-w-lg'}`}`}>
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-semibold">{title}</h2>
        <button type="button" aria-label="Close" onClick={onClose}><X className="size-4" /></button>
      </div>
      <div className="space-y-3 p-4">{children}</div>
    </dialog>
  )
}

const ToastContext = createContext<(msg: string, bad?: boolean) => void>(() => {})
export const useToast = () => useContext(ToastContext)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ msg: string; bad: boolean; id: number }>()
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(undefined), toast.bad ? 8000 : 4000)
    return () => clearTimeout(t)
  }, [toast])
  const show = useMemo(() => (msg: string, bad = false) => setToast({ msg, bad, id: Date.now() }), [])
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && <div role="status" popover="manual" ref={(el) => { if (el && !el.matches(':popover-open')) el.showPopover() }}
        className={`fixed top-auto left-auto right-4 bottom-4 m-0 max-w-sm rounded-md px-4 py-2 text-white shadow-lg ${toast.bad ? 'bg-failure' : 'bg-navy'}`}>{toast.msg}</div>}
    </ToastContext.Provider>
  )
}

/** Mutation with consistent success and error feedback; refreshes cached data afterwards. */
export function useAction<V = void>(fn: (v: V) => Promise<unknown>, success?: string, after?: () => void) {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => { if (success) toast(success); after?.(); return qc.invalidateQueries() },
    onError: (e: Error) => toast(e.message, true),
  })
}

export function download(name: string, content: string, type = 'text/csv') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + content], { type }))
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}

export async function downloadXlsx(name: string, rows: Record<string, unknown>[]) {
  const { default: write } = await import('write-excel-file/browser')
  const head = Object.keys(rows[0] ?? {})
  await write([head.map((h) => ({ value: h, fontWeight: 'bold' as const })),
    ...rows.map((r) => head.map((h) => ({ value: typeof r[h] === 'number' ? (r[h] as number) : String(r[h] ?? ''), type: typeof r[h] === 'number' ? Number : String })))]).toFile(name)
}

export function ExportButtons({ name, rows }: { name: string; rows: Record<string, unknown>[] }) {
  const toast = useToast()
  return <>
    <Button disabled={!rows.length} onClick={() => download(`${name}.csv`, toCsv(rows))}><Download className="size-4" />CSV</Button>
    <Button disabled={!rows.length} onClick={() => downloadXlsx(`${name}.xlsx`, rows).catch((e: Error) => toast(e.message, true))}><Download className="size-4" />Excel</Button>
  </>
}

export interface Column<T> { head: string; cell: (row: T) => ReactNode; sort?: (row: T) => string | number }

export function Table<T>({ rows, columns, rowKey, search, empty = 'Nothing here yet.', pageSize = 20, selected, onSelect }: {
  rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string; search?: (r: T) => string; empty?: ReactNode; pageSize?: number
  selected?: Set<string>; onSelect?: (s: Set<string>) => void
}) {
  const [text, setText] = useState('')
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState<{ i: number; dir: 1 | -1 }>()
  const filtered = useMemo(() => {
    let out = search && text ? rows.filter((r) => search(r).toLowerCase().includes(text.toLowerCase())) : rows
    const key = sort && columns[sort.i]?.sort
    if (key) out = [...out].sort((a, b) => (key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0) * sort.dir)
    return out
  }, [rows, columns, search, text, sort])
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const current = Math.min(page, pages - 1)
  const visible = filtered.slice(current * pageSize, (current + 1) * pageSize)
  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(selected)
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
    onSelect?.(next)
  }
  return (
    <div className="card overflow-hidden">
      {search && <div className="border-b border-line p-3"><input aria-label="Search table" className="input max-w-xs" placeholder="Search…" value={text} onChange={(e) => { setText(e.target.value); setPage(0) }} /></div>}
      {!filtered.length ? <Empty>{text ? 'No matches.' : empty}</Empty> : (
        <div className="overflow-x-auto">
          <table className="stack w-full text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                {onSelect && <th className="w-8 px-3"><input type="checkbox" aria-label="Select page" checked={visible.every((r) => selected?.has(rowKey(r)))} onChange={(e) => toggle(visible.map(rowKey), e.target.checked)} /></th>}
                {columns.map((c, i) => (
                  <th key={c.head} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                    {c.sort ? <button type="button" className="inline-flex items-center gap-1 uppercase" onClick={() => setSort({ i, dir: sort?.i === i && sort.dir === 1 ? -1 : 1 })}>
                      {c.head}{sort?.i === i && (sort.dir === 1 ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />)}</button> : c.head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={rowKey(r)} className="border-t border-line hover:bg-slate-50">
                  {onSelect && <td data-label="Select" className="px-3 align-middle"><input type="checkbox" aria-label="Select row" checked={selected?.has(rowKey(r)) ?? false} onChange={(e) => toggle([rowKey(r)], e.target.checked)} /></td>}
                  {columns.map((c) => <td key={c.head} data-label={c.head} className="px-3 py-2.5 align-middle"><div className="min-w-0">{c.cell(r)}</div></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line p-2">
          <span className="text-slate-500">Page {current + 1} of {pages} · {filtered.length} rows</span>
          <Button disabled={!current} onClick={() => setPage(current - 1)}>Previous</Button>
          <Button disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</Button>
        </div>
      )}
    </div>
  )
}
