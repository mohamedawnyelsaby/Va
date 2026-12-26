// src/app/api/search/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkRateLimit } from '@/lib/rate-limit';
import { clampInt } from '@/lib/api-utils';
import { REAL_LISTING_WHERE } from '@/lib/catalog';
import { logger } from '@/lib/logger';
import { safeError } from '@/lib/log-redact';

// Mark as dynamic to prevent static generation
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  // FIX: this endpoint had no rate limiting at all, and `limit` was an
  // unbounded parseInt (?limit=999999999 would ask Prisma for that many
  // rows across 4 tables). Both fixed to match every other search/list
  // endpoint in the app.
  const limited = await checkRateLimit(request, 'search');
  if (limited) {return limited;}

  try {
    const searchParams = request.nextUrl.searchParams;
    // FIX: `q` had no upper bound and was echoed back in the response, so a
    // 20,000 character query produced a 20,000 character response and a LIKE
    // pattern of that length against four tables. Clamped the same way
    // /api/cities clamps its search term.
    const query = (searchParams.get('q') || '').slice(0, 100);
    const type = searchParams.get('type');
    const limit = clampInt(searchParams.get('limit'), 10, 1, 50);

    if (!query || query.length < 2) {
      return NextResponse.json(
        { error: 'Search query must be at least 2 characters' },
        { status: 400 }
      );
    }

    const searchQuery = {
      contains: query,
      mode: 'insensitive' as const,
    };

    interface SearchResults {
      query: string;
      hotels: unknown[];
      cities: unknown[];
      attractions: unknown[];
      restaurants: unknown[];
    }

    const results: SearchResults = {
      query,
      hotels: [],
      cities: [],
      attractions: [],
      restaurants: [],
    };

    // The catalogue is closed (see middleware.ts): nothing in it is a real
    // listing, so search must not surface it either. This route was the way
    // around that gate — it queried the demo hotels directly and returned their
    // invented prices and ratings. Same env flag, same rule.
    const catalogueOpen = process.env.CATALOG_OPEN === 'true';

    // Search Hotels. The flag only says the catalogue may be shown at all;
    // provenance says whether a row is a listing. Both, or the demo rows come
    // back the moment someone opens the flag (H3).
    if (catalogueOpen && (!type || type === 'hotels' || type === 'all')) {
      results.hotels = await prisma.hotel.findMany({
        where: {
          ...REAL_LISTING_WHERE,
          OR: [
            { name: searchQuery },
            { description: searchQuery },
            { city: searchQuery },
          ],
        },
        take: limit,
        select: {
          id: true,
          name: true,
          description: true,
          shortDescription: true,
          city: true,
          country: true,
          pricePerNight: true,
          currency: true,
          starRating: true,
          rating: true,
          thumbnail: true,
          isFeatured: true,
        },
      });
    }

    // Search Cities
    if (!type || type === 'cities' || type === 'all') {
      results.cities = await prisma.city.findMany({
        where: {
          // FIX: a city is a destination only when it has at least one real,
          // bookable hotel (the rule /api/cities applies), so search cannot
          // offer a city the cities list leaves out.
          hotels: { some: { ...REAL_LISTING_WHERE } },
          OR: [
            { name: searchQuery },
            { country: searchQuery },
            { description: searchQuery },
          ],
        },
        take: limit,
        select: {
          id: true,
          name: true,
          slug: true,
          country: true,
          countryCode: true,
          description: true,
          thumbnail: true,
          isPopular: true,
        },
      });
    }

    // Search Attractions (catalogue: closed, like hotels, and the same
    // provenance filter: Attraction has supplier/externalRef at
    // schema.prisma:162-163).
    if (catalogueOpen && (!type || type === 'attractions' || type === 'all')) {
      results.attractions = await prisma.attraction.findMany({
        where: {
          ...REAL_LISTING_WHERE,
          OR: [
            { name: searchQuery },
            { description: searchQuery },
            { city: searchQuery },
            { category: searchQuery },
          ],
        },
        take: limit,
        select: {
          id: true,
          name: true,
          description: true,
          shortDescription: true,
          category: true,
          city: true,
          country: true,
          ticketPrice: true,
          currency: true,
          rating: true,
          thumbnail: true,
          isPopular: true,
        },
      });
    }

    // Restaurants are not searched at all. The vertical is hidden, and
    // Restaurant has no supplier/externalRef to filter on (H3 forbids adding
    // them), so every row in it is demo data with an invented price range and
    // rating. The key stays in the response so clients do not have to change,
    // and it is always empty.
    results.restaurants = [];

    const totalResults = 
      results.hotels.length + 
      results.cities.length + 
      results.attractions.length + 
      results.restaurants.length;

    return NextResponse.json({
      ...results,
      totalResults,
      catalogueOpen,
    });
  } catch (error) {
    logger.error('Search API error:', safeError(error));
    return NextResponse.json(
      { error: 'Search failed' },
      { status: 500 }
    );
  }
}
