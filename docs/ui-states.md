# Loading, empty and error states

This change adds shared building blocks for loading, empty, and error states;
moving existing page-specific states onto them is still in progress.

| Piece | File | Purpose and status |
| --- | --- | --- |
| `<LoadingState>` | `src/components/ui/loading-state.tsx` | Shared spinner and skeleton UI. Replacing page-level loading UI is pending (see §1). |
| `<RouteLoading>` | `src/components/ui/route-loading.tsx` | Shared locale-aware fallback used by the new route loading files. |
| `<EmptyState>` | `src/components/ui/empty-state.tsx` | Reusable empty-state UI. Replacing existing page empty screens is pending (see §2). |
| locale error boundary | `src/app/[locale]/error.tsx` | Localized errors under `[locale]`; `src/app/error.tsx` remains the outer safety net (see §3). |

Empty states use the copy supplied by their page. `LoadingState` supplies a
default label, `Loading` or `جاري التحميل...`, based on locale; callers can
override it with `label`.

---

## 1. Loading

### Variants

| `variant` | Shape | Use on |
| --- | --- | --- |
| `spinner` (default) | gold hairline ring + mono label | route fallback, small panels |
| `cards` | card grid, 280px minimum, 1px hairline gaps | hotels, attractions, restaurants, cities, favorites |
| `list` | rows with a square thumb, two lines, a right-hand figure | bookings, wallet, search results |
| `detail` | hero block + title lines + side panel | hotel/attraction/restaurant detail, checkout |
| `stats` | stat tiles, then two rows | dashboard |
| `chat` | alternating bubbles | AI page |

`count` sets how many shapes (defaults: cards 6, list 5, stats 3, chat 3).
`locale="ar"` switches the label to Arabic and the block to RTL. `label`
overrides the text, e.g. `label="Loading hotels..."`.

Every variant renders `role="status" aria-live="polite" aria-busy="true"`, so a
screen reader is told that the page is working. The skeleton label is
visually hidden; the spinner shows it.

### Route files

Each route file is a declaration only:

```tsx
// src/app/[locale]/hotels/loading.tsx
import { RouteLoading } from '@/components/ui/route-loading';

export default function HotelsLoading() {
  return <RouteLoading variant="cards" count={6} />;
}
```

`RouteLoading` reads the locale from the URL, because Next does not pass params
to `loading.tsx`.

| File | Variant |
| --- | --- |
| `src/app/[locale]/loading.tsx` | `spinner` (fallback for every other locale route) |
| `hotels/loading.tsx` | `cards` ×6 |
| `hotels/[id]/loading.tsx` | `detail` |
| `attractions/loading.tsx` | `cards` ×8 |
| `attractions/[id]/loading.tsx` | `detail` |
| `restaurants/loading.tsx` | `cards` ×6 |
| `restaurants/[id]/loading.tsx` | `detail` |
| `cities/loading.tsx` | `cards` ×6 |
| `bookings/loading.tsx` | `list` ×4 |
| `booking/loading.tsx` | `detail` |
| `dashboard/loading.tsx` | `stats` ×3 |
| `favorites/loading.tsx` | `cards` ×4 |
| `wallet/loading.tsx` | `list` ×3 |
| `search/loading.tsx` | `list` ×6 |
| `ai/loading.tsx` | `chat` ×4 |

`src/app/loading.tsx` is untouched. It now only serves paths outside the locale
segment; replace its body with `<LoadingState variant="spinner" />` when that
file is next opened.

### Loading inside a page (after the first paint)

`loading.tsx` covers navigation. The same component covers a page's own fetch,
which is what these hand-written blocks should become:

