import { Home, LogOut, MapPin, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AddressFields, EMPTY_ADDRESS, validateAddress } from '../components/AddressForm';
import { TierCard } from '../components/TierCard';
import { ErrorNote, Modal, Spinner } from '../components/ui';
import { api } from '../lib/api';
import { formatDate, TIER_LABEL, TIER_PERKS } from '../lib/format';
import type { Address, AddressInput, Tier } from '../lib/types';
import { setUser, signedOut, toast, useAppDispatch, useAppSelector } from '../store';

const LADDER: { tier: Tier; how: string }[] = [
  { tier: 'BRONZE', how: 'Where every invitation starts' },
  { tier: 'SILVER', how: 'Automatic at ₹2.5L lifetime spend' },
  { tier: 'GOLD', how: 'Automatic at ₹10L lifetime spend' },
  { tier: 'VIP_BLACK', how: 'By invitation from a store owner' },
];

export default function AccountPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector((s) => s.auth.user)!;

  const [fullName, setFullName] = useState(user.fullName);
  const [mobile, setMobile] = useState(user.mobileNumber);
  const [savingProfile, setSavingProfile] = useState(false);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [savingPw, setSavingPw] = useState(false);
  const [pwError, setPwError] = useState('');

  const [editing, setEditing] = useState<Address | 'new' | null>(null);
  const [draft, setDraft] = useState<AddressInput>(EMPTY_ADDRESS);
  const [addrError, setAddrError] = useState('');
  const [savingAddr, setSavingAddr] = useState(false);

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.updateProfile({ fullName: fullName.trim(), mobileNumber: mobile.trim() });
      dispatch(setUser(res.user));
      toast.success('Profile saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    setSavingPw(true);
    setPwError('');
    try {
      const res = await api.changePassword(next, current);
      dispatch(setUser(res.user));
      setCurrent('');
      setNext('');
      toast.success('Password updated.');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Could not update your password.');
    } finally {
      setSavingPw(false);
    }
  };

  const openAddress = (a: Address | 'new') => {
    setEditing(a);
    setAddrError('');
    setDraft(a === 'new' ? { ...EMPTY_ADDRESS, recipientName: user.fullName, phone: user.mobileNumber } : { ...a });
  };

  const saveAddress = async (e: FormEvent) => {
    e.preventDefault();
    const problem = validateAddress(draft);
    if (problem) return setAddrError(problem);
    setSavingAddr(true);
    try {
      const res = editing === 'new' ? await api.addAddress(draft) : await api.updateAddress((editing as Address).id, draft);
      dispatch(setUser(res.user));
      toast.success(res.message);
      setEditing(null);
    } catch (err) {
      setAddrError(err instanceof Error ? err.message : 'Could not save the address.');
    } finally {
      setSavingAddr(false);
    }
  };

  const addressAction = async (fn: () => Promise<{ message: string; user: typeof user }>) => {
    try {
      const res = await fn();
      dispatch(setUser(res.user));
      toast.success(res.message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong.');
    }
  };

  const logout = async () => {
    await api.logout().catch(() => undefined);
    dispatch(signedOut());
    navigate('/login');
  };

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-display text-4xl font-semibold">Account</h1>
      <p className="mt-2 text-sm text-ink-500 dark:text-ink-400">Member since {formatDate(user.createdAt)}</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-6">
          <TierCard user={user} />
          <section className="card p-6">
            <h2 className="font-semibold">How tiers work</h2>
            <ol className="mt-4 space-y-3">
              {LADDER.map(({ tier, how }) => {
                const reached = ['BRONZE', 'SILVER', 'GOLD', 'VIP_BLACK'].indexOf(user.tier) >= ['BRONZE', 'SILVER', 'GOLD', 'VIP_BLACK'].indexOf(tier);
                return (
                  <li key={tier} className={`flex gap-3 rounded-2xl p-3 ${user.tier === tier ? 'bg-ink-100 dark:bg-ink-800' : ''}`}>
                    <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${reached ? 'bg-ink-950 text-white dark:bg-gold-400 dark:text-ink-950' : 'bg-ink-100 text-ink-400 dark:bg-ink-800'}`}>
                      {reached ? '✓' : ''}
                    </span>
                    <div>
                      <p className="text-sm font-semibold">{TIER_LABEL[tier]} <span className="font-normal text-ink-400">· {how}</span></p>
                      <p className="text-xs text-ink-500 dark:text-ink-400">{TIER_PERKS[tier].join(' · ')}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
            <p className="mt-4 text-xs text-ink-400">Tiers never go down. Cancelled orders don’t count towards your spend.</p>
          </section>
        </div>

        <div className="space-y-6">
          <form onSubmit={saveProfile} className="card space-y-4 p-6">
            <h2 className="font-semibold">Profile</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="name">Full name</label>
                <input id="name" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="mobile">Mobile</label>
                <input id="mobile" type="tel" className="input" value={mobile} onChange={(e) => setMobile(e.target.value)} />
              </div>
              <div>
                <label className="label">Username</label>
                <input className="input" value={'@' + user.username} disabled />
              </div>
              <div>
                <label className="label">Email</label>
                <input className="input" value={user.email} disabled />
              </div>
            </div>
            <div className="flex justify-end">
              <button type="submit" className="btn-primary" disabled={savingProfile}>{savingProfile ? <Spinner /> : 'Save profile'}</button>
            </div>
          </form>

          <section className="card p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Addresses</h2>
              <button type="button" className="btn-secondary btn-sm" onClick={() => openAddress('new')} disabled={user.addresses.length >= 10}>
                <Plus size={14} /> Add
              </button>
            </div>
            {user.addresses.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-ink-50 p-4 text-sm text-ink-500 dark:bg-ink-800/50">No saved addresses yet. Add one here or at checkout.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {user.addresses.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 rounded-2xl border border-ink-200 p-4 dark:border-ink-700">
                    <span className="mt-0.5 text-ink-400">{a.label.toLowerCase() === 'home' ? <Home size={17} /> : <MapPin size={17} />}</span>
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-semibold">
                        {a.label} {a.isDefault && <span className="chip ml-1 bg-gold-400/20 text-gold-600">Default</span>}
                      </p>
                      <p className="mt-0.5 text-ink-500 dark:text-ink-400">{a.recipientName} · {a.street}{a.apartment ? `, ${a.apartment}` : ''}, {a.city}, {a.state} {a.zipCode}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {!a.isDefault && (
                        <button type="button" className="btn-ghost h-8 w-8 !p-0" title="Make default" onClick={() => addressAction(() => api.setDefaultAddress(a.id))}>
                          <Star size={15} />
                        </button>
                      )}
                      <button type="button" className="btn-ghost h-8 w-8 !p-0" title="Edit" onClick={() => openAddress(a)}>
                        <Pencil size={15} />
                      </button>
                      <button type="button" className="btn-ghost h-8 w-8 !p-0 hover:!text-rose-600" title="Delete" onClick={() => addressAction(() => api.deleteAddress(a.id))}>
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <form onSubmit={savePassword} className="card space-y-4 p-6">
            <h2 className="font-semibold">Password</h2>
            {user.isDemo ? (
              <p className="rounded-2xl bg-ink-50 p-4 text-sm text-ink-500 dark:bg-ink-800/50">Demo member passwords stay fixed so every visitor can sign in.</p>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="current">Current password</label>
                    <input id="current" type="password" className="input" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
                  </div>
                  <div>
                    <label className="label" htmlFor="next">New password</label>
                    <input id="next" type="password" className="input" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="8+ chars, letters & numbers" />
                  </div>
                </div>
                {pwError && <ErrorNote>{pwError}</ErrorNote>}
                <div className="flex justify-end">
                  <button type="submit" className="btn-primary" disabled={savingPw || !current || !next}>{savingPw ? <Spinner /> : 'Update password'}</button>
                </div>
              </>
            )}
          </form>

          <button type="button" onClick={logout} className="btn-secondary w-full">
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </div>

      <Modal open={editing !== null} onClose={() => setEditing(null)} label="Address">
        <form onSubmit={saveAddress} className="p-6 sm:p-8">
          <h2 className="font-display text-2xl font-semibold">{editing === 'new' ? 'New address' : 'Edit address'}</h2>
          <div className="mt-6">
            <AddressFields value={draft} onChange={setDraft} />
          </div>
          {addrError && <div className="mt-4"><ErrorNote>{addrError}</ErrorNote></div>}
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={savingAddr}>{savingAddr ? <Spinner /> : 'Save address'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
