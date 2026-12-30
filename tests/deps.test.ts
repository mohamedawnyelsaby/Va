// @vitest-environment node
//
// A devtool in `dependencies` is installed on every production deploy (SEC-L2).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')) as {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};

describe('the dependency lists', () => {
  it('keeps the react-query devtools out of production dependencies', () => {
    expect(pkg.dependencies).not.toHaveProperty('@tanstack/react-query-devtools');
    expect(pkg.devDependencies).toHaveProperty('@tanstack/react-query-devtools');
  });
});
