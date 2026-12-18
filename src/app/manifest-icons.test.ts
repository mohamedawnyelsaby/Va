// @vitest-environment node
//
// The manifest used to list eight icon files that did not exist, so the app
// installed with no icon at all. Whatever it lists must be on disk, at the size
// it claims.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const manifest = JSON.parse(readFileSync(path.join(root, 'public/manifest.json'), 'utf8')) as {
  icons?: Array<{ src: string; sizes: string; type: string }>;
};

describe('public/manifest.json icons', () => {
  it('lists the two sizes a PWA install needs', () => {
    const sizes = (manifest.icons ?? []).map((icon) => icon.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
  });

  it('points only at files that exist, as PNGs of the size it claims', () => {
    expect((manifest.icons ?? []).length).toBeGreaterThan(0);
    for (const icon of manifest.icons ?? []) {
      const file = path.join(root, 'public', icon.src.replace(/^\//, ''));
      expect(existsSync(file), `${icon.src} is missing`).toBe(true);
      expect(icon.type).toBe('image/png');

      const bytes = readFileSync(file);
      // PNG signature, then the IHDR width/height.
      expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      const width = bytes.readUInt32BE(16);
      const height = bytes.readUInt32BE(20);
      expect(`${width}x${height}`).toBe(icon.sizes);
    }
  });
});
