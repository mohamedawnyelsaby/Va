// @vitest-environment node
//
// PI-13: CI verified the code, never the deploy. The smoke script is what checks
// the deployed host, and this test is what checks the script - against a local
// server serving a fixture, so it needs no network and no real deployment.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer, type Server } from 'node:http';
import { spawn } from 'node:child_process';
import { join } from 'node:path';

const ROOT = process.cwd();
const DEFAULT_TITLE = 'Va Travel — Beyond Every Horizon';

let server: Server;
let base = '';
let mode: 'good' | 'stale' | 'dead-sitemap' | 'sitemap-500' = 'good';
/** What the script actually asked for. A run that exits 0 without fetching the
 * sitemap and its URLs has checked nothing, so the "passes" case asserts this. */
const asked = new Map<string, number>();
const askedFor = (path: string) => asked.get(path) ?? 0;

function start(): Promise<void> {
  server = createServer((req, res) => {
    const url = req.url ?? '/';
    asked.set(url, (asked.get(url) ?? 0) + 1);
    if (url === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'healthy' }));
      return;
    }
    if (url === '/en/about') {
      const title = mode === 'stale' ? DEFAULT_TITLE : 'About Va Travel';
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`<html><head><title>${title}</title></head><body>about</body></html>`);
      return;
    }
    if (url === '/sitemap.xml') {
      res.writeHead(200, { 'Content-Type': 'application/xml' });
      res.end(`<?xml version="1.0"?><urlset><url><loc>${base}/en/about</loc></url><url><loc>${base}/en/missing</loc></url></urlset>`);
      return;
    }
    if (url === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end(`User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
      return;
    }
    if (url === '/en/missing' && mode === 'dead-sitemap') {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    if (url === '/en/missing' && mode === 'sitemap-500') {
      res.writeHead(500);
      res.end('boom');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><head><title>ok</title></head><body>ok</body></html>');
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      base = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
}

function runSmoke(): Promise<{ code: number | null; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [join(ROOT, 'scripts/smoke.mjs'), '--base', base], {
      env: { ...process.env, SMOKE_RETRY_MS: '10' },
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += String(chunk); });
    child.on('close', (code) => resolve({ code, stderr }));
  });
}

beforeAll(async () => {
  await start();
});

afterAll(() => {
  server?.close();
});

describe('scripts/smoke.mjs', () => {
  it('passes against a deployment that is telling the truth about itself', async () => {
    mode = 'good';
    asked.clear();
    const { code } = await runSmoke();
    expect(code).toBe(0);
    // Exit 0 means nothing on its own: the script also exits 0 when it never
    // gets as far as the sitemap. Assert it fetched the sitemap and both of the
    // URLs in it, which is what "passes" is supposed to mean.
    expect(askedFor('/api/health'), 'the health check never ran').toBeGreaterThan(0);
    expect(askedFor('/sitemap.xml'), 'the sitemap was never fetched').toBeGreaterThan(0);
    expect(askedFor('/en/about'), 'the first sitemap URL was never checked').toBeGreaterThan(0);
    expect(askedFor('/en/missing'), 'the second sitemap URL was never checked').toBeGreaterThan(0);
  }, 30_000);

  it('fails on a stale title', async () => {
    mode = 'stale';
    const { code, stderr } = await runSmoke();
    expect(code).toBe(1);
    expect(stderr).toContain('default title');
  }, 30_000);

  it('fails on a dead sitemap URL', async () => {
    mode = 'dead-sitemap';
    const { code, stderr } = await runSmoke();
    expect(code).toBe(1);
    expect(stderr).toContain('answers 404');
  }, 30_000);

  it('fails when a sitemap URL answers 5xx', async () => {
    // A sitemap pointing at URLs that answer 500 is the host failing, not a page
    // having moved. It used to pass: only 404 and a dead connection were checked.
    mode = 'sitemap-500';
    const { code, stderr } = await runSmoke();
    expect(code).toBe(1);
    expect(stderr).toContain('sitemap URL answers 500');
  }, 30_000);
});
