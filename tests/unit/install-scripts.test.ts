import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// npm ci warns, and npm 12 will skip the script, for every installed package with an install script
// that package.json's allowScripts neither allows nor denies (mw-06ggew.38).
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { allowScripts: Record<string, boolean> };
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as {
  packages: Record<string, { version: string; hasInstallScript?: boolean; os?: string[] }>;
};

// A package for another OS only (fsevents, darwin) is never installed on the hosts that build Legend.
const scripted = Object.entries(lock.packages)
  .filter(([, entry]) => entry.hasInstallScript && (entry.os?.includes('linux') ?? true))
  .map(([path, entry]) => ({ name: path.split('node_modules/').pop() as string, version: entry.version }));

describe('install scripts', () => {
  it('finds the lock file packages that have one', () => {
    expect(scripted.map(({ name }) => name)).toContain('esbuild');
  });

  it.each(scripted)('$name@$version is allowed or denied in allowScripts', ({ name, version }) => {
    expect(pkg.allowScripts[`${name}@${version}`] ?? pkg.allowScripts[name]).toBeTypeOf('boolean');
  });
});
