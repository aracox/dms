import 'server-only';

import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Resvg } from '@resvg/resvg-js';

import { formatTHB } from '@/lib/billing/money';
import { SARABUN_BOLD_BASE64, SARABUN_REGULAR_BASE64 } from '@/lib/pdf/fonts/sarabun';
import { truncateVisible } from '@/lib/utils/truncate';
import { formatBillingMonth, formatDate } from '@/lib/utils/date';

import type { LineBill } from './bill';

/**
 * A bill drawn as a PNG for a LINE image message.
 *
 * SVG text rendered by resvg, because it shapes Thai properly; next/og
 * (Satori) drops stacked tone marks (หนี้ -> หนี). Two quirks handled here:
 * - Sarabun, the PDFs' font, not Prompt: resvg sets ฿ over the next digit
 *   in Prompt.
 * - resvg loses the advance of ำ (U+0E33), so it is written as its
 *   decomposition ํ + า, which renders identically.
 *
 * An image cannot read CSS variables, so the palette is repeated from
 * src/app/globals.css (Joe UI light: brand-blue, surface, ink, ...). Keep them
 * in step.
 */

const COLOR = {
  brand: '#0d1b32',
  brandSoft: '#c2d1e2',
  surface: '#ffffff',
  sunken: '#eef2f6',
  ink: '#0d1b32',
  inkMuted: '#495b70',
  border: '#dadfe5',
  redDeep: '#91273c',
} as const;

const WIDTH = 1040;
const PAD = 56;
const ROW = 60;
/** Longest item label, in visible characters, before it is cut with an ellipsis. */
const LABEL_MAX = 38;

/** The font files resvg loads by path; written once per server instance. */
let fontFiles: string[] | null = null;
function sarabunFiles(): string[] {
  if (fontFiles) return fontFiles;
  const dir = join(tmpdir(), 'dms-fonts');
  mkdirSync(dir, { recursive: true });
  const regular = join(dir, 'sarabun-regular.ttf');
  const bold = join(dir, 'sarabun-bold.ttf');
  writeFileSync(regular, Buffer.from(SARABUN_REGULAR_BASE64, 'base64'));
  writeFileSync(bold, Buffer.from(SARABUN_BOLD_BASE64, 'base64'));
  fontFiles = [regular, bold];
  return fontFiles;
}

/** Text made safe for SVG markup, with ำ decomposed for resvg (see above). */
export function svgText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/ำ/g, 'ํา');
}

type Translate = (key: string, values?: Record<string, string>) => string;

interface TextOptions {
  size?: number;
  bold?: boolean;
  color?: string;
  anchor?: 'start' | 'end';
}

function text(x: number, y: number, value: string, options: TextOptions = {}): string {
  const { size = 30, bold = false, color = COLOR.ink, anchor = 'start' } = options;
  return `<text x="${x}" y="${y}" font-family="Sarabun" font-size="${size}" font-weight="${bold ? 700 : 400}" fill="${color}" text-anchor="${anchor}">${svgText(value)}</text>`;
}

function rule(y: number): string {
  return `<line x1="${PAD}" y1="${y}" x2="${WIDTH - PAD}" y2="${y}" stroke="${COLOR.border}" stroke-width="2"/>`;
}

