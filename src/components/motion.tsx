import { useEffect, useState } from 'react'

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Counts up to a number. Text such as "88%" keeps its suffix. */
export function CountUp({ value }: { value: number | string }) {
  const text = String(value)
  const target = parseFloat(text)
  const [n, setN] = useState(0)
  useEffect(() => {
    if (Number.isNaN(target)) return
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = still() ? 1 : Math.min((now - start) / 700, 1)
      setN(target * (1 - (1 - t) ** 3))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target])
  if (Number.isNaN(target)) return <>{text}</>
  const decimals = text.match(/\.(\d+)/)?.[1].length ?? 0
  return <>{n.toFixed(decimals)}{text.replace(/^[\d.]+/, '')}</>
}

/** Lets cards glow where the pointer is. */
export function useSpotlight() {
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const card = (e.target as Element).closest?.('.card') as HTMLElement | null
      if (!card) return
      const box = card.getBoundingClientRect()
      card.style.setProperty('--mx', `${e.clientX - box.left}px`)
      card.style.setProperty('--my', `${e.clientY - box.top}px`)
    }
    window.addEventListener('pointermove', move)
    return () => window.removeEventListener('pointermove', move)
  }, [])
}

export function Ring({ percent, className = 'size-28' }: { percent: number; className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={`-rotate-90 ${className}`} aria-hidden>
      <circle cx="18" cy="18" r="15" fill="none" strokeWidth="4" stroke="currentColor" opacity="0.18" />
      <circle cx="18" cy="18" r="15" fill="none" strokeWidth="4" strokeLinecap="round" stroke="#a3e635" pathLength="100" strokeDasharray={`${percent} 100`} className="ring-draw" />
    </svg>
  )
}

/** One tied dot per item, as in bandhani cloth. Large counts stop at 40 and say so. */
export function Tally({ value, color }: { value: number; color: string }) {
  const dots = Math.min(value, 40)
  return (
    <div className="mt-3 flex min-h-5 flex-wrap content-start items-center gap-1" aria-hidden>
      {dots === 0 && <span className="size-2 rounded-full border border-dashed border-slate-400" />}
      {Array.from({ length: dots }, (_, i) => <span key={i} className="tie size-2 rounded-full" style={{ color, animationDelay: `${i * 18}ms` }} />)}
      {value > dots && <span className="text-xs text-slate-500">+{value - dots}</span>}
    </div>
  )
}

/** Our own mark: a diamond of tied dots. */
export const Mark = () => (
  <svg viewBox="0 0 40 40" className="size-8 shrink-0" aria-hidden>
    {[[20, 5, 3], [12.5, 12.5, 3], [27.5, 12.5, 3], [5, 20, 3], [20, 20, 5], [35, 20, 3], [12.5, 27.5, 3], [27.5, 27.5, 3], [20, 35, 3]].map(([x, y, r], i) =>
      <circle key={i} cx={x} cy={y} r={r} fill={r === 5 ? '#db2777' : i % 2 ? '#f97316' : '#5b45f0'} />)}
  </svg>
)
