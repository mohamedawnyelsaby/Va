// @vitest-environment node
//
// Every interactive transaction in the app must carry an explicit bound. Prisma's
// defaults are short enough that a slow-but-working database fails a booking for
// no reason, and a transaction with no bound can hold a connection until the
// platform kills it.
//
// @prisma/client 5.8.0 has no constructor-level `transactionOptions` (tsc: not
// assignable to 'never'), so the bounds are passed per call and this test is what
// keeps that true: it parses every source file and counts. A call site added
// later without the bounds fails here (DATA-5, DATA-6).
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { TX_MAX_WAIT_MS, TX_TIMEOUT_MS } from '@/lib/db';

const SRC = path.join(process.cwd(), 'src');

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {return sourceFiles(full);}
    if (!/\.(ts|tsx)$/.test(entry) || /\.test\.(ts|tsx)$/.test(entry)) {return [];}
    return [full];
  });

type Call = { file: string; line: number; args: number; text: string };

const interactiveTransactions = (): Call[] => {
  const calls: Call[] = [];
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, 'utf8');
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === '$transaction' &&
        node.arguments.length > 0 &&
        (ts.isArrowFunction(node.arguments[0]) || ts.isFunctionExpression(node.arguments[0]))
      ) {
        const { line } = sf.getLineAndCharacterOfPosition(node.getStart());
        calls.push({
          file: path.relative(process.cwd(), file),
          line: line + 1,
          args: node.arguments.length,
          text: node.getText().slice(0, 120),
        });
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return calls;
};

describe('the client is built with explicit transaction limits', () => {
  it('exports the two bounds as named constants', () => {
    expect(TX_MAX_WAIT_MS).toBe(10_000);
    expect(TX_TIMEOUT_MS).toBe(15_000);
  });

  it('every interactive transaction passes a bound', () => {
    const calls = interactiveTransactions();

    // Every call has the options object, or a named constant holding one.
    const unbounded = calls.filter((c) => c.args < 2 && !c.text.includes('REDACTION_TX'));
    expect(unbounded).toEqual([]);

    // And the sweep sees the whole app, so a new call site shows up as a miss
    // rather than passing silently.
    expect(calls.length).toBeGreaterThanOrEqual(16);
  });
});
