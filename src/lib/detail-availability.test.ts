// @vitest-environment node
//
// One rule decides whether /[locale]/<vertical>/<id> can render at all:
//  - the vertical must be enabled (src/lib/features.ts) — the middleware
//    answers 404 for a hidden slug, so attractions and restaurants have no
//    detail page today;
//  - the catalogue must be open (CATALOG_OPEN, src/middleware.ts) — every
//    hotel detail URL answers 404 while it is closed;
//  - the row must be a real listing (src/lib/catalog.ts) — /api/hotels/[id]
//    answers 404 for demo rows even with the catalogue open.
// A card that links anyway sends the visitor to a dead page.
import { describe, it, expect } from 'vitest';
import { isDetailPageAvailable } from '@/lib/detail-availability';

describe('isDetailPageAvailable', () => {
  it('is false for a hotel while the catalogue is closed', () => {
    expect(isDetailPageAvailable('hotel', { catalogueOpen: false, realListing: true })).toBe(false);
  });

  it('is true for a real hotel once the catalogue is open', () => {
    expect(isDetailPageAvailable('hotel', { catalogueOpen: true, realListing: true })).toBe(true);
  });

  it('is false for a demo hotel even with the catalogue open: /api/hotels/[id] answers 404 for it', () => {
    expect(isDetailPageAvailable('hotel', { catalogueOpen: true, realListing: false })).toBe(false);
  });

  it('is false for attractions and restaurants whatever the catalogue flag says', () => {
    expect(isDetailPageAvailable('attraction', { catalogueOpen: true, realListing: true })).toBe(false);
    expect(isDetailPageAvailable('restaurant', { catalogueOpen: true, realListing: true })).toBe(false);
    expect(isDetailPageAvailable('attraction', { catalogueOpen: false, realListing: true })).toBe(false);
  });

  it('says no to an item type it does not know, rather than guessing', () => {
    expect(isDetailPageAvailable('cruise' as never, { catalogueOpen: true, realListing: true })).toBe(false);
  });
});
