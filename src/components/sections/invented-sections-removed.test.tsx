// @vitest-environment node
// The home page used to carry numbers nobody measured: destination prices,
// temperatures, safety/food/beach/culture scores out of ten, a price calendar
// that invented a different price for every day, a 30-day price forecast, and
// CO2/tree/offset figures. This holds their removal.
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';

import { AIFeatureCards } from '@/components/sections/ai-feature-cards';

const root = process.cwd();

describe('home page content', () => {
  it('renders the AI tools without a price forecast or a carbon estimate', () => {
    for (const locale of ['en', 'ar']) {
      const html = renderToStaticMarkup(<AIFeatureCards locale={locale} />);
      expect(html, locale).not.toMatch(/\$\s?\d/);
      expect(html, locale).not.toMatch(/forecast/i);
      expect(html, locale).not.toMatch(/predictive/i);
      expect(html, locale).not.toMatch(/carbon/i);
      expect(html, locale).not.toMatch(/CO2/i);
    }
  });

  it('keeps only the tools that transform the visitor\'s own words', () => {
    const html = renderToStaticMarkup(<AIFeatureCards locale="en" />);
    expect(html).toMatch(/Mood|Concierge/i);
    expect(html).toMatch(/Translation/i);
    expect(html).toMatch(/Budget/i);
    // The visa checker answered entry questions from a general model with no
    // source behind it; a wrong answer there costs a trip.
    expect(html).not.toMatch(/Visa/i);
  });

  it('no longer imports or renders the Phase 2 section', () => {
    const page = fs.readFileSync(path.join(root, 'src/app/[locale]/page.tsx'), 'utf8');
    expect(page).not.toMatch(/Phase2Features/);
    expect(page).not.toMatch(/phase2-features/);
    expect(fs.existsSync(path.join(root, 'src/components/sections/phase2-features.tsx'))).toBe(false);
  });

  it('has no invented destination scores left anywhere in the section components', () => {
    const dir = path.join(root, 'src/components/sections');
    for (const file of fs.readdirSync(dir)) {
      if (/\.test\./.test(file)) {continue;} // this file names the patterns it forbids
      const body = fs.readFileSync(path.join(dir, file), 'utf8');
      expect(body, file).not.toMatch(/safety:\s*\d/);
      expect(body, file).not.toMatch(/beaches:\s*\d/);
      expect(body, file).not.toMatch(/genPriceSeries/);
    }
  });
});
