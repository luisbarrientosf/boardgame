import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../../shared/api/http';
import { Button, Field } from '../../shared/ui/primitives';
import { AuthShell } from './AuthShell';
import { t } from '../../shared/i18n';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      setSent((await api.forgotPassword(email)).message);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <AuthShell title={t('Recover your password')} subtitle={t('We will email you a link to choose a new one.')}>
      {sent ? (
        <div className="space-y-3 text-sm">
          <p className="rounded-lg bg-emerald-500/10 p-3 text-emerald-300 ring-1 ring-emerald-500/30">{t(sent)}</p>
          <p className="text-mist">
            {t('Local development: the email arrives here')} <a className="text-gold underline" href="http://localhost:8025" target="_blank" rel="noreferrer">Mailpit</a>.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label={t('Email')} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <p className="text-sm text-foe">{error}</p>}
          <Button className="w-full">{t('Send reset link')}</Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link to="/login" className="text-mist hover:text-gold">{t('Back to log in')}</Link>
      </p>
    </AuthShell>
  );
}
