// src/lib/detail-availability.ts
// Can /[locale]/<vertical>/<id> render for this item today?
//
// Three independent switches decide it, and a card that links without asking
// sends the visitor to a page that answers 404:
//
//  - the vertical switch, src/lib/features.ts. A hidden slug is answered 404
//    by the middleware, so attractions and restaurants have no detail page at
//    all right now.
//  - the catalogue gate, src/middleware.ts (CATALOG_OPEN). While it is closed
//    every hotel detail URL answers 404, whatever the id.
//  - provenance, src/lib/catalog.ts. /api/hotels/[id] only returns a row that
//    names a supplier and that supplier's reference, so a demo row answers 404
//    by id even with the catalogue open.
//
// This reads those switches; it does not replace or change any of them. The
// middleware keeps owning the status code, and nothing here can open a page the
// gate closes.

import { isVerticalEnabled } from './features';
import type { ListingProvenance } from './catalog';

export type DetailItemType = 'hotel' | 'attraction' | 'restaurant';

export interface DetailAvailabilityFacts {
  /** process.env.CATALOG_OPEN === 'true', read by the caller that owns it. */
  catalogueOpen: boolean;
  /** isRealListing(row): the row names a supplier and that supplier's reference. */
  realListing: boolean;
}

/**
 * True only when the detail page would render the item rather than answer 404.
 * An item type this does not know is not available: guessing "yes" is what puts
 * a dead link on the screen.
 */
export function isDetailPageAvailable(
  itemType: DetailItemType,
  { catalogueOpen, realListing }: DetailAvailabilityFacts,
): boolean {
  if (!isVerticalEnabled(itemType)) {return false;}
  if (!catalogueOpen) {return false;}
  return realListing;
}

/**
 * The provenance half of the answer for a row loaded with its relation.
 * Restaurant has no supplier/externalRef columns (schema.prisma), so a
 * restaurant can never be a real listing yet.
 */
export function rowIsRealListing(row: ListingProvenance | object): boolean {
  return 'supplier' in row && 'externalRef' in row
    ? Boolean((row as ListingProvenance).supplier && (row as ListingProvenance).externalRef)
    : false;
}
