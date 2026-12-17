// @vitest-environment node
// The AI route used to call Booking.com through RapidAPI. We have no contract
// with them, so it must not reach for hotels at all — even if a key is set.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const source = fs.readFileSync(
  path.join(process.cwd(), 'src/app/api/ai/travel/route.ts'),
  'utf8'
);

describe('AI travel route', () => {
  it('has no RapidAPI or Booking.com call left in the code', () => {
    // The words may appear in the comment that explains why it went; what must
    // not appear is a key, a host, a header or a function that would call it.
    expect(source).not.toMatch(/RAPIDAPI_KEY/);
    expect(source).not.toMatch(/x-rapidapi-key/i);
    expect(source).not.toMatch(/booking-com15/);
    expect(source).not.toMatch(/searchRealHotels/);
    expect(source).not.toMatch(/source: 'booking\.com'/);
    expect(source).not.toMatch(/RapidApiHotel/);
  });

  it('does not call any hotel search when the model asks for one', () => {
    // The action stays in the response shape, but nothing fetches hotels.
    expect(source).toMatch(/const hotels: unknown\[\] = \[\];/);
    expect(source).not.toMatch(/await searchRealHotels/);
  });
});
