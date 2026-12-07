// Guards the layer boundaries described in docs/architecture.md. Type-only imports are allowed
// everywhere (they vanish at build time); these checks are about runtime code.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..", "src");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

const files = walk(SRC).map((abs) => ({
  path: relative(SRC, abs).split(sep).join("/"),
  text: readFileSync(abs, "utf8"),
}));

/** Value imports (not `import type`) of the given "@/…" prefixes. */
function valueImports(text: string, prefixes: string[]): string[] {
  const found: string[] = [];
  const re = /^\s*(import|export)\s+(?!type\s)[^;]*?from\s+["'](@\/[^"']+)["']/gm;
  for (const m of text.matchAll(re)) if (prefixes.some((p) => m[2].startsWith(p))) found.push(m[2]);
  return found;
}

const isClient = (text: string) => /^\s*(\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*["']use client["']/.test(text);

describe("architecture boundaries", () => {
  it("client components never import server-only modules", () => {
    const bad = files.filter((f) => isClient(f.text)).flatMap((f) => valueImports(f.text, ["@/server/"]).map((i) => `${f.path} -> ${i}`));
    expect(bad).toEqual([]);
  });

  it("lib, config and content stay isomorphic (no server, feature, component or route imports)", () => {
    const bad = files
      .filter((f) => /^(lib|config|content)\//.test(f.path))
      .flatMap((f) => valueImports(f.text, ["@/server/", "@/features/", "@/app/", "@/components/"]).map((i) => `${f.path} -> ${i}`));
    expect(bad).toEqual([]);
  });

  it("config is a leaf", () => {
    const bad = files
      .filter((f) => f.path.startsWith("config/"))
      .flatMap((f) => valueImports(f.text, ["@/"]).map((i) => `${f.path} -> ${i}`));
    expect(bad).toEqual([]);
  });

  it("shared components never depend on features", () => {
    const bad = files
      .filter((f) => f.path.startsWith("components/"))
      .flatMap((f) => valueImports(f.text, ["@/features/"]).map((i) => `${f.path} -> ${i}`));
    expect(bad).toEqual([]);
  });

  it("server code never depends on UI", () => {
    const bad = files
      .filter((f) => f.path.startsWith("server/"))
      .flatMap((f) => valueImports(f.text, ["@/features/", "@/app/"]).map((i) => `${f.path} -> ${i}`));
    expect(bad).toEqual([]);
  });
});
