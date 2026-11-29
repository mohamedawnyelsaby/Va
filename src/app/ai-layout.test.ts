// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

const css = readFileSync(path.join(process.cwd(), 'src/app/[locale]/ai/page.module.css'), 'utf8');
const responsive = readFileSync(path.join(process.cwd(), 'src/app/responsive.css'), 'utf8');
const rule = (sel: string) => css.match(new RegExp(`^\\${sel}\\s*\\{([^}]*)\\}`, 'm'))?.[1] ?? '';

describe('AI chat layout invariants', () => {
  it('the chat shell is pinned between the fixed header and the fixed bottom nav', () => {
    const page = rule('.page');
    expect(page).toMatch(/position:\s*fixed/);
    expect(page).toMatch(/top:\s*var\(--navH\)/);
    // nav height + system-button inset (--bnav-total), falling back to the plain nav height
    expect(page).toMatch(/bottom:\s*var\(--bnav-total,\s*var\(--bnavH/);
    expect(page).toMatch(/flex-direction:\s*column/);
  });

  it('the message list takes the free space, so the input stays at the bottom', () => {
    expect(rule('.scroller')).toMatch(/flex:\s*1/);
    expect(rule('.scroller')).toMatch(/overflow-y:\s*auto/);
    expect(rule('.composerWrap')).toMatch(/flex:\s*0\s+0\s+auto/);
  });

  it('starter suggestions live inside the scrolling area, so they can never squeeze the conversation', () => {
    expect(rule('.suggestions')).toMatch(/display:\s*grid/);
  });

  it('the text field is at least 16px, so phones do not zoom into it', () => {
    expect(rule('.textarea')).toMatch(/font-size:\s*1rem/);
  });

  it('while the keyboard is open the page sits above it and the bottom nav is hidden', () => {
    expect(css).toMatch(/html\[data-kb="open"\]\)\s*\.page\s*\{[^}]*bottom:\s*var\(--kb-h/);
    expect(responsive).toMatch(/html\[data-kb="open"\]\s*\.bnav\s*\{\s*display:\s*none/);
  });
});
