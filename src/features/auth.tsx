import { ArrowLeft } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button, ErrorBox } from '../components/ui'
import { COMPANY, PRODUCT, TAGLINE, WEBSITE } from '../lib/brand'
import { supabase } from '../lib/supabase'

/** Floating test-themed shapes drawn for this product; they drift slowly behind the card. */
function Scenery({ side }: { side: 'left' | 'right' }) {
  const left = side === 'left'
  return (
    <div aria-hidden className={`pointer-events-none absolute bottom-0 hidden w-80 lg:block xl:w-96 ${left ? 'left-0' : 'right-0'}`}>
      <svg viewBox="0 0 360 420" className="w-full overflow-visible">
        <ellipse cx="180" cy="392" rx="150" ry="16" fill="#5b45f0" opacity="0.12" />
        {left ? <>
          <g className="float-a">
            <rect x="40" y="170" width="190" height="130" rx="18" fill="#fff" stroke="#e8e7f2" />
            {[0, 1, 2].map((i) => <g key={i}>
              <rect x="60" y={192 + i * 34} width="22" height="22" rx="7" fill={['#00875a', '#00875a', '#de350b'][i]} />
              <path d={i === 2 ? 'M66 198l10 10M76 198 66 208' : 'M66 203l5 5 8-9'} stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              <rect x="94" y={197 + i * 34} width={[110, 88, 100][i]} height="10" rx="5" fill="#e8e7f2" />
            </g>)}
          </g>
          <g className="float-b">
            <rect x="150" y="70" width="150" height="110" rx="18" fill="#171336" />
            {[26, 50, 74, 38, 62].map((h, i) => <rect key={i} x={170 + i * 24} y={160 - h} width="14" height={h} rx="5" fill={['#8b5cf6', '#2f6bff', '#a3e635', '#8b5cf6', '#a3e635'][i]} />)}
          </g>
          <circle className="float-c" cx="70" cy="110" r="26" fill="#a3e635" />
          <circle className="float-a" cx="318" cy="238" r="10" fill="#f97316" />
        </> : <>
          <g className="float-b">
            <circle cx="200" cy="150" r="62" fill="#fff" stroke="#5b45f0" strokeWidth="10" />
            <path d="M246 196l56 58" stroke="#5b45f0" strokeWidth="16" strokeLinecap="round" />
            <ellipse cx="200" cy="158" rx="22" ry="28" fill="#de350b" />
            <circle cx="200" cy="124" r="11" fill="#de350b" />
            <path d="M178 150l-18-8M178 164l-20 2M222 150l18-8M222 164l20 2" stroke="#de350b" strokeWidth="5" strokeLinecap="round" />
          </g>
          <g className="float-a">
            <rect x="40" y="250" width="170" height="104" rx="18" fill="#fff" stroke="#e8e7f2" />
            <circle cx="95" cy="302" r="28" fill="none" stroke="#e8e7f2" strokeWidth="12" />
            <circle cx="95" cy="302" r="28" fill="none" stroke="#00875a" strokeWidth="12" strokeDasharray="130 176" strokeLinecap="round" transform="rotate(-90 95 302)" />
            <rect x="140" y="284" width="52" height="9" rx="4.500" fill="#e8e7f2" /><rect x="140" y="304" width="38" height="9" rx="4.500" fill="#e8e7f2" />
          </g>
          <circle className="float-c" cx="300" cy="320" r="24" fill="#8b5cf6" />
          <circle className="float-b" cx="60" cy="190" r="9" fill="#a3e635" />
        </>}
      </svg>
    </div>
  )
}

export const AuthShell = ({ title, children, subtitle }: { title: string; children: ReactNode; subtitle?: string }) => (
  <main className="auth-bg relative flex min-h-screen flex-col items-center justify-center overflow-hidden p-4">
    <Scenery side="left" /><Scenery side="right" />
    <div className="card auth-card relative z-10 w-full max-w-[26rem] space-y-5 p-8 sm:p-10">
      <div className="text-center">
        <span className="inline-block rounded-xl bg-white p-2"><img src="/alt-s-logo.png" alt="ALT-S" width="131" height="50" className="h-[50px] w-auto" /></span>
        <p className="mt-3 text-lg font-bold tracking-tight text-primary">{PRODUCT}</p>
      </div>
      <h1 className="text-center text-base font-semibold">{title}</h1>
      {subtitle && <p className="-mt-3 text-center text-slate-500">{subtitle}</p>}
      {children}
      <div className="border-t border-line pt-4 text-center text-xs text-slate-500">
        <p className="font-semibold text-navy">{COMPANY}</p>
        <p>{TAGLINE}</p>
        <p className="mt-2"><a className="text-primary hover:underline" href={WEBSITE} target="_blank" rel="noreferrer">alt-s.in</a></p>
      </div>
    </div>
  </main>
)

