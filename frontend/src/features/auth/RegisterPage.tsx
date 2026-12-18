import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../../shared/api/http';
import { useAuth } from '../../shared/store/auth';
import { Button, Field, PasswordField } from '../../shared/ui/primitives';
import { toast } from '../../shared/ui/toast';
import { AuthShell } from './AuthShell';

export function RegisterPage() {
  const [form, setForm] = useState({ email: '', username: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const setSession = useAuth((s) => s.setSession);
  const navigate = useNavigate();
  const update = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { accessToken, user } = await api.register(form.email, form.username, form.password);
      setSession(accessToken, user);
      toast('Welcome! You received 1000 coins and two starter decks.', 'success');
      navigate('/', { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Create your account" subtitle="Get 1000 coins and two starter decks for free.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" type="email" autoComplete="email" required value={form.email} onChange={update('email')} />
        <Field label="Username" autoComplete="username" required pattern="[A-Za-z0-9_]{3,24}" title="3-24 letters, numbers or underscores" value={form.username} onChange={update('username')} />
        <PasswordField label="Password" autoComplete="new-password" required minLength={8} placeholder="8+ characters, a letter and a number" value={form.password} onChange={update('password')} />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <Button className="w-full" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-400">
        Already have an account? <Link to="/login" className="font-medium text-amber-300 hover:text-amber-200">Log in</Link>
      </p>
    </AuthShell>
  );
}
