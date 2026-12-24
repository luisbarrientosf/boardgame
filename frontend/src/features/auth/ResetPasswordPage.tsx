import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { api } from '../../shared/api/http';
import { Button, PasswordField } from '../../shared/ui/primitives';
import { toast } from '../../shared/ui/toast';
import { AuthShell } from './AuthShell';
import { t } from '../../shared/i18n';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) return setError(t('Passwords do not match'));
    try {
      toast(t((await api.resetPassword(token, password)).message), 'success');
      navigate('/login');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <AuthShell title={t('Choose a new password')} subtitle={t('The link is valid for 30 minutes and can be used once.')}>
      {!token ? (
        <p className="text-sm text-foe">{t('This link is missing its token. Request a new one.')}</p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <PasswordField label={t('New password')} autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          <PasswordField label={t('Repeat password')} autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          {error && <p className="text-sm text-foe">{error}</p>}
          <Button className="w-full">{t('Update password')}</Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link to="/forgot-password" className="text-mist hover:text-gold">{t('Request a new link')}</Link>
      </p>
    </AuthShell>
  );
}