| Page | Current block | Replace with |
| --- | --- | --- |
| `hotels/page.tsx` | `{loading && …}` "Loading hotels..." (line ~187) | `<LoadingState variant="cards" count={6} locale={locale} />` |
| `attractions/page.tsx` | `SkeletonCard` ×12 (line ~301) | `<LoadingState variant="cards" count={8} locale={locale} />` |
| `restaurants/page.tsx` | `SkeletonCard` ×12 | `<LoadingState variant="cards" count={6} locale={locale} />` |
| `cities/page.tsx` | local `SkeletonCard` | `<LoadingState variant="cards" count={6} locale={locale} />` |
| `bookings/page.tsx` | `SkeletonRow` ×5 (line ~169) | `<LoadingState variant="list" count={4} locale={locale} />` |
| `search/page.tsx` | `SkeletonRow` ×6 (line ~228) | `<LoadingState variant="list" count={6} locale={locale} />` |
| `favorites/page.tsx` | the ⏳ `emptyState` branch (line ~104) | `<LoadingState variant="cards" count={4} locale={locale} />` |
| `search/page.tsx` | Suspense fallback ring (line ~285) | `<LoadingState variant="spinner" locale={locale} />` |

Those local `SkeletonCard` / `SkeletonRow` helpers can be deleted once the
blocks above are swapped; nothing else uses them.

---

## 2. Empty state

```tsx
import { EmptyState } from '@/components/ui/empty-state';

<EmptyState
  locale={locale}
  icon={Hotel}
  overline={ar ? 'لا نتائج' : 'No results'}
  title={ar ? 'لا توجد فنادق مطابقة لبحثك.' : 'No hotels match your search.'}
  description={ar ? 'جرّب مدينة أخرى أو أزل عوامل التصفية.' : 'Try another city, or clear the filters.'}
  actions={[
    { label: ar ? 'مسح البحث' : 'Clear search', onClick: () => { setSearchInput(''); setStarFilter(0); setPage(1); }, kind: 'outline' },
    { label: ar ? 'تصفح الوجهات' : 'Browse destinations', href: `/${locale}/cities` },
  ]}
/>
```

* `size="page"` fills a route on its own (error boundary, an empty list page).
* `size="section"` (default) sits inside a page that has its own frame.
* `size="compact"` goes inside a card or a narrow column.
* `href` renders a link (works before hydration); `onClick` renders a button.
* `kind: 'outline'` for the secondary action; the first action is gold by default.
* `locale="ar"` sets `dir="rtl"` and the Cairo display face.
* `footnote` is for fine print (a support address, a reference code).

### Language on each page

The document locale is the route locale. Loading states and other interface
chrome follow the document language and direction. Empty-state content follows
the language of the page content, not the route alone.

The content on `hotels` and `favorites` includes Arabic today. Content on
`attractions`, `restaurants`, `bookings`, `dashboard`, `search` and `cities` is
English only. So `/ar/attractions` can show Arabic loading chrome over English
content; that is the intended behavior. Keep empty-state wording aligned with
the page content. When a page is translated, its Arabic copy still has to be
written.

### Where each page should use it

**`hotels/page.tsx`, line ~197** (`!loading && !error && hotels.length === 0`)

```tsx
<EmptyState
  locale={locale}
  icon={Hotel}
  title={isAr ? 'لا توجد فنادق مطابقة لبحثك.' : 'No hotels match your search.'}
  description={isAr ? 'جرّب مدينة أخرى أو أزل عوامل التصفية.' : 'Try another city, or clear the filters.'}
  actions={[
    { label: isAr ? 'مسح البحث' : 'Clear search', kind: 'outline', onClick: () => { setSearchInput(''); setStarFilter(0); setPage(1); } },
    { label: isAr ? 'تصفح الوجهات' : 'Browse destinations', href: `/${locale}/cities` },
  ]}
/>
```

`hotels/page.tsx` already computes `isAr`; add `import { Hotel } from 'lucide-react'`
and the `EmptyState` import.

**`attractions/page.tsx`, line ~303** (keeps the existing reset handler)

