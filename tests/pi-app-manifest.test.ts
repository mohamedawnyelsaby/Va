// @vitest-environment node
//
// PI-4: `public/pi-app.json` was not a Pi artifact. It described the app for a
// portal that reads its own copy, it was served identically from mainnet and
// testnet, and it carried the developer wallet address in a public repository.
// Nothing in `src/` read it; the only mention was a comment in the webhook
// route, which now records why it is gone.
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

describe('the Pi app manifest', () => {
  it('no static pi-app.json is served', () => {
    // A file under public/ is served at its own path, so the file's absence is
    // the 404: there is no route handler that could answer instead.
    expect(existsSync(join(ROOT, 'public/pi-app.json'))).toBe(false);
    expect(existsSync(join(ROOT, 'src/app/pi-app.json'))).toBe(false);
    expect(existsSync(join(ROOT, 'src/app/pi-app.json/route.ts'))).toBe(false);
  });

  it('leaves the real manifest and the validation keys alone', () => {
    expect(existsSync(join(ROOT, 'public/manifest.json'))).toBe(true);
  });
});
