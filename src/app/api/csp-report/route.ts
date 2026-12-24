// src/app/api/csp-report/route.ts
//
// Where the browser posts Content-Security-Policy violations while the policy
// is Report-Only. Public by design: a violation report is sent by the browser
// for a page that may have no session, and it carries no authority.
//
// What is written to the log, and what is not:
//   - written: the violated directive, the blocked origin+path, the document
//     origin+path, and the disposition. One line per report.
//   - never written: query strings and fragments (they can carry a search term,
//     a share token or a callback URL), cookies, headers, or the raw body.
//
// The reports land in the platform's runtime log — see the PR description for
// exactly where to read them.

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { logger } from '@/lib/logger';
import { checkRateLimit } from '@/lib/rate-limit';
import { parseCspReport } from '@/lib/security/csp';

/** A report is a few hundred bytes; anything larger is not a browser report. */
const MAX_BODY_BYTES = 16 * 1024;

const noContent = () => new NextResponse(null, { status: 204 });

export async function POST(request: NextRequest) {
  // Rate limited like every other public route, but a limited caller still gets
  // 204: the browser cannot do anything with an error, and a page that loops on
  // a violation must not be told to try harder.
  const limited = await checkRateLimit(request, 'csp');
  if (limited) {return noContent();}

  const declared = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {return noContent();}

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return noContent();
  }
  if (raw.length > MAX_BODY_BYTES) {return noContent();}

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return noContent();
  }

  const violation = parseCspReport(payload);
  if (violation) {
    // One line, structured, no secrets: see the note at the top of this file.
    logger.warn(
      `[csp] blocked=${violation.blocked || '(inline)'} directive=${violation.directive} ` +
        `document=${violation.document} disposition=${violation.disposition}`
    );
  }

  // Always 204: the browser ignores the response, and a report endpoint that
  // answers with an error only teaches clients to retry.
  return noContent();
}
