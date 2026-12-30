#!/usr/bin/env node
// scripts/smoke.mjs
//
// PI-13: CI verified the code, never the deploy. This checks the four things a
// stale or half-broken deployment gets wrong, against a real base URL:
//
//   1. GET /api/health answers 200 with status "healthy".
//   2. GET /en/about has a <title> that is not the layout default.
//   3. Every <loc> in GET /sitemap.xml answers something other than 404.
//   4. GET /robots.txt names that same sitemap host.
//
// Each check retries twice with a gap before it fails, so a CDN blip does not
// turn into a red deploy gate. The gap is SMOKE_RETRY_MS (default 5000) so the
// fixture test can run in milliseconds.
//
//   node scripts/smoke.mjs --base https://va-mainnet.vercel.app
import { setTimeout as sleep } from 'node:timers/promises';

const DEFAULT_TITLE = 'Va Travel — Beyond Every Horizon';
const RETRY_MS = Number(process.env.SMOKE_RETRY_MS ?? 5000);
const ATTEMPTS = 3;

function arg(name) {
  const i = process.argv.indexOf(name);
  return i !== -1 ? process.argv[i + 1] : undefined;
}

const base = (arg('--base') || '').replace(/\/+$/, '');
if (!base) {
  console.error('smoke: --base <url> is required');
  process.exit(2);
}

async function once() {
  const problems = [];

  // 1. health
  const health = await fetch(`${base}/api/health`).catch((e) => ({ ok: false, status: 0, error: e }));
  if (!health.ok) {
    problems.push(`/api/health answered ${health.status ?? health.error}`);
  } else {
    const body = await health.json().catch(() => null);
    if (!body || body.status !== 'healthy') {
      problems.push(`/api/health is not healthy: ${JSON.stringify(body?.status)}`);
    }
  }

  // 2. a page title that is not the layout default
  const about = await fetch(`${base}/en/about`).catch((e) => ({ ok: false, status: 0, error: e }));
  if (!about.ok) {
    problems.push(`/en/about answered ${about.status ?? about.error}`);
  } else {
    const html = await about.text();
    const title = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() ?? '';
    if (!title) {problems.push('/en/about has no <title>');}
    else if (title === DEFAULT_TITLE) {problems.push(`/en/about still carries the default title "${DEFAULT_TITLE}"`);}
  }

  // 3. every sitemap URL answers
  const sitemap = await fetch(`${base}/sitemap.xml`).catch((e) => ({ ok: false, status: 0, error: e }));
  let sitemapHost = null;
  if (!sitemap.ok) {
    problems.push(`/sitemap.xml answered ${sitemap.status ?? sitemap.error}`);
  } else {
    const xml = await sitemap.text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
    if (locs.length === 0) {problems.push('/sitemap.xml has no <loc> entries');}
    for (const loc of locs) {
      const res = await fetch(loc, { method: 'GET' }).catch((e) => ({ status: 0, error: e }));
      // Any failure status counts, not only 404. A sitemap that advertises URLs
      // answering 500 is as broken as one advertising URLs that are gone, and a
      // 5xx is the more urgent of the two: it is the host failing, not a page
      // having moved.
      if (res.status >= 500) {problems.push(`sitemap URL answers ${res.status}: ${loc}`);}
      else if (res.status === 404) {problems.push(`sitemap URL answers 404: ${loc}`);}
      else if (res.status >= 400) {problems.push(`sitemap URL answers ${res.status}: ${loc}`);}
      else if (res.status === 0) {problems.push(`sitemap URL did not answer: ${loc} (${res.error})`);}
    }
    try { sitemapHost = new URL(locs[0]).host;} catch { /* reported above */ }
  }

  // 4. robots.txt names the same sitemap host
  const robots = await fetch(`${base}/robots.txt`).catch((e) => ({ ok: false, status: 0, error: e }));
  if (!robots.ok) {
    problems.push(`/robots.txt answered ${robots.status ?? robots.error}`);
  } else {
    const text = await robots.text();
    const named = /Sitemap:\s*(\S+)/i.exec(text)?.[1];
    if (!named) {problems.push('/robots.txt names no sitemap');}
    else if (sitemapHost && new URL(named).host !== sitemapHost) {
      problems.push(`/robots.txt names ${new URL(named).host} but the sitemap is on ${sitemapHost}`);
    }
  }

  return problems;
}

let problems = [];
for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
  problems = await once();
  if (problems.length === 0) {
    console.log(`smoke: ok (${base})`);
    process.exit(0);
  }
  if (attempt < ATTEMPTS) {
    console.log(`smoke: attempt ${attempt} failed, retrying in ${RETRY_MS}ms`);
    await sleep(RETRY_MS);
  }
}

console.error(`smoke: FAIL against ${base}`);
for (const problem of problems) {console.error(`  - ${problem}`);}
process.exit(1);
