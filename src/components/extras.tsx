import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { must, supabase } from '../lib/supabase'
import { Modal } from './ui'

export function ThemeToggle() {
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark')
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])
  return (
    <button type="button" className="rounded-full px-2 py-1 font-semibold" aria-pressed={dark} aria-label="Dark mode" title={dark ? 'Switch to day' : 'Switch to dark mode'} onClick={() => setDark(!dark)}>
      {dark ? 'Light' : 'Dark'}
    </button>
  )
}

export function Confetti() {
  const colors = ['#f97316', '#db2777', '#0d9488', '#f59e0b']
  return <div aria-hidden>{Array.from({ length: 60 }, (_, i) => <span key={i} className="confetti" style={{ left: `${(i * 37) % 100}%`, background: colors[i % 4], animationDelay: `${(i % 12) * 0.07}s` }} />)}</div>
}

export const Avatar = ({ name }: { name: string }) => (
  <span title={name} className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-indigo text-[10px] font-semibold text-white">
    {name === '—' ? '?' : name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
  </span>
)

type Hit = { label: string; to: string; hint: string }

/** Ctrl/Cmd + K: jump to any screen, test case or work item. */
export function CommandPalette({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [index, setIndex] = useState(0)
  const navigate = useNavigate()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(true); setText(''); setIndex(0) }
    }
    const onOpen = () => { setOpen(true); setText(''); setIndex(0) }
    window.addEventListener('keydown', onKey)
    window.addEventListener('open-palette', onOpen)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('open-palette', onOpen) }
  }, [])
  const safe = text.replace(/[,()%\\*]/g, ' ').trim()
  const found = useQuery({ queryKey: ['palette', safe], enabled: open && safe.length > 1, queryFn: async (): Promise<Hit[]> => {
    const [cases, items] = await Promise.all([
      supabase.from('test_cases').select('id, project_id, key, title').or(`title.ilike.%${safe}%,key.ilike.%${safe}%`).limit(8),
      supabase.from('work_items').select('id, project_id, key, summary').or(`summary.ilike.%${safe}%,key.ilike.%${safe}%`).limit(8),
    ])
    return [
      ...must(cases).map((c) => ({ label: `${c.key} ${c.title}`, to: `/p/${c.project_id}/tests/${c.id}`, hint: 'Test case' })),
      ...must(items).map((i) => ({ label: `${i.key} ${i.summary}`, to: `/p/${i.project_id}/items/${i.id}`, hint: 'Issue' })),
    ]
  } })
  if (!open) return null
  const screens: [string, string][] = [['Overview', '/'], ['Projects', '/projects'], ['Organization', '/organization'], ...(projectId
    ? ([['Dashboard', ''], ['Test repository', '/tests'], ['Run tests', '/execute'], ['QA board', '/items'], ['Traceability', '/traceability'], ['Schedule', '/schedule']] as [string, string][])
        .map(([l, s]): [string, string] => [l, `/p/${projectId}${s}`])
    : [])]
  const hits: Hit[] = [...screens.filter(([l]) => l.toLowerCase().includes(text.toLowerCase())).map(([l, to]) => ({ label: l, to, hint: 'Go to' })), ...(found.data ?? [])]
  const go = (h?: Hit) => { if (h) { setOpen(false); navigate(h.to) } }
  return (
    <Modal title="Jump to anything" onClose={() => setOpen(false)}>
      <div className="relative"><Search className="absolute top-2 left-2.5 size-4 text-slate-400" />
        <input autoFocus aria-label="Command search" className="input pl-8" placeholder="Type a screen, test case or bug…" value={text}
          onChange={(e) => { setText(e.target.value); setIndex(0) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(Math.min(index + 1, hits.length - 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(Math.max(index - 1, 0)) }
            if (e.key === 'Enter') go(hits[index])
          }} /></div>
      <ul className="max-h-72 overflow-y-auto">
        {hits.map((h, i) => <li key={h.to}><button type="button" onClick={() => go(h)} onMouseEnter={() => setIndex(i)} className={`flex w-full justify-between gap-3 rounded-md px-3 py-1.5 text-left ${i === index ? 'bg-marigold/15' : ''}`}>
          <span className="truncate">{h.label}</span><span className="text-xs text-slate-500">{h.hint}</span></button></li>)}
        {!hits.length && <li className="px-3 py-2 text-slate-500">Nothing matches that yet.</li>}
      </ul>
      {found.error && <p role="alert" className="text-failure">{found.error.message}</p>}
    </Modal>
  )
}