/** The bill as SVG markup; exported for tests, which check content without rasterising. */
export function billSvg(bill: LineBill, t: Translate): string {
  const right = WIDTH - PAD;
  const thb = (amount: number) => formatTHB(amount, 'th');
  const parts: string[] = [];

  // Header band.
  parts.push(`<rect width="${WIDTH}" height="190" fill="${COLOR.brand}"/>`);
  parts.push(
    text(PAD, 88, bill.propertyName || t('lineBill.title'), {
      size: 42,
      bold: true,
      color: COLOR.surface,
    }),
  );
  parts.push(text(PAD, 145, t('lineBill.title'), { size: 30, color: COLOR.brandSoft }));
  parts.push(
    text(right, 88, bill.invoiceNumber, { size: 28, color: COLOR.brandSoft, anchor: 'end' }),
  );
  parts.push(
    text(right, 145, t('lineBill.month', { month: formatBillingMonth(bill.billingMonth, 'th') }), {
      size: 30,
      color: COLOR.surface,
      anchor: 'end',
    }),
  );

  // Who it is for.
  let y = 260;
  parts.push(text(PAD, y, t('lineBill.room', { room: bill.roomNumber }), { size: 34, bold: true }));
  if (bill.tenant) {
    parts.push(
      text(right, y, bill.tenant.fullName, { size: 30, color: COLOR.inkMuted, anchor: 'end' }),
    );
  }
  y += 40;
  parts.push(rule(y));

  // Charges.
  y += 20;
  for (const item of bill.items) {
    y += ROW;
    const label = item.description
      ? `${t(`invoiceItemType.${item.type}`)} (${item.description})`
      : t(`invoiceItemType.${item.type}`);
    parts.push(text(PAD, y, truncateVisible(label, LABEL_MAX)));
    parts.push(
      text(right, y, `${item.type === 'discount' ? '-' : ''}${thb(item.amount)}`, {
        anchor: 'end',
      }),
    );
  }
  y += 36;
  parts.push(rule(y));

  // Totals.
  const totalRow = (label: string, amount: string, options: TextOptions = {}) => {
    y += ROW;
    parts.push(text(PAD, y, label, options));
    parts.push(text(right, y, amount, { ...options, anchor: 'end' }));
  };
  totalRow(t('billing.subtotal'), thb(bill.subtotal), { color: COLOR.inkMuted });
  if (bill.discount > 0)
    totalRow(t('billing.discount'), `-${thb(bill.discount)}`, { color: COLOR.inkMuted });
  totalRow(t('billing.total'), thb(bill.total), { size: 38, bold: true });
  if (bill.paid > 0) {
    totalRow(t('billing.paid'), thb(bill.paid), { color: COLOR.inkMuted });
    totalRow(t('billing.outstanding'), thb(bill.outstanding), { size: 38, bold: true });
  }

  // Due date.
  y += ROW + 10;
  parts.push(
    text(PAD, y, t('lineBill.dueDate', { date: formatDate(bill.dueDate, 'th') }), {
      size: 32,
      bold: true,
      color: COLOR.redDeep,
    }),
  );

  // Where to pay, when the segment has an account set.
  const { bank_name, account_number, account_name } = bill.bank;
  if (bank_name || account_number) {
    y += 40;
    const boxTop = y;
    const lines = [
      text(PAD + 28, y + 56, t('lineBill.payTo'), { size: 28, color: COLOR.inkMuted }),
      text(PAD + 28, y + 106, [bank_name, account_number].filter(Boolean).join(' '), {
        size: 34,
        bold: true,
      }),
    ];
    if (account_name) {
      lines.push(
        text(PAD + 28, y + 152, t('lineBill.accountName', { name: account_name }), { size: 28 }),
      );
    }
    const boxHeight = account_name ? 186 : 140;
    parts.push(
      `<rect x="${PAD}" y="${boxTop}" width="${WIDTH - PAD * 2}" height="${boxHeight}" rx="16" fill="${COLOR.sunken}"/>`,
    );
    parts.push(...lines);
    y += boxHeight;
  }

  const height = y + PAD;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}"><rect width="${WIDTH}" height="${height}" fill="${COLOR.surface}"/>${parts.join('')}</svg>`;
}

/** The bill as PNG bytes. */
export function renderBillImage(bill: LineBill, t: Translate): Buffer {
  const resvg = new Resvg(billSvg(bill, t), {
    font: { fontFiles: sarabunFiles(), loadSystemFonts: false, defaultFontFamily: 'Sarabun' },
  });
  return resvg.render().asPng();
}
