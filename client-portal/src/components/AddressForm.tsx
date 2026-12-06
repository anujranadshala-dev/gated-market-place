import type { AddressInput } from '../lib/types';

export const EMPTY_ADDRESS: AddressInput = {
  label: 'Home',
  recipientName: '',
  street: '',
  apartment: '',
  city: '',
  state: '',
  zipCode: '',
  country: 'India',
  phone: '',
};

export function validateAddress(a: AddressInput): string {
  if (a.recipientName.trim().length < 2) return 'Add the recipient’s name.';
  if (a.street.trim().length < 3) return 'Add a street address.';
  if (a.city.trim().length < 2) return 'Add a city.';
  if (a.state.trim().length < 2) return 'Add a state.';
  if (a.zipCode.trim().length < 3) return 'Add a PIN code.';
  return '';
}

/** Controlled address fields; the parent owns the value. */
export function AddressFields({ value, onChange, showLabel = true }: { value: AddressInput; onChange: (next: AddressInput) => void; showLabel?: boolean }) {
  const field = (key: keyof AddressInput) => ({
    id: `addr-${key}`,
    value: String(value[key] ?? ''),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [key]: e.target.value }),
  });

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className={showLabel ? '' : 'sm:col-span-2'}>
        <label className="label" htmlFor="addr-recipientName">Recipient</label>
        <input className="input" autoComplete="name" {...field('recipientName')} />
      </div>
      {showLabel && (
        <div>
          <label className="label" htmlFor="addr-label">Label</label>
          <input className="input" placeholder="Home, Office…" {...field('label')} />
        </div>
      )}
      <div className="sm:col-span-2">
        <label className="label" htmlFor="addr-street">Street address</label>
        <input className="input" autoComplete="address-line1" {...field('street')} />
      </div>
      <div>
        <label className="label" htmlFor="addr-apartment">Apartment / floor <span className="font-normal text-ink-400">optional</span></label>
        <input className="input" autoComplete="address-line2" {...field('apartment')} />
      </div>
      <div>
        <label className="label" htmlFor="addr-city">City</label>
        <input className="input" autoComplete="address-level2" {...field('city')} />
      </div>
      <div>
        <label className="label" htmlFor="addr-state">State</label>
        <input className="input" autoComplete="address-level1" {...field('state')} />
      </div>
      <div>
        <label className="label" htmlFor="addr-zipCode">PIN code</label>
        <input className="input" inputMode="numeric" autoComplete="postal-code" {...field('zipCode')} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="addr-phone">Phone <span className="font-normal text-ink-400">for the courier</span></label>
        <input className="input" type="tel" autoComplete="tel" {...field('phone')} />
      </div>
    </div>
  );
}
