// @vitest-environment jsdom
//
// FE-32: the lightbox controls were pinned to physical sides (`left`, `right`),
// so in an RTL page the previous button sat on the wrong edge and the close
// button stayed where LTR puts it.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount, type Mounted } from '../../../tests/render';

vi.mock('next/image', () => ({
  default: (props: Record<string, unknown>) => <img alt={String(props.alt ?? '')} />,
}));

import { ImageLightbox } from './ImageLightbox';

let mounted: Mounted | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

describe('the lightbox in RTL', () => {
  it('the controls mirror', async () => {
    mounted = await mount(
      <div dir="rtl">
        <ImageLightbox images={['/a.jpg', '/b.jpg']} initialIndex={0} alt="A hotel" onClose={() => undefined} />
      </div>
    );

    const buttons = Array.from(mounted.container.querySelectorAll('button'));
    expect(buttons.length).toBeGreaterThanOrEqual(3);

    const styles = buttons.map((b) => b.getAttribute('style') ?? '').join(' ');
    expect(styles).toContain('inset-inline-start');
    expect(styles).toContain('inset-inline-end');
    // No physical side survives on the three controls.
    expect(styles).not.toMatch(/(^|;)\s*(left|right):/);
  });
});
