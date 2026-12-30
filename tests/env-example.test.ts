// @vitest-environment node
//
// .env.example documented two email providers, SendGrid and Resend, and told
// whoever deployed this that either would do. Only SendGrid is read:
// src/lib/email/notifications.ts imports @sendgrid/mail and reads
// SENDGRID_API_KEY, and nothing under src/ reads RESEND_API_KEY outside the type
// declaration. A person following the file could set a variable that does
// nothing and believe email was configured (DATA-10).
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const example = readFileSync(path.join(ROOT, '.env.example'), 'utf8');
const SRC = path.join(ROOT, 'src');

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {return sourceFiles(full);}
    return /\.(ts|tsx)$/.test(entry) ? [full] : [];
  });

const allSource = sourceFiles(SRC)
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n');

/** Every *_API_KEY the file names, whether it is set or commented out. */
const namedKeys = [...example.matchAll(/^#?\s*([A-Z][A-Z0-9_]*_API_KEY)\b/gm)].map((match) => match[1]);

describe('documents only the email provider the code reads', () => {
  it('documents only the email provider the code reads', () => {
    expect(namedKeys).toContain('SENDGRID_API_KEY');
    expect(example).not.toContain('RESEND_API_KEY');
    // The required-variables list must not offer an alternative that no code reads.
    expect(example).not.toMatch(/SENDGRID_API_KEY\s+or\s+/);

    const unread = [...new Set(namedKeys)].filter((key) => !allSource.includes(key));
    expect(unread).toEqual([]);
  });
});
