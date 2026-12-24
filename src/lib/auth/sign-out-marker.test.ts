// @vitest-environment jsdom
//
// The per-device marker behind "sign out everywhere". It is not a credential:
// it only tells the sign-in page not to resume silently for the rest of the
// visit, so the device that pressed the button stays signed out until the
// visitor taps Sign in. It has to survive a reload in the same tab, and it
// must never break anything when storage throws.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  clearSignedOutEverywhere,
  isSignedOutEverywhere,
  markSignedOutEverywhere,
} from '@/lib/auth/sign-out-marker';

beforeEach(() => {
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe('the signed-out-everywhere marker', () => {
  it('is absent until the button is pressed', () => {
    expect(isSignedOutEverywhere()).toBe(false);
  });

  it('survives a reload in the same tab (sessionStorage, not memory)', () => {
    markSignedOutEverywhere();
    expect(isSignedOutEverywhere()).toBe(true);
    // Same tab after a reload: the store still holds it.
    expect(window.sessionStorage.getItem('va.signed-out-everywhere')).toBe('1');
  });

  it('is cleared by an explicit sign-in', () => {
    markSignedOutEverywhere();
    clearSignedOutEverywhere();
    expect(isSignedOutEverywhere()).toBe(false);
  });

  it('reports "no marker" instead of throwing when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage disabled');
    });
    expect(isSignedOutEverywhere()).toBe(false);
  });

  it('does not throw when writing is refused', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => markSignedOutEverywhere()).not.toThrow();
  });
});