```tsx
<EmptyState
  locale={locale}
  icon={Ticket}
  title="No Attractions Found"
  description="Try another category, or clear the filters."
  actions={[{
    label: 'Clear Filters',
    kind: 'outline',
    onClick: () => { setFilters({ category: '', minPrice: '', maxPrice: '', sortBy: 'rating', order: 'desc' }); setSearchTerm(''); },
  }]}
/>
```

English only: this page has no Arabic anywhere yet.

**`restaurants/page.tsx`, line ~266**

```tsx
<EmptyState
  locale={locale}
  icon={UtensilsCrossed}
  title="No Restaurants Found"
  description="Try another cuisine, or clear the filters."
  actions={[{
    label: 'Clear Filters',
    kind: 'outline',
    onClick: () => { setFilters({ cuisine: '', priceRange: '', sortBy: 'rating', order: 'desc' }); setSearchTerm(''); },
  }]}
/>
```

English only, for the same reason.

**`bookings/page.tsx`, line ~171**

```tsx
<EmptyState
  locale={locale}
  size="page"
  icon={Calendar}
  title="No Bookings Yet"
  description="Your upcoming trips will appear here. Start exploring destinations and make your first booking."
  actions={[
    { label: 'Explore Hotels', href: `/${locale}/hotels` },
    { label: 'Attractions', href: `/${locale}/attractions`, kind: 'outline' },
  ]}
/>
```

This page already imports `Calendar` from lucide-react. English only: the page
has no Arabic yet.

**`dashboard/page.tsx`, `EmptyBookings`, line ~34** (inside a card, so `compact`)

```tsx
function EmptyBookings({ locale }: { locale: string }) {
  return (
    <EmptyState
      locale={locale}
      size="compact"
      icon={Calendar}
      title="No Bookings Yet"
      description="Start exploring and book your first trip."
      actions={[{ label: 'Explore Hotels', href: `/${locale}/hotels` }]}
    />
  );
}
```

**`favorites/page.tsx`, line ~119** (empty) and **line ~109** (signed out)

```tsx
<EmptyState
  locale={locale}
  size="page"
  icon={Heart}
  title={f.emptyTitle}
  description={f.emptySub}
  actions={[{ label: f.emptyBtn, href: `/${locale}` }]}
/>

<EmptyState
  locale={locale}
  size="page"
  icon={Lock}
  title={ar ? 'سجّل الدخول لرؤية مفضلتك' : 'Sign in to see your favorites'}
  description={ar ? 'المفضلة مرتبطة بحسابك حتى تظهر لك على أي جهاز.' : 'Favorites are tied to your account so they follow you across devices.'}
  actions={[{ label: ar ? 'تسجيل الدخول' : 'Sign In', href: `/${locale}/auth/signin?callbackUrl=${encodeURIComponent(`/${locale}/favorites`)}` }]}
/>
```

The page's `.emptyState` / `.emptyIco` / `.emptyTitle` / `.emptySub` /
`.emptyBtn` rules in `favorites/page.module.css` become unused once this is in.

**`search/page.tsx`, line ~226** (before a search) and **line ~247** (no results)

```tsx
<EmptyState locale={locale} icon={Search} title={sr.startTitle} description={sr.startSub} />

<EmptyState
  locale={locale}
  icon={SearchX}
  title={sr.nothingFoundTitle}
  description={sr.nothingFoundSub}
  actions={[{ label: 'Clear search', kind: 'outline', onClick: () => { /* existing clear handler */ } }]}
/>
```

`sr.*` is the page's own copy object, so its language follows the page.

---

## 3. Error boundary

`src/app/[locale]/error.tsx` sits inside `[locale]/layout.tsx`, so a page that
throws keeps the header, footer and bottom navigation, and the copy follows the
URL: English on `/en/…`, Arabic on `/ar/…`.

It never renders `error.message`. The server `digest`, when present, is shown
as a small `REF` line that the support address can look up.

`src/app/error.tsx` stays as the outer safety net for failures above the locale
segment (it is outside every locale, so it cannot know the language). Replace
its body with `<EmptyState … />` the same way when it is next opened.
