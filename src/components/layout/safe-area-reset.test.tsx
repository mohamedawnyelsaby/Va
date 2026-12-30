// @vitest-environment jsdom
//
// FE-32: ?safeb=<px> was remembered on the device with no visible way back.
// ?safeb=reset clears it, and says so once in the console.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount } from '../../../tests/render';
import SafeAreaFix from './SafeAreaFix';

let mounted: { unmount: () => void } | null = null;

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, '', '/en');
});

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('the safe-area tuning switch', () => {
  it('safeb=reset clears the stored value', async () => {
    window.localStorage.setItem('va_safe_b', '64');
    window.history.replaceState(null, '', '/en? safeb=reset'.replace(' ', ''));
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);

    mounted = await mount(<SafeAreaFix />);

    expect(window.localStorage.getItem('va_safe_b')).toBeNull();
    expect(info.mock.calls.map((c) => String(c[0])).join('\n')).toMatch(/cleared va_safe_b \(was 64px\)/);
  });

  it('a plain value still persists', async () => {
    window.history.replaceState(null, '', '/en?safeb=72');
    mounted = await mount(<SafeAreaFix />);
    expect(window.localStorage.getItem('va_safe_b')).toBe('72');
  });
});
