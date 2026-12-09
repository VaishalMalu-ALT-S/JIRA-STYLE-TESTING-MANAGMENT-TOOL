import { ChevronDown, ChevronRight, Folder, FolderPlus, Pencil, Trash2 } from 'lucide-react'
import { useState, type DragEvent } from 'react'
import { ConfirmModal, FormModal } from '../components/Crud'
import { Button, useAction } from '../components/ui'
import { check, must, supabase } from '../lib/supabase'
import type { TestCase } from '../lib/types'

export interface FolderRow { id: string; name: string; parent_id: string | null }

/** This folder and everything inside it. */
export function descendants(folders: FolderRow[], id: string): Set<string> {
  const out = new Set([id])
  for (let grew = true; grew;) {
    grew = false
    for (const f of folders) if (f.parent_id && out.has(f.parent_id) && !out.has(f.id)) { out.add(f.id); grew = true }
  }
  return out
}

export function FolderTree({ projectId, folders, cases, selected, onSelect, canEdit }: {
  projectId: string; folders: FolderRow[]; cases: TestCase[]; selected: string; onSelect: (id: string) => void; canEdit: boolean
}) {
  const [closed, setClosed] = useState(new Set<string>())
  const [editing, setEditing] = useState<FolderRow | 'new'>()
  const [removing, setRemoving] = useState<FolderRow>()
  const move = useAction(async ({ data, target }: { data: string; target: string | null }) => {
    const [kind, id] = data.split(':')
    if (kind === 'folder') {
      if (id !== target) check(await supabase.from('modules').update({ parent_id: target }).eq('id', id))
    } else {
      const c = cases.find((x) => x.id === id)
      if (c) check(await supabase.rpc('organize_case', { case_id: id, new_module: target, new_tags: c.tags }))
    }
  }, 'Moved')
  const drop = (target: string | null) => canEdit ? {
    onDragOver: (e: DragEvent) => e.preventDefault(),
    onDrop: (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); const data = e.dataTransfer.getData('text/plain'); if (data.includes(':')) move.mutate({ data, target }) },
  } : {}
  const row = (active: boolean) => `flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left ${active ? 'bg-marigold/15 font-semibold' : 'hover:bg-slate-50'}`

  const branch = (parent: string | null, depth: number) => folders.filter((f) => f.parent_id === parent).sort((a, b) => a.name.localeCompare(b.name)).map((f) => {
    const kids = folders.some((x) => x.parent_id === f.id)
    const inside = descendants(folders, f.id)
    return (
      <li key={f.id}>
        <div className="group flex items-center" style={{ paddingLeft: depth * 14 }} draggable={canEdit}
          onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData('text/plain', `folder:${f.id}`) }} {...drop(f.id)}>
          <button type="button" aria-label={closed.has(f.id) ? `Expand ${f.name}` : `Collapse ${f.name}`} className={kids ? '' : 'invisible'}
            onClick={() => setClosed((s) => { const n = new Set(s); if (!n.delete(f.id)) n.add(f.id); return n })}>
            {closed.has(f.id) ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
          <button type="button" className={row(selected === f.id)} onClick={() => onSelect(f.id)}>
            <Folder className="size-4 shrink-0 text-diya" /><span className="truncate">{f.name}</span>
            <span className="ml-auto text-xs text-slate-500">{cases.filter((c) => c.module_id && inside.has(c.module_id)).length}</span>
          </button>
          {canEdit && selected === f.id && <>
            <button type="button" aria-label={`Rename ${f.name}`} className="p-1" onClick={() => setEditing(f)}><Pencil className="size-3.5" /></button>
            <button type="button" aria-label={`Delete ${f.name}`} className="p-1" onClick={() => setRemoving(f)}><Trash2 className="size-3.5" /></button>
          </>}
        </div>
        {!closed.has(f.id) && <ul>{branch(f.id, depth + 1)}</ul>}
      </li>
    )
  })

  return (
    <aside className="card h-fit p-2 max-lg:max-h-56 max-lg:overflow-y-auto">
      <div {...drop(null)}><button type="button" className={row(!selected)} onClick={() => onSelect('')}>All test cases<span className="ml-auto text-xs text-slate-500">{cases.length}</span></button></div>
      <ul>{branch(null, 0)}</ul>
      {canEdit && <>
        <Button variant="ghost" className="mt-1 w-full" onClick={() => setEditing('new')}><FolderPlus className="size-4" />New folder{selected && ' inside'}</Button>
        <p className="px-2 pt-1 text-xs text-slate-500">Drag test cases or folders onto a folder to tidy up.</p>
      </>}
      {editing && <FormModal title={editing === 'new' ? 'New folder' : 'Rename folder'} fields={[{ name: 'name', label: 'Name', required: true }]}
        initial={editing === 'new' ? undefined : { name: editing.name }} onClose={() => setEditing(undefined)}
        submit={async (v) => {
          if (editing === 'new') check(await supabase.from('modules').insert({ project_id: projectId, name: v.name, parent_id: selected || null }))
          else must(await supabase.from('modules').update(v).eq('id', editing.id).select().single())
        }} />}
      {removing && <ConfirmModal title="Delete folder" message={`Delete "${removing.name}"? Only empty folders can be deleted.`} onClose={() => setRemoving(undefined)}
        action={async () => { must(await supabase.from('modules').delete().eq('id', removing.id).select().single()); onSelect('') }} />}
    </aside>
  )
}
