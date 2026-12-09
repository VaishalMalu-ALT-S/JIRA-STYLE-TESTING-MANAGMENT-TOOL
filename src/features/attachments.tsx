import { useQuery } from '@tanstack/react-query'
import { Paperclip } from 'lucide-react'
import type { ChangeEvent } from 'react'
import { useAction } from '../components/ui'
import { check, must, supabase } from '../lib/supabase'

const ALLOWED = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf', 'text/plain', 'text/csv', 'video/mp4', 'application/zip']
const MAX = 10 * 1024 * 1024

export function Attachments({ projectId, executionId, workItemId, canAdd }: { projectId: string; executionId?: string; workItemId?: string; canAdd: boolean }) {
  const column = executionId ? 'execution_id' : 'work_item_id'
  const owner = (executionId ?? workItemId)!
  const q = useQuery({ queryKey: ['attachments', owner], queryFn: async () => must(await supabase.from('attachments').select('*').eq(column, owner).order('created_at')) })
  const upload = useAction(async (file: File) => {
    if (!ALLOWED.includes(file.type)) throw new Error('This file type is not allowed')
    if (!file.size || file.size > MAX) throw new Error('Files must be between 1 byte and 10 MB')
    // the object name never contains user input
    const ext = file.name.split('.').pop()!.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5)
    const path = `${projectId}/${crypto.randomUUID()}.${ext}`
    check(await supabase.storage.from('evidence').upload(path, file, { contentType: file.type }))
    check(await supabase.from('attachments').insert({ project_id: projectId, [column]: owner, path, file_name: file.name.slice(0, 200), size_bytes: file.size }))
  }, 'File uploaded')
  const open = useAction(async (a: { path: string; file_name: string }) => {
    const { signedUrl } = must(await supabase.storage.from('evidence').createSignedUrl(a.path, 60, { download: a.file_name }))
    window.location.assign(signedUrl)
  })
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) upload.mutate(f)
  }
  return (
    <div className="space-y-1">
      <h3 className="font-semibold">Evidence and attachments</h3>
      {q.error && <p className="text-failure">{q.error.message}</p>}
      {q.data?.map((a) => <button type="button" key={a.id} className="flex items-center gap-1.5 text-primary" onClick={() => open.mutate(a)}><Paperclip className="size-3.5" />{a.file_name} ({Math.ceil(a.size_bytes / 1024)} KB)</button>)}
      {q.data && !q.data.length && <p className="text-slate-500">No files.</p>}
      {canAdd && <input type="file" aria-label="Upload file" accept={ALLOWED.join(',')} className="input max-w-sm" disabled={upload.isPending} onChange={pick} />}
      {upload.isPending && <p role="status" className="text-slate-500">Uploading…</p>}
    </div>
  )
}
