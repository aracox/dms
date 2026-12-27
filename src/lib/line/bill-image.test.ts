import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { billSvg, renderBillImage, svgText } from './bill-image';
import type { LineBill } from './bill';

/** Echoes the key and its values, so assertions can see what was asked for. */
const t = (key: string, values?: Record<string, string>) =>
  values ? `${key}(${Object.values(values).join(',')})` : key;

function bill(overrides: Partial<LineBill> = {}): LineBill {
  return {
    invoiceId: 'inv-1',
    invoiceNumber: 'INV-202611-00006',
    billingMonth: '2026-11-01',
    dueDate: '2026-12-05',
    status: 'issued',
    subtotal: 3880,
    discount: 0,
    total: 3880,
    paid: 0,
    outstanding: 3880,
    items: [
      { type: 'rent', description: '', amount: 3500 },
      { type: 'electricity', description: '40 หน่วย', amount: 320 },
      { type: 'water', description: '', amount: 60 },
    ],
    roomNumber: 'H101',
    propertyName: 'สบายฮับ',
    bank: { bank_name: 'กสิกรไทย', account_number: '123-4-56789-0', account_name: 'สบายฮับ' },
    tenant: { id: 'tenant-1', fullName: 'ทดสอบ บ้านหนึ่ง', lineUserId: 'U1' },
    ...overrides,
  };
}

describe('svgText', () => {
  it('escapes markup so a tenant name cannot break the image', () => {
    expect(svgText('A & B <c> "d"')).toBe('A &amp; B &lt;c&gt; &quot;d&quot;');
  });

  it('writes ำ as ํ + า, which resvg spaces correctly', () => {
    expect(svgText('ชำระ')).toBe('ชําระ');
  });
});

describe('billSvg', () => {
  it('shows the room, every charge, the total and the due date', () => {
    const svg = billSvg(bill(), t);
    expect(svg).toContain('lineBill.room(H101)');
    expect(svg).toContain('invoiceItemType.rent');
    expect(svg).toContain('invoiceItemType.electricity (40 หน่วย)');
    expect(svg).toContain('billing.total');
    expect(svg).toContain('lineBill.dueDate(');
    expect(svg).not.toContain('billing.discount');
    expect(svg).not.toContain('billing.outstanding');
  });

  it('shows the discount and the balance once something is paid', () => {
    const svg = billSvg(bill({ discount: 100, total: 3780, paid: 1000, outstanding: 2780 }), t);
    expect(svg).toContain('billing.discount');
    expect(svg).toContain('billing.paid');
    expect(svg).toContain('billing.outstanding');
  });

  it('leaves out the bank box when the segment has no account set', () => {
    const svg = billSvg(bill({ bank: { bank_name: '', account_number: '', account_name: '' } }), t);
    expect(svg).not.toContain('lineBill.payTo');
  });

  it('grows taller with more charges', () => {
    const height = (svg: string) => Number(svg.match(/height="(\d+)"/)![1]);
    const short = billSvg(bill(), t);
    const long = billSvg(
      bill({ items: [...bill().items, { type: 'parking', description: '', amount: 300 }] }),
      t,
    );
    expect(height(long)).toBeGreaterThan(height(short));
  });
});

describe('renderBillImage', () => {
  it('produces a PNG small enough for a LINE preview (1 MB)', () => {
    const png = renderBillImage(bill(), t);
    expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(png.length).toBeLessThan(1024 * 1024);
  });
});
