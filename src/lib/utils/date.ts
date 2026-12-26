/**
 * Date handling.
 *
 * Vercel runs in UTC; the dormitory is in UTC+7. A bare `new Date()` files
 * late-evening Bangkok activity under the previous day and can bill the wrong
 * month, so business dates always go through this module.
 *
 * Calendar dates are plain 'YYYY-MM-DD' strings, matching PostgreSQL `date`.
 * They sort and compare correctly as strings, and carry no timezone to lose.
 */

export const BANGKOK_TZ = 'Asia/Bangkok';

/** 'YYYY-MM-DD' — a PostgreSQL `date`. */
export type IsoDate = string;

const ISO_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: BANGKOK_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today's calendar date in Thailand. */
export function bangkokToday(now: Date = new Date()): IsoDate {
  return ISO_DATE_FORMATTER.format(now);
}

/** First day of the month containing `date`. Matches invoices.billing_month. */
export function billingMonthOf(date: IsoDate): IsoDate {
  return `${date.slice(0, 7)}-01`;
}

/** The current billing month in Thailand. */
export function currentBillingMonth(now: Date = new Date()): IsoDate {
  return billingMonthOf(bangkokToday(now));
}

/** Shift a billing month by whole months. `addMonths('2026-08-01', -1)` -> '2026-07-01'. */
export function addMonths(month: IsoDate, delta: number): IsoDate {
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7)) - 1 + delta;
  const targetYear = year + Math.floor(monthIndex / 12);
  const targetMonth = ((monthIndex % 12) + 12) % 12;
  return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-01`;
}

/**
 * Whole days from `from` to `to`. Negative when `to` is earlier.
 * Uses UTC noon so a DST-free +07:00 offset cannot shift the result.
 */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  const MS_PER_DAY = 86_400_000;
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / MS_PER_DAY);
}

/** Shift a calendar date by whole days. `addDays('2026-08-05', 5)` -> '2026-08-10'. */
export function addDays(date: IsoDate, days: number): IsoDate {
  const shifted = new Date(`${date}T12:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Whole calendar months from `start` to `end`, treating `end` as the
 * contract's inclusive last day (matching contracts.end_date, e.g. a 3-year
 * lease from 2025-01-01 is stored ending 2027-12-31, one day short of the
 * anniversary) -- shown on the contract's "ระยะเวลาเช่า" clause.
 */
export function monthsBetween(start: IsoDate, end: IsoDate): number {
  const exclusiveEnd = addDays(end, 1);
  const startYear = Number(start.slice(0, 4));
  const startMonth = Number(start.slice(5, 7));
  const startDay = Number(start.slice(8, 10));
  const endYear = Number(exclusiveEnd.slice(0, 4));
  const endMonth = Number(exclusiveEnd.slice(5, 7));
  const endDay = Number(exclusiveEnd.slice(8, 10));

  let months = (endYear - startYear) * 12 + (endMonth - startMonth);
  if (endDay < startDay) months -= 1;
  return months;
}

/**
 * True when `dueDate`, plus an optional grace period, is strictly before
 * `today`. Mirrors recalc_invoice() / payment_grace_days().
 */
export function isPastDue(
  dueDate: IsoDate,
  today: IsoDate = bangkokToday(),
  graceDays = 0,
): boolean {
  const cutoff = graceDays > 0 ? addDays(dueDate, graceDays) : dueDate;
  return cutoff < today;
}

