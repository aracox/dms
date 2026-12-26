import { describe, expect, it } from 'vitest';

import {
  addDays,
  addMonths,
  bangkokToday,
  billingMonthOf,
  currentBillingMonth,
  daysBetween,
  dueDateFor,
  invoiceDueDate,
  formatDateTime,
  formatMonthName,
  formatYear,
  isPastDue,
  monthsBetween,
} from './date';

describe('bangkokToday', () => {
  it('uses the Bangkok calendar date, not the server date', () => {
    // 22:30 on 26 Aug UTC is already 05:30 on 27 Aug in Bangkok.
    expect(bangkokToday(new Date('2026-08-26T22:30:00Z'))).toBe('2026-08-27');
  });

  it('does not roll over early in the UTC day', () => {
    expect(bangkokToday(new Date('2026-08-26T01:00:00Z'))).toBe('2026-08-26');
  });

  it('handles the UTC midnight boundary', () => {
    expect(bangkokToday(new Date('2026-12-31T20:00:00Z'))).toBe('2027-01-01');
  });
});

describe('billing months', () => {
  it('normalises to the first of the month', () => {
    expect(billingMonthOf('2026-08-26')).toBe('2026-08-01');
  });

  it('derives the current billing month in Bangkok', () => {
    expect(currentBillingMonth(new Date('2026-07-31T20:00:00Z'))).toBe('2026-08-01');
  });

  it('shifts across year boundaries in both directions', () => {
    expect(addMonths('2026-01-01', -1)).toBe('2025-12-01');
    expect(addMonths('2026-12-01', 1)).toBe('2027-01-01');
    expect(addMonths('2026-08-01', 12)).toBe('2027-08-01');
    expect(addMonths('2026-08-01', -20)).toBe('2024-12-01');
  });
});

describe('due dates', () => {
  it('places the due day inside the billing month', () => {
    expect(dueDateFor('2026-08-01', 5)).toBe('2026-08-05');
  });

  it('clamps to the last day of a short month', () => {
    expect(dueDateFor('2026-02-01', 30)).toBe('2026-02-28');
    expect(dueDateFor('2028-02-01', 30)).toBe('2028-02-29'); // leap year
  });

  it('detects a past due date', () => {
    expect(isPastDue('2026-08-05', '2026-08-26')).toBe(true);
    expect(isPastDue('2026-08-28', '2026-08-26')).toBe(false);
    expect(isPastDue('2026-08-26', '2026-08-26')).toBe(false);
  });

  it('shifts a date forward by whole days, spanning a month boundary', () => {
    expect(addDays('2026-08-05', 5)).toBe('2026-08-10');
    expect(addDays('2026-08-28', 5)).toBe('2026-09-02');
  });

  it('applies a grace period before counting as past due -- due day 5 + 5 days grace = late after day 10', () => {
    expect(isPastDue('2026-08-05', '2026-08-09', 5)).toBe(false);
    expect(isPastDue('2026-08-05', '2026-08-10', 5)).toBe(false);
    expect(isPastDue('2026-08-05', '2026-08-11', 5)).toBe(true);
  });

  it('defaults the grace period to zero, matching the no-grace behaviour', () => {
    expect(isPastDue('2026-08-05', '2026-08-06')).toBe(true);
    expect(isPastDue('2026-08-05', '2026-08-06', 0)).toBe(true);
  });
});

describe('daysBetween', () => {
  it('counts forward and backward', () => {
    expect(daysBetween('2026-08-26', '2026-09-15')).toBe(20);
    expect(daysBetween('2026-08-26', '2026-08-05')).toBe(-21);
    expect(daysBetween('2026-08-26', '2026-08-26')).toBe(0);
  });

  it('spans a leap day', () => {
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
  });
});

describe('monthsBetween', () => {
  it('treats end_date as the inclusive last day, one short of the anniversary', () => {
    expect(monthsBetween('2025-01-01', '2027-12-31')).toBe(36);
    expect(monthsBetween('2026-01-01', '2026-12-31')).toBe(12);
  });

  it('handles a mid-month lease', () => {
    expect(monthsBetween('2026-03-15', '2026-09-14')).toBe(6);
  });
});

describe('contract date validation', () => {
  it('requires the end date to follow the start date', () => {
    expect(daysBetween('2026-01-01', '2026-12-31')).toBeGreaterThan(0);
    expect(daysBetween('2026-12-31', '2026-01-01')).toBeLessThan(0);
  });
});

describe('month picker labels', () => {
  it('names months in each locale and shows Thai years in the Buddhist era', () => {
    expect(formatMonthName(1, 'en')).toBe('January');
    expect(formatMonthName(11, 'th')).toBe('พฤศจิกายน');
    expect(formatYear(2026, 'th')).toBe('2569');
    expect(formatYear(2026, 'en')).toBe('2026');
  });
});

describe('invoiceDueDate', () => {
  it('keeps the usual due day for a bill issued on time', () => {
    expect(invoiceDueDate('2026-11-01', 5, '2026-11-01')).toBe('2026-11-05');
    expect(invoiceDueDate('2026-11-01', 5, '2026-11-05')).toBe('2026-11-05');
  });

  it('gives a late bill five days instead of making it overdue at birth', () => {
    // Issued 20 Nov for November, due day 5: the 5th has passed.
    expect(invoiceDueDate('2026-11-01', 5, '2026-11-20')).toBe('2026-11-25');
    expect(invoiceDueDate('2026-11-01', 5, '2026-11-29')).toBe('2026-12-04');
  });
});

describe('formatDateTime', () => {
  it('shows a late-evening UTC timestamp on the next Bangkok day', () => {
    // 16:05 UTC on 25 Dec is 23:05 in Bangkok; 17:30 UTC is 00:30 on the 26th.
    expect(formatDateTime('2026-12-25T16:05:00Z', 'en')).toBe('25 Dec 2026, 23:05');
    expect(formatDateTime('2026-12-25T17:30:00Z', 'en')).toBe('26 Dec 2026, 00:30');
  });

  it('uses the Buddhist year for Thai', () => {
    expect(formatDateTime('2026-12-25T16:05:00Z', 'th')).toContain('2569');
  });

  it('shows a dash for a missing timestamp', () => {
    expect(formatDateTime(null, 'th')).toBe('-');
  });
});