type Step = 'email' | 'password' | 'signup' | 'forgot'

const BIG = 'w-full min-h-11'

export function AuthPage() {
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [error, setError] = useState<unknown>()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => { field.current?.focus() }, [step])

  const go = (next: Step) => { setStep(next); setError(undefined); setNote('') }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    if (step === 'email') { setEmail(String(f.get('email')).trim()); return go('password') }
    const password = String(f.get('password') ?? '')
    setBusy(true); setError(undefined); setNote('')
    const res = step === 'password' ? await supabase.auth.signInWithPassword({ email, password })
      : step === 'signup' ? await supabase.auth.signUp({ email, password, options: { data: { full_name: String(f.get('name')) }, emailRedirectTo: window.location.origin } })
      : await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` })
    setBusy(false)
    if (res.error) setError(res.error)
    else if (step !== 'password') setNote(step === 'signup' ? 'Check your email to verify your account.' : 'If that address has an account, a reset link is on its way.')
  }

  const title = step === 'signup' ? 'Create your account' : step === 'forgot' ? 'Reset your password' : 'Sign in to continue'
  return (
    <AuthShell title={title} subtitle={step === 'email' ? undefined : email}>
      <form className="space-y-3" onSubmit={submit} key={step}>
        <div className="step-in space-y-3">
          {step === 'email' && <input ref={field} name="email" type="email" aria-label="Email" placeholder="Enter your email" defaultValue={email} className="input" required autoComplete="email" />}
          {step === 'signup' && <input ref={field} name="name" aria-label="Full name" placeholder="Your full name" className="input" required autoComplete="name" />}
          {(step === 'password' || step === 'signup') && <input ref={step === 'password' ? field : undefined} name="password" type="password" aria-label="Password"
            placeholder={step === 'signup' ? 'Choose a password (8+ characters)' : 'Enter your password'} className="input" required minLength={8} autoComplete={step === 'password' ? 'current-password' : 'new-password'} />}
          {error != null && <ErrorBox error={error} />}
          {note && <p role="status" className="text-green-700">{note}</p>}
          <Button type="submit" variant="primary" className={BIG} disabled={busy}>
            {busy ? 'Please wait…' : step === 'email' ? 'Continue' : step === 'password' ? 'Sign in' : step === 'signup' ? 'Create account' : 'Send reset link'}
          </Button>
        </div>
      </form>
      {step !== 'email' && <button type="button" className="mx-auto flex items-center gap-1 text-primary hover:underline" onClick={() => go('email')}><ArrowLeft className="size-4" />Use a different email</button>}
      <p className="text-center">
        {step === 'email' || step === 'password' ? <>
          <button type="button" className="text-primary hover:underline" onClick={() => go(step === 'email' ? 'forgot' : 'forgot')}>Can't sign in?</button>
          <span className="mx-2 text-slate-400">•</span>
          <button type="button" className="text-primary hover:underline" onClick={() => go('signup')}>Create an account</button>
        </> : <button type="button" className="text-primary hover:underline" onClick={() => go('email')}>Back to sign in</button>}
      </p>
    </AuthShell>
  )
}

export function ResetPassword({ done }: { done: () => void }) {
  const [error, setError] = useState<unknown>()
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const { error: err } = await supabase.auth.updateUser({ password: String(new FormData(e.currentTarget).get('password')) })
    if (err) setError(err)
    else done()
  }
  return (
    <AuthShell title="Choose a new password">
      <form className="space-y-3" onSubmit={submit}>
        <input name="password" type="password" aria-label="New password" placeholder="New password (8+ characters)" className="input" required minLength={8} autoComplete="new-password" />
        {error != null && <ErrorBox error={error} />}
        <Button type="submit" variant="primary" className={BIG}>Update password</Button>
      </form>
    </AuthShell>
  )
}
