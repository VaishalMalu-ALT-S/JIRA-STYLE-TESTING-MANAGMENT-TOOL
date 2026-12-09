import { ClipboardCheck } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Button, ErrorBox, Field } from '../components/ui'
import { supabase } from '../lib/supabase'

export const AuthShell = ({ title, children }: { title: string; children: ReactNode }) => (
  <main className="flex min-h-screen items-center justify-center p-4">
    <div className="card w-full max-w-sm space-y-4 border-t-4 border-t-marigold p-6">
      <div className="flex items-center gap-2 text-primary"><ClipboardCheck className="size-6" /><span className="text-lg font-semibold">Gujarat</span></div>
      <h1 className="text-base font-semibold">{title}</h1>
      {children}
    </div>
  </main>
)

type Mode = 'in' | 'up' | 'forgot'

export function AuthPage() {
  const [mode, setMode] = useState<Mode>('in')
  const [error, setError] = useState<unknown>()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const email = String(f.get('email')).trim()
    const password = String(f.get('password') ?? '')
    setBusy(true); setError(undefined); setNote('')
    const res = mode === 'in' ? await supabase.auth.signInWithPassword({ email, password })
      : mode === 'up' ? await supabase.auth.signUp({ email, password, options: { data: { full_name: String(f.get('name')) }, emailRedirectTo: window.location.origin } })
      : await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` })
    setBusy(false)
    if (res.error) setError(res.error)
    else if (mode !== 'in') setNote('Check your email to continue.')
  }

  return (
    <AuthShell title={mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create your account' : 'Reset your password'}>
      <form className="space-y-3" onSubmit={submit}>
        {mode === 'up' && <Field label="Full name"><input name="name" className="input" required autoComplete="name" /></Field>}
        <Field label="Email"><input name="email" type="email" className="input" required autoComplete="email" /></Field>
        {mode !== 'forgot' && <Field label="Password"><input name="password" type="password" className="input" required minLength={8} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></Field>}
        {error != null && <ErrorBox error={error} />}
        {note && <p role="status" className="text-green-700">{note}</p>}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Register' : 'Send reset link'}</Button>
      </form>
      <div className="flex justify-between">
        <Button variant="ghost" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'Create account' : 'Back to sign in'}</Button>
        {mode === 'in' && <Button variant="ghost" onClick={() => setMode('forgot')}>Forgot password?</Button>}
      </div>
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
        <Field label="New password"><input name="password" type="password" className="input" required minLength={8} autoComplete="new-password" /></Field>
        {error != null && <ErrorBox error={error} />}
        <Button type="submit" variant="primary" className="w-full">Update password</Button>
      </form>
    </AuthShell>
  )
}
