#!/usr/bin/env node
// One-off codebase restructure (see docs/architecture.md). Moves files with `git mv` according to
// map.mjs and rewrites every import that points at a moved file.
//
//   node scripts/restructure/restructure.mjs --dry-run   # print the plan, change nothing
//   node scripts/restructure/restructure.mjs             # move + rewrite, writes map.json
//
// Import resolution mirrors TypeScript's bundler resolution (a file wins over a folder index, which
// matters for "@/lib/engines" → engines.ts and "@/components/ui" → ui.tsx).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { target } from "./map.mjs";

const ROOT = process.cwd();
const DRY = process.argv.includes("--dry-run");
const posix = (p) => p.split(path.sep).join("/");
const abs = (rel) => path.join(ROOT, rel);
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" });

// ── 1. Expand the move map ────────────────────────────────────────────────────────────────────────
const tracked = git("ls-files", "src").split("\n");
const untracked = git("ls-files", "-o", "--exclude-standard", "src").split("\n");
const allSrc = [...new Set([...tracked, ...untracked])].filter((p) => p && fs.existsSync(abs(p)));

const moves = new Map();
const unmatched = [];
for (const p of allSrc) {
  const t = target(p);
  if (t === null) {
    if (p.startsWith("src/lib/") || p.startsWith("src/components/")) unmatched.push(p);
    continue;
  }
  if (t !== p) moves.set(p, t);
}
if (unmatched.length) {
  console.error("No rule for:\n  " + unmatched.join("\n  "));
  process.exit(1);
}
const dests = new Map();
for (const [from, to] of moves) {
  const key = to.toLowerCase();
  if (dests.has(key)) throw new Error(`Two files move to ${to}: ${dests.get(key)} and ${from}`);
  dests.set(key, from);
  if (fs.existsSync(abs(to)) && !moves.has(to)) throw new Error(`Destination exists: ${to}`);
  if (/\/\([a-z]+\)\//.test(to) && /\/(opengraph-image|twitter-image|icon|apple-icon|sitemap|robots|manifest)\.[a-z]+$/.test(to)) {
    throw new Error(`Metadata route would move into a route group (URL gets a hash suffix): ${to}`);
  }
}

// ── 2. Plan import edits against the OLD layout ──────────────────────────────────────────────────
const EXTS = [".ts", ".tsx", ".mts", ".js", ".mjs", ".jsx", ".css", ".json"];
const exists = (rel) => fs.existsSync(abs(rel)) && fs.statSync(abs(rel)).isFile();
function resolveSpecifier(spec, fromFile) {
  let base;
  if (spec.startsWith("@/")) base = "src/" + spec.slice(2);
  else if (spec.startsWith("./") || spec.startsWith("../")) base = posix(path.normalize(path.join(path.dirname(fromFile), spec)));
  else return null; // package
  if (exists(base) && path.extname(base)) return base;
  for (const e of EXTS) if (exists(base + e)) return base + e;
  for (const e of [".ts", ".tsx", ".js"]) if (exists(`${base}/index${e}`)) return `${base}/index${e}`;
  return undefined; // unresolved
}

function newSpecifier(spec, oldFile, oldTarget) {
  const newFile = moves.get(oldFile) ?? oldFile;
  const newTarget = moves.get(oldTarget) ?? oldTarget;
  if (newFile === oldFile && newTarget === oldTarget) return spec;
  const keepExt = path.extname(spec) !== "" && EXTS.includes(path.extname(spec)) && !/\.(ts|tsx|mts)$/.test(spec);
  const viaIndex = /\/index\.[a-z]+$/.test(oldTarget) && !/\/index(\.[a-z]+)?$/.test(spec);
  let t = newTarget;
  if (viaIndex) t = t.replace(/\/index\.[a-z]+$/, "");
  else if (!keepExt) t = t.replace(/\.(ts|tsx|mts|js|mjs|jsx)$/, "");
  const isRelative = spec.startsWith(".");
  if (isRelative) {
    let rel = posix(path.relative(path.dirname(newFile), t));
    if (!rel.startsWith(".")) rel = "./" + rel;
    // Same relative path as before (moved together) or a sibling: keep it relative.
    if (rel === spec || (rel.startsWith("./") && !rel.slice(2).includes("/"))) return rel;
  }
  if (!t.startsWith("src/")) {
    let rel = posix(path.relative(path.dirname(newFile), t));
    return rel.startsWith(".") ? rel : "./" + rel;
  }
  return "@/" + t.slice(4);
}