/** Due date for a billing month, clamping to the last day of short months. */
export function dueDateFor(billingMonth: IsoDate, paymentDueDay: number): IsoDate {
  const year = Number(billingMonth.slice(0, 4));
  const month = Number(billingMonth.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(Math.max(paymentDueDay, 1), lastDay);
  return `${billingMonth.slice(0, 7)}-${String(day).padStart(2, '0')}`;
}

/** Days a late bill gets before it falls due. */
export const LATE_BILL_DAYS_TO_PAY = 5;

/**
 * When a bill issued on `issueDate` falls due: the contract's due day in the
 * billing month, as always -- unless that day has already passed when the bill
 * is issued (a bill generated late, or a tenant who moved in after the due
 * day), in which case it is due LATE_BILL_DAYS_TO_PAY days after issuing. So a
 * bill is never overdue the day it is created, and bills issued on time keep
 * their usual due date.
 */
export function invoiceDueDate(
  billingMonth: IsoDate,
  paymentDueDay: number,
  issueDate: IsoDate,
): IsoDate {
  const usual = dueDateFor(billingMonth, paymentDueDay);
  return usual < issueDate ? addDays(issueDate, LATE_BILL_DAYS_TO_PAY) : usual;
}

const DATE_STYLES: Record<'th' | 'en', Intl.DateTimeFormatOptions> = {
  // Thai users expect the Buddhist calendar in day/month/year order.
  th: { timeZone: BANGKOK_TZ, dateStyle: 'medium' },
  en: { timeZone: BANGKOK_TZ, dateStyle: 'medium' },
};

/** Display a calendar date in the user's locale (Buddhist era for Thai). */
export function formatDate(date: IsoDate | null | undefined, locale: 'th' | 'en'): string {
  if (!date) return '-';
  const intlLocale = locale === 'th' ? 'th-TH-u-ca-buddhist' : 'en-GB';
  return new Intl.DateTimeFormat(intlLocale, DATE_STYLES[locale]).format(
    new Date(`${date}T12:00:00Z`),
  );
}

/** Display a timestamp as Bangkok date and time, e.g. '25 ธ.ค. 2569 23:05' / '25 Dec 2026, 23:05'. */
export function formatDateTime(timestamp: string | null | undefined, locale: 'th' | 'en'): string {
  if (!timestamp) return '-';
  const intlLocale = locale === 'th' ? 'th-TH-u-ca-buddhist' : 'en-GB';
  return new Intl.DateTimeFormat(intlLocale, {
    timeZone: BANGKOK_TZ,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp));
}

/** Display a billing month, e.g. 'ส.ค. 2569' / 'Aug 2026'. */
export function formatBillingMonth(month: IsoDate | null | undefined, locale: 'th' | 'en'): string {
  if (!month) return '-';
  const intlLocale = locale === 'th' ? 'th-TH-u-ca-buddhist' : 'en-GB';
  return new Intl.DateTimeFormat(intlLocale, {
    timeZone: BANGKOK_TZ,
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${month}T12:00:00Z`));
}

/** Full month name for a 1-12 month number, e.g. 'สิงหาคม' / 'August'. */
export function formatMonthName(month: number, locale: 'th' | 'en'): string {
  return new Intl.DateTimeFormat(locale === 'th' ? 'th-TH' : 'en-GB', {
    timeZone: 'UTC',
    month: 'long',
  }).format(new Date(Date.UTC(2000, month - 1, 15)));
}

/** A Gregorian year for display: Buddhist era for Thai ('2569'), as-is for English ('2026'). */
export function formatYear(year: number, locale: 'th' | 'en'): string {
  return String(locale === 'th' ? year + 543 : year);
}

/** Display a billing month as its full date range, e.g. '1–30 ก.ย. 2569' / '1–30 Sep 2026'. */
export function formatBillingPeriod(
  month: IsoDate | null | undefined,
  locale: 'th' | 'en',
): string {
  if (!month) return '-';
  const lastDay = addDays(addMonths(month, 1), -1);
  const intlLocale = locale === 'th' ? 'th-TH-u-ca-buddhist' : 'en-GB';
  const startDay = new Intl.DateTimeFormat(intlLocale, {
    timeZone: BANGKOK_TZ,
    day: 'numeric',
  }).format(new Date(`${month}T12:00:00Z`));
  const endLabel = new Intl.DateTimeFormat(intlLocale, {
    timeZone: BANGKOK_TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${lastDay}T12:00:00Z`));
  return `${startDay}–${endLabel}`;
}
