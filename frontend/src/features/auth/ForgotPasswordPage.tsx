import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../../shared/api/http';
import { Button, Field } from '../../shared/ui/primitives';
import { AuthShell } from './AuthShell';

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
    <AuthShell title="Recover your password" subtitle="We will email you a link to choose a new one.">
      {sent ? (
        <div className="space-y-3 text-sm">
          <p className="rounded-lg bg-emerald-500/10 p-3 text-emerald-300 ring-1 ring-emerald-500/30">{sent}</p>
          <p className="text-mist">
            Local development: open <a className="text-gold underline" href="http://localhost:8025" target="_blank" rel="noreferrer">Mailpit</a> to see the email.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <p className="text-sm text-foe">{error}</p>}
          <Button className="w-full">Send reset link</Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link to="/login" className="text-mist hover:text-gold">Back to log in</Link>
      </p>
    </AuthShell>
  );
}
