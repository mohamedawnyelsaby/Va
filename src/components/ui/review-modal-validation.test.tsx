// @vitest-environment jsdom
//
// FE-15: the review form's validation did not match the server.
//
// The comment had no length bound and the title had no minimum, so the client let
// through what the schema refuses; and a refused submit printed the server's own
// message - "Too small: expected string to have >=3 characters" - which names a
// schema path and a bound, not a sentence for a person.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from '../../../tests/render';

const m = vi.hoisted(() => ({ fetch: vi.fn(), toast: vi.fn() }));
vi.mock('@/components/ui/use-toast', () => ({ useToast: () => ({ toast: m.toast }) }));
vi.mock('@/lib/i18n/translations', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/i18n/translations')>();
  return actual;
});

import { ReviewModal } from './ReviewModal';
import { translations } from '@/lib/i18n/translations';

let mounted: Mounted | null = null;

const setValue = (el: HTMLElement, value: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
};

beforeEach(() => {
  m.fetch.mockReset();
  m.toast.mockReset();
  vi.stubGlobal('fetch', m.fetch);
});

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  vi.unstubAllGlobals();
});

const open = async () => {
  mounted = await mount(
    <ReviewModal isOpen onClose={() => undefined} itemId="h1" itemName="A Hotel" itemType="hotel" locale="en" />
  );
  return mounted;
};

describe('the review form', () => {
  it('bounds the comment at the schema length', async () => {
    const view = await open();
    const textarea = view.container.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    expect(textarea.getAttribute('maxlength')).toBe('2000');
  });

  it('marks the title minimum and says what it is', async () => {
    const view = await open();
    const input = view.container.querySelector('input') as HTMLInputElement;
    expect(input.getAttribute('minlength')).toBe('3');
    expect(view.container.textContent).toContain(translations.en.reviewModal.titleHint);
  });

  it('never prints the server message', async () => {
    m.fetch.mockResolvedValue(
      new Response(JSON.stringify({ error: 'Too small: expected string to have >=3 characters' }), { status: 400 })
    );
    const view = await open();

    // Pick a rating and a long enough comment, then submit.
    const stars = Array.from(view.container.querySelectorAll('button[aria-label]'));
    await act(async () => { (stars[4] as HTMLButtonElement).click(); });
    const textarea = view.container.querySelector('textarea') as HTMLTextAreaElement;
    await act(async () => { setValue(textarea, 'A perfectly long enough comment about the stay.'); });
    const submit = Array.from(view.container.querySelectorAll('button'))
      .find((b) => (b.textContent ?? '').trim() === translations.en.reviewModal.submit) as HTMLButtonElement;
    expect(submit).not.toBeUndefined();
    await act(async () => { submit.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });

    // The refusal is announced through the toast, so that is where the words are.
    const titles = m.toast.mock.calls.map((call) => String(call[0]?.title ?? ''));
    expect(titles.join(' | ')).not.toContain('Too small');
    expect(titles).toContain(translations.en.reviewModal.submitFailed);
  });
});
