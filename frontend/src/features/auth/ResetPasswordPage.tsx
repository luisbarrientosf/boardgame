import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { api } from '../../shared/api/http';
import { Button, Field } from '../../shared/ui/primitives';
import { toast } from '../../shared/ui/toast';
import { AuthShell } from './AuthShell';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) return setError('Passwords do not match');
    try {
      toast((await api.resetPassword(token, password)).message, 'success');
      navigate('/login');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <AuthShell title="Choose a new password" subtitle="The link is valid for 30 minutes and can be used once.">
      {!token ? (
        <p className="text-sm text-red-400">This link is missing its token. Request a new one.</p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="New password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          <Field label="Repeat password" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          {error && <p className="text-sm text-red-400">{error}</p>}
          <Button className="w-full">Update password</Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link to="/forgot-password" className="text-slate-400 hover:text-amber-300">Request a new link</Link>
      </p>
    </AuthShell>
  );
}
