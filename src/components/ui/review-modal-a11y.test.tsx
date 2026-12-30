// @vitest-environment jsdom
//
// FE-11: the review modal was a div painted over the page. A screen reader was
// not told it was a dialog, Escape did nothing, Tab walked out of it into the
// page behind the overlay, and the five stars were five buttons with no group
// around them, so nothing announced the rating they set.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from '../../../tests/render';

const m = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('@/components/ui/use-toast', () => ({ useToast: () => ({ toast: m.toast }) }));

import { ReviewModal } from './ReviewModal';
import { translations } from '@/lib/i18n/translations';

let mounted: Mounted | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

const open = async (locale: string, onClose: () => void = () => undefined) => {
  mounted = await mount(
    <ReviewModal isOpen onClose={onClose} itemId="h1" itemName="A Hotel" itemType="hotel" locale={locale} />
  );
  return mounted;
};

const key = async (target: Element, k: string, shiftKey = false) => {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true }));
  });
};

describe('the review modal as a dialog', () => {
  it('announces itself as a named modal dialog', async () => {
    const view = await open('en');
    const dialog = view.container.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-label')).toBe(translations.en.reviewModal.title);
  });

  it('closes on Escape', async () => {
    const closed = vi.fn();
    const view = await open('en', closed);
    const dialog = view.container.querySelector('[role="dialog"]') as HTMLElement;
    await key(dialog, 'Escape');
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('keeps Tab inside, from the last control back to the first', async () => {
    const view = await open('en');
    const dialog = view.container.querySelector('[role="dialog"]') as HTMLElement;
    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('button, input, textarea'));
    expect(focusable.length).toBeGreaterThan(1);

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    await act(async () => { last.focus(); });
    await key(last, 'Tab');
    expect(document.activeElement).toBe(first);

    // And backwards off the first control lands on the last.
    await act(async () => { first.focus(); });
    await key(first, 'Tab', true);
    expect(document.activeElement).toBe(last);
  });

  it('names each star and groups them as a radio set', async () => {
    const view = await open('en');
    const group = view.container.querySelector('[role="radiogroup"]') as HTMLElement;
    expect(group).not.toBeNull();
    expect(group.getAttribute('aria-label')).toBe(translations.en.reviewModal.rating);

    const stars = Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]'));
    expect(stars).toHaveLength(5);
    expect(stars[2].getAttribute('aria-label')).toBe(
      translations.en.reviewModal.starTemplate.replace('{n}', '3')
    );
    expect(stars.every((s) => s.getAttribute('aria-checked') === 'false')).toBe(true);

    await act(async () => { stars[2].click(); });
    expect(stars[2].getAttribute('aria-checked')).toBe('true');
    expect(stars[0].getAttribute('aria-checked')).toBe('false');
  });

  it('names the stars in Arabic on an Arabic page', async () => {
    const view = await open('ar');
    const stars = Array.from(view.container.querySelectorAll<HTMLElement>('[role="radio"]'));
    expect(stars[4].getAttribute('aria-label')).toBe(
      translations.ar.reviewModal.starTemplate.replace('{n}', '5')
    );
  });
});
