import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/line/client', () => ({ replyLineMessage: vi.fn() }));

import { replyLineMessage } from '@/lib/line/client';

import { handleLineEvent, lineMessageKind, type LineWebhookEvent } from './webhook';

type Admin = Parameters<typeof handleLineEvent>[0];

/**
 * A stand-in for the admin client: `linkedUserIds` are LINE users already
 * linked to a tenant, `codes` maps unredeemed link codes to tenants.
 */
function fakeAdmin(linkedUserIds: string[], codes: Record<string, string> = {}) {
  const update = vi.fn(() => ({ eq: vi.fn() }));
  const insert = vi.fn(async () => ({ error: null }));
  const admin = {
    from: () => {
      const filters: Record<string, unknown> = {};
      const query = {
        select: () => query,
        is: () => query,
        eq: (column: string, value: unknown) => {
          filters[column] = value;
          return query;
        },
        maybeSingle: async () => {
          if ('line_user_id' in filters) {
            const linked = linkedUserIds.includes(String(filters.line_user_id));
            return { data: linked ? { id: 'tenant-linked' } : null };
          }
          const name = codes[String(filters.line_link_code)];
          return { data: name ? { id: 'tenant-new', full_name: name } : null };
        },
        update,
        insert,
      };
      return query;
    },
  };
  return { admin: admin as unknown as Admin, update, insert };
}

function textFrom(userId: string, text: string): LineWebhookEvent {
  return {
    type: 'message',
    replyToken: 'reply-token',
    source: { type: 'user', userId },
    message: { type: 'text', text },
  };
}

describe('handleLineEvent', () => {
  beforeEach(() => vi.mocked(replyLineMessage).mockClear());

  it("saves a linked tenant's message to the inbox without answering", async () => {
    const { admin, update, insert } = fakeAdmin(['U-linked']);

    await handleLineEvent(admin, textFrom('U-linked', 'สวัสดีครับ'));

    expect(insert).toHaveBeenCalledWith({
      tenant_id: 'tenant-linked',
      direction: 'in',
      kind: 'text',
      text: 'สวัสดีครับ',
    });
    expect(replyLineMessage).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("saves a linked tenant's sticker as its kind, with no text", async () => {
    const { admin, insert } = fakeAdmin(['U-linked']);

    await handleLineEvent(admin, {
      type: 'message',
      replyToken: 'reply-token',
      source: { type: 'user', userId: 'U-linked' },
      message: { type: 'sticker' },
    });

    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ direction: 'in', kind: 'sticker', text: null }),
    );
    expect(replyLineMessage).not.toHaveBeenCalled();
  });

  it('ignores a sticker from someone not linked', async () => {
    const { admin, insert } = fakeAdmin([]);

    await handleLineEvent(admin, {
      type: 'message',
      replyToken: 'reply-token',
      source: { type: 'user', userId: 'U-stranger' },
      message: { type: 'sticker' },
    });

    expect(insert).not.toHaveBeenCalled();
    expect(replyLineMessage).not.toHaveBeenCalled();
  });

  it('links an unlinked user who sends a valid code', async () => {
    const { admin, update } = fakeAdmin([], { XTJXCC: 'ทดสอบ' });

    await handleLineEvent(admin, textFrom('U-new', 'xtjxcc'));

    expect(update).toHaveBeenCalledWith({ line_user_id: 'U-new', line_link_code: null });
    expect(replyLineMessage).toHaveBeenCalledWith('reply-token', expect.stringContaining('ทดสอบ'));
  });

  it('tells an unlinked user when the code is not found', async () => {
    const { admin, update } = fakeAdmin([]);

    await handleLineEvent(admin, textFrom('U-new', 'WRONG1'));

    expect(update).not.toHaveBeenCalled();
    expect(replyLineMessage).toHaveBeenCalledWith(
      'reply-token',
      expect.stringContaining('ไม่พบรหัสนี้'),
    );
  });
});

describe('lineMessageKind', () => {
  it('keeps the kinds the inbox knows and files anything else as other', () => {
    expect(lineMessageKind('image')).toBe('image');
    expect(lineMessageKind('text')).toBe('text');
    expect(lineMessageKind('imagemap')).toBe('other');
  });
});
