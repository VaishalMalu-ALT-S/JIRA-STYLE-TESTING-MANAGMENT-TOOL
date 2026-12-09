import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { check, must, supabase } from '../lib/supabase'
import { Button, Field, label as pretty, Modal, QueryState, Table, useAction } from './ui'

export interface FieldDef {
  name: string; label: string; type?: 'text' | 'textarea' | 'date' | 'datetime-local' | 'time' | 'number' | 'select' | 'checkbox' | 'tags' | 'weekdays'
  required?: boolean; options?: { value: string; label: string }[]
}
type Values = Record<string, unknown>

/** Row Level Security filters blocked updates and deletes silently, so an empty result is an error. */
function changed(res: { data: unknown[] | null; error: { message: string } | null }) {
  if (!must(res).length) throw new Error('Nothing was changed. You may not have permission for this record.')
}
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function schemaFor(fields: FieldDef[]) {
  return z.object(Object.fromEntries(fields.map((f) => {
    if (f.type === 'checkbox') return [f.name, z.boolean()]
    if (f.type === 'weekdays') return [f.name, z.array(z.string()).min(1, 'Pick at least one day')]
    const s = z.string()
    return [f.name, f.required ? s.trim().min(1, `${f.label} is required`) : s]
  })))
}
const toForm = (fields: FieldDef[], row?: Values): Values => Object.fromEntries(fields.map((f) => {
  const v = row?.[f.name]
  if (f.type === 'checkbox') return [f.name, Boolean(v)]
  if (f.type === 'weekdays') return [f.name, ((v as number[]) ?? [1, 2, 3, 4, 5]).map(String)]
  if (f.type === 'tags') return [f.name, ((v as string[]) ?? []).join(', ')]
  return [f.name, v == null ? '' : String(v)]
}))
const fromForm = (fields: FieldDef[], v: Values): Values => Object.fromEntries(fields.map((f) => {
  const x = v[f.name]
  if (f.type === 'tags') return [f.name, String(x).split(',').map((s) => s.trim()).filter(Boolean)]
  if (f.type === 'weekdays') return [f.name, (x as string[]).map(Number)]
  if (f.type === 'number') return [f.name, x === '' ? null : Number(x)]
  if ((f.type === 'date' || f.type === 'select' || f.type === 'time') && x === '') return [f.name, null]
  return [f.name, x]
}))

export function FormModal({ title, fields, initial, submit, onClose, success = 'Saved' }: {
  title: string; fields: FieldDef[]; initial?: Values; submit: (v: Values) => Promise<unknown>; onClose: () => void; success?: string
}) {
  const form = useForm<Values>({ resolver: zodResolver(schemaFor(fields)), defaultValues: toForm(fields, initial) })
  const save = useAction((v: Values) => submit(fromForm(fields, v)), success, onClose)
  return (
    <Modal title={title} onClose={onClose}>
      <form className="space-y-3" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
        {fields.map((f) => {
          const error = form.formState.errors[f.name]?.message as string | undefined
          const reg = form.register(f.name)
          if (f.type === 'checkbox') return <label key={f.name} className="flex items-center gap-2"><input type="checkbox" {...reg} />{f.label}</label>
          if (f.type === 'weekdays') return (
            <fieldset key={f.name}><legend className="font-medium">{f.label}</legend>
              <div className="mt-1 flex flex-wrap gap-3">{DAYS.map((d, i) => <label key={d} className="flex items-center gap-1"><input type="checkbox" value={String(i + 1)} {...reg} />{d}</label>)}</div>
              {error && <span className="text-xs text-failure">{error}</span>}
            </fieldset>
          )
          return (
            <Field key={f.name} label={f.label + (f.required ? ' *' : '')} error={error}>
              {f.type === 'textarea' ? <textarea rows={3} className="input" {...reg} />
                : f.type === 'select' ? <select className="input" {...reg}><option value="">Select…</option>{f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                : <input className="input" type={f.type === 'tags' ? 'text' : (f.type ?? 'text')} step={f.type === 'number' ? 'any' : undefined} {...reg} />}
            </Field>
          )
        })}
        <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={save.isPending}>Save</Button></div>
      </form>
    </Modal>
  )
}

export function ConfirmModal({ title, message, action, onClose }: { title: string; message: string; action: () => Promise<unknown>; onClose: () => void }) {
  const run = useAction(action, 'Done', onClose)
  return (
    <Modal title={title} onClose={onClose}>
      <p>{message}</p>
      <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button variant="danger" disabled={run.isPending} onClick={() => run.mutate()}>Confirm</Button></div>
    </Modal>
  )
}

/** List, add, edit and delete for a simple project-scoped table. RLS enforces permissions; canEdit only hides controls. */
export function Crud({ table, scope, fields, keys = ['id'], canEdit, title, order }: {
  table: string; scope: Record<string, string>; fields: FieldDef[]; keys?: string[]; canEdit: boolean; title: string; order: string
}) {
  const [editing, setEditing] = useState<Values | 'new'>()
  const [removing, setRemoving] = useState<Values>()
  const q = useQuery({ queryKey: [table, scope], queryFn: async () => must(await supabase.from(table).select('*').match(scope).order(order)) as Values[] })
  const match = (row: Values) => Object.fromEntries([...Object.entries(scope), ...keys.map((k) => [k, row[k]])]) as Record<string, string>
  const show = (f: FieldDef, v: unknown) => f.options?.find((o) => o.value === v)?.label ?? (Array.isArray(v) ? v.join(', ') : f.type === 'checkbox' ? (v ? 'Yes' : 'No') : String(v ?? ''))
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        {canEdit && <Button onClick={() => setEditing('new')}><Plus className="size-4" />Add</Button>}
      </div>
      <QueryState q={q}>
        <Table rows={q.data ?? []} rowKey={(r) => keys.map((k) => r[k]).join()} search={(r) => fields.map((f) => show(f, r[f.name])).join(' ')} pageSize={10}
          columns={[
            ...fields.filter((f) => f.type !== 'textarea').map((f) => ({ head: pretty(f.label), cell: (r: Values) => show(f, r[f.name]), sort: (r: Values) => show(f, r[f.name]) })),
            ...(canEdit ? [{ head: 'Actions', cell: (r: Values) => (
              <div className="flex gap-1">
                <Button variant="ghost" aria-label="Edit" onClick={() => setEditing(r)}><Pencil className="size-4" /></Button>
                <Button variant="ghost" aria-label="Delete" onClick={() => setRemoving(r)}><Trash2 className="size-4" /></Button>
              </div>) }] : []),
          ]} />
      </QueryState>
      {editing && <FormModal title={editing === 'new' ? `Add to ${title}` : `Edit ${title}`} fields={fields} initial={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)}
        submit={async (v) => {
          if (editing === 'new') check(await supabase.from(table).insert({ ...v, ...scope }))
          else changed(await supabase.from(table).update(v).match(match(editing)).select())
        }} />}
      {removing && <ConfirmModal title="Delete record" message="Delete this record? Records that other data depends on cannot be deleted." onClose={() => setRemoving(undefined)}
        action={async () => changed(await supabase.from(table).delete().match(match(removing)).select())} />}
    </section>
  )
}
