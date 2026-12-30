// @vitest-environment jsdom
//
// FE-11: the lightbox's three controls are icon-only buttons with no name, and
// its thumbnails were divs with onClick - a mouse could change the photo and a
// keyboard could not.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount, type Mounted } from '../../../tests/render';

vi.mock('next/image', () => ({
  __esModule: true,
  // eslint-disable-next-line @next/next/no-img-element -- the stub IS the render: the assertion reads the button's name, not an image
  default: (props: Record<string, unknown>) => <img alt={String(props.alt ?? '')} />,
}));

import { ImageLightbox } from './ImageLightbox';

let mounted: Mounted | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

const open = async (locale: string) => {
  mounted = await mount(
    <ImageLightbox images={['/a.jpg', '/b.jpg', '/c.jpg']} initialIndex={0} alt="A hotel" locale={locale} onClose={() => undefined} />
  );
  return mounted;
};

const named = (view: Mounted, name: string) =>
  view.container.querySelector(`button[aria-label="${name}"]`) as HTMLButtonElement | null;

describe('the lightbox controls', () => {
  it('names close, previous and next', async () => {
    const view = await open('en');
    expect(named(view, 'Close')).not.toBeNull();
    expect(named(view, 'Previous photo')).not.toBeNull();
    expect(named(view, 'Next photo')).not.toBeNull();
  });

  it('turns the thumbnails into named buttons', async () => {
    const view = await open('en');
    const thumbs = Array.from(view.container.querySelectorAll<HTMLElement>('button[aria-label^="Photo "]'));
    expect(thumbs).toHaveLength(3);
    expect(thumbs[1].tagName).toBe('BUTTON');
    expect(thumbs[1].getAttribute('aria-current')).toBeNull();
    expect(thumbs[0].getAttribute('aria-current')).toBe('true');
  });

  it('speaks Arabic on an Arabic page', async () => {
    const view = await open('ar');
    expect(named(view, 'إغلاق')).not.toBeNull();
    expect(named(view, 'الصورة السابقة')).not.toBeNull();
    expect(named(view, 'الصورة التالية')).not.toBeNull();
    expect(named(view, 'الصورة 2')).not.toBeNull();
  });
});
