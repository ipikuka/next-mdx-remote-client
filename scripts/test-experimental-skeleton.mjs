/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, resolve, relative, sep } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import * as stableCSR from 'next-mdx-remote-client/csr';
import * as expCSR from 'next-mdx-remote-client/experimental/csr';
import { serialize as stableSerialize } from 'next-mdx-remote-client/serialize';
import { serialize as expSerialize } from 'next-mdx-remote-client/experimental/serialize';
import * as stableRSC from 'next-mdx-remote-client/rsc';
import * as expRSC from 'next-mdx-remote-client/experimental/rsc';
import { getConstructedFunction as stableCache } from '../dist/lib/function-cache.js';
import { getConstructedFunction as expCache } from '../dist/experimental/lib/function-cache.js';

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const baseline = (path) => JSON.parse(execFileSync('git', ['show', `v3.0.0:${path}`], {encoding: 'utf8'}));
const source = '---\ntitle: Hello\n---\n\nexport const answer = 42;\n\n# {frontmatter.title} {name}';
const args = () => ({ source, options: { parseFrontmatter: true, scope: { name: 'World' } } });

test('only version and additive export entries changed in package and lock', () => {
  const pkg = read('package.json');
  const original = baseline('package.json');
  assert.equal(pkg.version, '3.1.0-beta.0');
  const keys = ['./experimental/csr', './experimental/serialize', './experimental/rsc'];
  for (const key of keys) {
    assert(Object.hasOwn(pkg.exports,key));
    for (const value of Object.values(pkg.exports[key])) assert(existsSync(value), `Missing export: ${value}`);
    delete pkg.exports[key];
  }
  pkg.version = original.version;
  assert.deepEqual(pkg, original);
  const lock = read('package-lock.json');
  const originalLock = baseline('package-lock.json');
  assert.equal(lock.version, '3.1.0-beta.0');
  assert.equal(lock.packages[''].version, lock.version);
  lock.version = originalLock.version;
  lock.packages[''].version = originalLock.packages[''].version;
  assert.deepEqual(lock, originalLock);
});

test('stable tracked source, tests, build config and workflows remain unchanged', () => {
  const diff = [
    execFileSync('git', ['diff', '--name-only', 'v3.0.0', '--'], {encoding: 'utf8'}),
    execFileSync('git', ['ls-files', '--others', '--exclude-standard'], {encoding: 'utf8'}),
  ].join('\n').trim().split('\n').filter(Boolean);
  assert(diff.every(p => ['package.json','package-lock.json','scripts/mr4a-bootstrap.mjs','scripts/test-experimental-skeleton.mjs'].includes(p) || p.startsWith('src/experimental/')), diff.join('\n'));
});

test('experimental entry points export independent APIs, without async CSR copies', () => {
  for (const key of ['hydrate','hydrateLazy','MDXClient','MDXClientLazy']) {
    assert.equal(typeof expCSR[key], 'function');
    assert.notEqual(expCSR[key], stableCSR[key]);
  }
  assert(!('hydrateAsync' in expCSR));
  assert(!('MDXClientAsync' in expCSR));
  assert.notEqual(expSerialize, stableSerialize);
  assert.notEqual(expRSC.evaluate, stableRSC.evaluate);
  assert.notEqual(expRSC.MDXRemote, stableRSC.MDXRemote);
});

test('imports-free serialization and hydration parity', async () => {
  const a = await stableSerialize(args());
  const b = await expSerialize(args());
  assert('compiledSource' in a, String(a.error));
  assert('compiledSource' in b, String(b.error));
  assert.deepEqual(a,b);
  const h1 = stableCSR.hydrate(a);
  const h2 = expCSR.hydrate(b);
  assert.equal(h1.error, undefined);
  assert.equal(h2.error, undefined);
  assert.deepEqual(h1.mod, h2.mod);
  assert.equal(h2.mod.answer, 42);
  const html = renderToStaticMarkup(h2.content);
  assert.equal(html, renderToStaticMarkup(h1.content));
  assert.match(html, /Hello World/);
  assert.equal(renderToStaticMarkup(createElement(expCSR.MDXClient,b)), html);
  assert.equal(renderToStaticMarkup(createElement(expCSR.MDXClientLazy,b)), renderToStaticMarkup(createElement(stableCSR.MDXClientLazy,a)));
});

test('imports-free RSC evaluation parity', async () => {
  const a = await stableRSC.evaluate(args());
  const b = await expRSC.evaluate(args());
  assert.equal(a.error, undefined);
  assert.equal(b.error, undefined);
  assert.deepEqual(a.mod,b.mod);
  assert.deepEqual(a.frontmatter,b.frontmatter);
  assert.equal(renderToStaticMarkup(a.content), renderToStaticMarkup(b.content));
});

test('constructed function caches are independent', () => {
  const a = stableCache('sync', [], 'return 42;', false);
  const b = expCache('sync', [], 'return 42;', false);
  assert.notEqual(a,b);
  assert.equal(a, stableCache('sync', [], 'return 42;', false));
  assert.equal(b, expCache('sync', [], 'return 42;', false));
  assert.equal(a(), 42);
  assert.equal(b(), 42);
});

function allFiles(dir) {
  return readdirSync(dir,{withFileTypes:true}).flatMap(e => e.isDirectory() ? allFiles(resolve(dir,e.name)) : [resolve(dir,e.name)]);
}
function localEdges(file) {
  const source = readFileSync(file,'utf8');
  return ts.preProcessFile(source,true,true).importedFiles.map(i => i.fileName).filter(s => s.startsWith('.')).map(s => resolve(dirname(file),s));
}
const stableRoot = resolve('dist');
const expRoot = resolve('dist/experimental');
const inside = (path, root) => { const r = relative(root,path); return r === '' || (!r.startsWith(`..${sep}`) && r !== '..' && !r.startsWith(sep)); };
test('emitted stable and experimental JavaScript have no cross-tree imports', () => {
  for (const file of allFiles(stableRoot).filter(f => f.endsWith('.js'))) {
    const experimental = inside(file, expRoot);
    for (const edge of localEdges(file)) {
      assert.equal(inside(edge,expRoot), experimental, `${file} -> ${edge}`);
      assert(inside(edge,stableRoot), `Escaping dist: ${edge}`);
    }
  }
});

test('experimental CSR does not reach the compiler or Node-only helpers', () => {
  const pending = [resolve(expRoot, 'csr/index.js')];
  const visited = new Set();
  while (pending.length) {
    const file = pending.pop();
    if (visited.has(file)) continue;
    visited.add(file);
    assert(inside(file, expRoot), `Cross-tree import: ${file}`);
    assert(!['compile.js', 'prepare.js', 'serialize.js'].includes(file.split(sep).at(-1)), `Compiler dependency: ${file}`);
    const imports = ts.preProcessFile(readFileSync(file,'utf8'),true,true).importedFiles.map(i => i.fileName);
    assert(!imports.some(s => s === '@mdx-js/mdx' || s.startsWith('node:')), `Server dependency: ${file}`);
    pending.push(...localEdges(file));
  }
});
