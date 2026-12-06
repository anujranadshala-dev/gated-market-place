import { Pipe, PipeTransform } from '@angular/core';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inrPrecise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatMoney(value: number | null | undefined, precise = false): string {
  return (precise ? inrPrecise : inr).format(value ?? 0);
}

/** ₹1.2L / ₹3.4Cr style compact amounts for KPI cards. */
export function formatCompactMoney(value: number): string {
  if (value >= 1e7) return `₹${(value / 1e7).toFixed(2)}Cr`;
  if (value >= 1e5) return `₹${(value / 1e5).toFixed(1)}L`;
  if (value >= 1e3) return `₹${(value / 1e3).toFixed(1)}k`;
  return formatMoney(value);
}

export function timeAgo(iso?: string): string {
  if (!iso) return '—';
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDate(iso?: string, withTime = false): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  });
}

@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(value: number | null | undefined, precise = false): string {
    return formatMoney(value, precise);
  }
}

@Pipe({ name: 'compactMoney' })
export class CompactMoneyPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return formatCompactMoney(value ?? 0);
  }
}

@Pipe({ name: 'ago' })
export class TimeAgoPipe implements PipeTransform {
  transform(value?: string): string {
    return timeAgo(value);
  }
}

@Pipe({ name: 'date2' })
export class DatePipe2 implements PipeTransform {
  transform(value?: string, withTime = false): string {
    return formatDate(value, withTime);
  }
}