const sourceFiles = [
  ...allSrc,
  ...git("ls-files", "tests").split("\n"),
  ...git("ls-files", "-o", "--exclude-standard", "tests").split("\n"),
  "next.config.ts",
  "vitest.config.mts",
].filter((p) => p && /\.(ts|tsx|mts|mjs|js)$/.test(p) && exists(p));

const MOCK_FNS = new Set(["mock", "doMock", "unmock", "importActual", "importMock"]);
const edits = new Map(); // oldFile -> [{start,end,text}]
const unresolved = [];
let editCount = 0;
for (const file of sourceFiles) {
  const text = fs.readFileSync(abs(file), "utf8");
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : file.endsWith(".ts") || file.endsWith(".mts") ? ts.ScriptKind.TS : ts.ScriptKind.JS;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const found = [];
  const visit = (node) => {
    let lit;
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) lit = node.moduleSpecifier;
    else if (ts.isCallExpression(node)) {
      const c = node.expression;
      const isImport = c.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(c) && c.text === "require";
      const isMock = ts.isPropertyAccessExpression(c) && ts.isIdentifier(c.expression) && c.expression.text === "vi" && MOCK_FNS.has(c.name.text);
      if ((isImport || isRequire || isMock) && node.arguments[0]) lit = node.arguments[0];
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) lit = node.argument.literal;
    else if (ts.isExternalModuleReference(node)) lit = node.expression;
    if (lit && ts.isStringLiteralLike(lit)) found.push(lit);
    ts.forEachChild(node, visit);
  };
  visit(sf);
  for (const lit of found) {
    const spec = lit.text;
    const resolved = resolveSpecifier(spec, file);
    if (resolved === null) continue;
    if (resolved === undefined) {
      unresolved.push(`${file}: ${spec}`);
      continue;
    }
    const next = newSpecifier(spec, file, resolved);
    if (next !== spec) {
      if (!edits.has(file)) edits.set(file, []);
      edits.get(file).push({ start: lit.getStart(sf) + 1, end: lit.getEnd() - 1, text: next });
      editCount++;
    }
  }
}

console.log(`moves: ${moves.size}, import edits: ${editCount} in ${edits.size} files`);
if (unresolved.length) console.log("unresolved (left untouched):\n  " + unresolved.join("\n  "));
if (DRY) {
  for (const [f, t] of [...moves].slice(0, 400)) console.log(`  ${f} -> ${t}`);
  process.exit(0);
}

// ── 3. Apply edits in place (old paths), then move ───────────────────────────────────────────────
for (const [file, list] of edits) {
  let text = fs.readFileSync(abs(file), "utf8");
  for (const e of list.sort((a, b) => b.start - a.start)) text = text.slice(0, e.start) + e.text + text.slice(e.end);
  fs.writeFileSync(abs(file), text, "utf8");
}
const untrackedSet = new Set(untracked);
for (const [from, to] of [...moves].sort((a, b) => b[0].length - a[0].length)) {
  fs.mkdirSync(path.dirname(abs(to)), { recursive: true });
  if (untrackedSet.has(from)) fs.renameSync(abs(from), abs(to));
  else git("mv", from, to);
}
// Remove directories left empty.
const prune = (dir) => {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return;
  for (const e of fs.readdirSync(dir)) prune(path.join(dir, e));
  if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
};
prune(abs("src"));

// ── 4. Path mentions in docs, tests and comments (not migrations: they are history) ──────────────
const textFiles = [
  ...git("ls-files", "src", "tests", "docs", "scripts", "deploy", "README.md", "AGENTS.md").split("\n"),
  ...git("ls-files", "-o", "--exclude-standard", "src", "tests", "docs").split("\n"),
].filter((p) => p && exists(p) && !p.startsWith("scripts/restructure/") && /\.(ts|tsx|mts|mjs|js|md|sh|yml)$/.test(p));
const moveNoExt = new Map([...moves].map(([a, b]) => [a.replace(/\.(ts|tsx)$/, ""), b.replace(/\.(ts|tsx)$/, "")]));
let mentionCount = 0;
for (const f of textFiles) {
  const text = fs.readFileSync(abs(f), "utf8");
  const next = text.replace(/src\/(?:app|lib|components)\/[\w\-./[\]()]+?(?=[`'"\s),:]|$)/g, (m) => {
    const exact = moves.get(m) ?? moveNoExt.get(m);
    if (exact) {
      mentionCount++;
      return exact;
    }
    return m;
  });
  if (next !== text) fs.writeFileSync(abs(f), next, "utf8");
}
fs.writeFileSync(path.join(ROOT, "scripts/restructure/map.json"), JSON.stringify(Object.fromEntries(moves), null, 2) + "\n");
console.log(`done. path mentions updated: ${mentionCount}. map written to scripts/restructure/map.json`);
