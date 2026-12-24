import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../../shared/api/http';
import { useAuth } from '../../shared/store/auth';
import { Button, Field, PasswordField } from '../../shared/ui/primitives';
import { toast } from '../../shared/ui/toast';
import { AuthShell } from './AuthShell';
import { t } from '../../shared/i18n';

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
      toast(t('Welcome! You received 1000 coins and ready-made decks.'), 'success');
      navigate('/', { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title={t('Create your account')} subtitle={t('Get 1000 coins and ready-made decks for free.')}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('Email')} type="email" autoComplete="email" required value={form.email} onChange={update('email')} />
        <Field label={t('Username')} autoComplete="username" required pattern="[A-Za-z0-9_]{3,24}" title={t('3-24 letters, numbers or underscores')} value={form.username} onChange={update('username')} />
        <PasswordField label={t('Password')} autoComplete="new-password" required minLength={8} placeholder={t('8+ characters, a letter and a number')} value={form.password} onChange={update('password')} />
        {error && <p className="text-sm text-foe">{error}</p>}
        <Button className="w-full" disabled={busy}>{busy ? t('Creating…') : t('Create account')}</Button>
      </form>
      <p className="mt-6 text-center text-sm text-mist">
        {t('Already have an account?')} <Link to="/login" className="font-bold text-gold hover:text-[#fff0c0]">{t('Log in')}</Link>
      </p>
    </AuthShell>
  );
}
