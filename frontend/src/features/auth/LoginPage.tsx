import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { api } from '../../shared/api/http';
import { useAuth } from '../../shared/store/auth';
import { Button, Field, PasswordField } from '../../shared/ui/primitives';
import { AuthShell } from './AuthShell';
import { t } from '../../shared/i18n';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const setSession = useAuth((s) => s.setSession);
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { accessToken, user } = await api.login(email, password);
      setSession(accessToken, user);
      navigate(from, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title={t('Welcome back')} subtitle={t('Log in to continue your journey.')}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('Email')} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordField label={t('Password')} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="text-sm text-foe">{error}</p>}
        <Button className="w-full" disabled={busy}>{busy ? t('Logging in…') : t('Log in')}</Button>
      </form>
      <div className="mt-6 flex justify-between text-sm">
        <Link to="/forgot-password" className="text-mist hover:text-gold">{t('Forgot password?')}</Link>
        <Link to="/register" className="font-bold text-gold hover:text-[#fff0c0]">{t('Create account')}</Link>
      </div>
    </AuthShell>
  );
}
