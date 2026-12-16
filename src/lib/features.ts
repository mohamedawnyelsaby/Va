// src/lib/features.ts
// Which verticals can really be booked today.
//
// Attractions and restaurants have no supplier and no checkout: their booking
// buttons had no handler and the checkout only knows how to sell hotels. Until
// that is real they are hidden everywhere - navigation, footer, sitemap and
// direct URLs - so no visitor is offered something that cannot be bought.
// Re-enable one by adding it here; every surface reads this list.

export const ENABLED_VERTICALS: readonly string[] = ['hotel'];

export function isVerticalEnabled(vertical: string): boolean {
  return ENABLED_VERTICALS.includes(vertical);
}

/** Slugs that must disappear from navigation, the footer and the sitemap. */
export const HIDDEN_SLUGS: readonly string[] = ['attractions', 'restaurants'];
