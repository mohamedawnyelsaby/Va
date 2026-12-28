// @vitest-environment jsdom
//
// "Recently viewed" is a list of detail-page links built from localStorage. It
// only renders on a detail page, so it cannot appear while the catalogue is
// closed (the hotel detail page itself answers 404). Once the catalogue is open
// it can still hold an attraction or a restaurant saved before those verticals
// were hidden, and those detail pages answer 404 — so the row must not be a
// link either.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mount, type Mounted } from '../../../tests/render';

import { RecentlyViewed } from './RecentlyViewed';

const ITEMS = [
  { id: 'hotel-1', type: 'hotel', name: 'Nile View Hotel', city: 'Cairo', rating: 4.5 },
  { id: 'attr-1', type: 'attraction', name: 'Old Cairo Walk', city: 'Cairo', rating: 4 },
];

let page: Mounted | null = null;

beforeEach(() => {
  window.localStorage.setItem('va-recently-viewed', JSON.stringify(ITEMS));
});

afterEach(() => {
  page?.unmount();
  page = null;
  window.localStorage.clear();
});

describe('recently viewed rows', () => {
  it('links a hotel and does not link a hidden vertical', async () => {
    page = await mount(<RecentlyViewed locale="en" />, () => document.body.textContent!.includes('Old Cairo Walk'));

    expect(page.container.querySelector('a[href="/en/hotels/hotel-1"]')).not.toBeNull();
    expect(page.container.querySelector('a[href="/en/attractions/attr-1"]')).toBeNull();
    expect(page.text()).toContain('Old Cairo Walk');
    expect(page.text()).toContain('Not available right now');
  });

  it('says it in Arabic on an Arabic page', async () => {
    page = await mount(<RecentlyViewed locale="ar" />, () => document.body.textContent!.includes('Old Cairo Walk'));

    expect(page.container.querySelector('a[href="/ar/attractions/attr-1"]')).toBeNull();
    expect(page.text()).toContain('غير متاح حالياً');
  });
});
