'use client';
// PATH: src/components/layout/SafeAreaFix.tsx
// Pi Browser is an Android WebView that draws the page UNDER the system back/home
// buttons but reports a 0 safe-area inset, so the bottom navigation ended up hidden
// behind them. When that is the situation, reserve room for the buttons ourselves by
// setting --safe-b-fallback (read by src/app/responsive.css).
//
// Tuning without a redeploy: open any page once with ?safeb=<px> (e.g. ?safeb=64).
// The value is remembered on that device. ?safeb=0 switches the fallback off.
// ?safeb=reset forgets the stored value entirely (FE-32): before it, a device
// that had once been tuned kept that value for good with no visible way back.
import { useEffect } from 'react';

const DEFAULT_PX = 48; // height of the standard 3-button Android navigation bar

export default function SafeAreaFix() {
  useEffect(() => {
    // A <style> in <head>, not an inline style on <html>: React can re-render
    // <html> and drop what was written on it, which hid the bottom bar again.
    const apply = (px: number) => {
      let tag = document.getElementById('va-safe-b');
      if (!tag) {
        tag = document.createElement('style');
        tag.id = 'va-safe-b';
        document.head.appendChild(tag);
      }
      // html:root outranks the plain :root default in responsive.css.
      tag.textContent = `html:root{--safe-b-fallback:${px}px}`;
    };
    const valid = (v: string | null): v is string => v !== null && /^\d{1,3}$/.test(v);

    try {
      const q = new URLSearchParams(window.location.search).get('safeb');
      if (q === 'reset') {
        // One console line, so whoever asked for the reset can see it happened.
        const previous = localStorage.getItem('va_safe_b');
        localStorage.removeItem('va_safe_b');
        console.info(
          previous === null
            ? '[safe-area] reset: nothing was stored'
            : `[safe-area] reset: cleared va_safe_b (was ${previous}px)`
        );
      } else if (valid(q)) {
        localStorage.setItem('va_safe_b', String(Math.min(120, Number(q))));
      }
      const saved = localStorage.getItem('va_safe_b');
      if (valid(saved)) { apply(Math.min(120, Number(saved))); return; }
    } catch { /* storage blocked: fall through to auto-detect */ }

    const ua = navigator.userAgent;
    const inAppWebView = /Android/i.test(ua) && (/PiBrowser/i.test(ua) || /; wv\)/.test(ua));
    if (!inAppWebView) { return; }

    // Does the browser report a real bottom inset? If so, trust it.
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom,0px)';
    document.body.appendChild(probe);
    const inset = parseFloat(getComputedStyle(probe).paddingBottom) || 0;
    probe.remove();
    if (inset < 1) { apply(DEFAULT_PX); }
  }, []);

  return null;
}
