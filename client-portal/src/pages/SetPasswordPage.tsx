import { Check, KeyRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ErrorNote, Spinner } from '../components/ui';
import { api } from '../lib/api';
import { setUser, toast, useAppDispatch, useAppSelector } from '../store';

/** First sign-in: replace the one-time password from the invitation with a personal one. */
export default function SetPasswordPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { user, status } = useAppSelector((s) => s.auth);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (status === 'idle') return null;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.mustChangePassword) return <Navigate to="/" replace />;

  const rules = [
    { ok: password.length >= 8, label: 'At least 8 characters' },
    { ok: /[A-Za-z]/.test(password), label: 'Contains a letter' },
    { ok: /[0-9]/.test(password), label: 'Contains a number' },
    { ok: password.length > 0 && password === confirm, label: 'Both entries match' },
  ];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rules.every((r) => r.ok)) return setError('Your new password does not meet the requirements yet.');
    setBusy(true);
    setError('');
    try {
      const res = await api.changePassword(password);
      dispatch(setUser(res.user));
      toast.success('Password set. Welcome to your private stores!');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not set your password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-5 py-12">
      <form onSubmit={submit} className="card w-full max-w-md p-8" noValidate>
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gold-400/15 text-gold-600">
          <KeyRound size={24} />
        </span>
        <h1 className="mt-5 font-display text-3xl font-semibold">Hello, {user.fullName.split(' ')[0]}.</h1>
        <p className="mt-2 text-sm text-ink-500 dark:text-ink-400">You signed in with a one-time password. Choose your own to finish setting up your membership.</p>

        <div className="mt-7 space-y-4">
          <div>
            <label className="label" htmlFor="new">New password</label>
            <input id="new" type="password" className="input" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="confirm">Confirm password</label>
            <input id="confirm" type="password" className="input" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          <ul className="grid grid-cols-2 gap-2 text-xs">
            {rules.map((r) => (
              <li key={r.label} className={`flex items-center gap-1.5 ${r.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-ink-400'}`}>
                <Check size={13} /> {r.label}
              </li>
            ))}
          </ul>
          {error && <ErrorNote>{error}</ErrorNote>}
          <button type="submit" className="btn-primary h-12 w-full" disabled={busy}>
            {busy ? <Spinner /> : 'Save and start shopping'}
          </button>
        </div>
      </form>
    </div>
  );
}
