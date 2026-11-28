/**
 * Vérifie la règle de dépendance : le coeur (domaine + cas d'utilisation)
 * n'importe aucun détail technique ni aucun adaptateur.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..', '..');

function filesIn(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesIn(path) : path.endsWith('.ts') ? [path] : [];
  });
}

function importsOf(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  return [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1] ?? '');
}

const TECHNICAL = /^(express|react|react-dom|zod|pg|better-sqlite3|node:http|node:fs)(\/|$)/;

describe('Règle de dépendance', () => {
  it.each(filesIn(join(root, 'src', 'domain')).map((f) => [relative(root, f), f]))(
    '%s : n’importe ni technique, ni application, ni adaptateur',
    (_name, file) => {
      for (const target of importsOf(file)) {
        expect(target).not.toMatch(TECHNICAL);
        expect(target).not.toMatch(/application|adapters/);
      }
    },
  );

  it.each(filesIn(join(root, 'src', 'application')).map((f) => [relative(root, f), f]))(
    '%s : n’importe ni technique, ni adaptateur',
    (_name, file) => {
      for (const target of importsOf(file)) {
        expect(target).not.toMatch(TECHNICAL);
        expect(target).not.toMatch(/adapters/);
      }
    },
  );
});
