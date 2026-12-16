// src/lib/catalog.ts
// What counts as a real listing.
//
// Nothing in this repo was ever a real property: prisma/seed.ts and
// /api/seed generate "Grand <city> Hotel" from a template. A listing is real
// only when it names the supplier that provides it and that supplier's own
// reference for it. Everything else is demo data: it is hidden from the
// catalogue and cannot be booked.

export interface ListingProvenance {
  supplier?: string | null;
  externalRef?: string | null;
}

export function isRealListing(listing: ListingProvenance | null | undefined): boolean {
  if (!listing) {return false;}
  return Boolean(listing.supplier && listing.externalRef);
}

/** Prisma filter matching only real listings. Spread into a where clause. */
export const REAL_LISTING_WHERE = {
  supplier: { not: null },
  externalRef: { not: null },
} as const;
