import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import ts from 'typescript';

// BE-01 prefix verification. Extend the delivered-owner graph when the next owner is accepted;
// do not silently add a future owner or alias. This is a source check, not a runtime boot test.
const delivered = new Set(['identity']);
const external = new Set(['knex','reflect-metadata','@nestjs/common','@nestjs/core','@nestjs/platform-express','rxjs']);
const sourceRoot = fileURLToPath(new URL('../src/', import.meta.url));

function collect(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    assert.ok(!entry.isSymbolicLink(), 'Source prefix must not contain symlinks');
    if (entry.isDirectory()) return collect(full);
    return entry.name.endsWith('.ts') ? [[path.relative(sourceRoot, full).split(path.sep).join('/'), readFileSync(full, 'utf8')]] : [];
  });
}
function ownerOf(file) {
  const parts = file.split('/');
  return parts[0] === 'modules' ? parts[1] : parts[0];
}
function verify(files) {
  const known = new Set(files.map(([file]) => file));
  const findings = [];
  for (const [file, source] of files) {
    const owner = ownerOf(file);
    if (!['platform','bootstrap'].includes(owner) && !delivered.has(owner)) findings.push(file + ': undelivered source owner');
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    function check(specifier) {
      if (!specifier || !ts.isStringLiteralLike(specifier)) {
        findings.push(file + ': nonliteral module reference');
        return;
      }
      const name = specifier.text;
      if (name.startsWith('node:') || external.has(name)) return;
      if (!name.startsWith('.')) { findings.push(file + ': unapproved module alias/package ' + name); return; }
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), name));
      const destination = ownerOf(target);
      if (!known.has(target)) findings.push(file + ': missing or future target ' + target);
      if (owner === 'platform' && destination !== 'platform') findings.push(file + ': reverse platform dependency ' + target);
      if (delivered.has(owner) && destination !== owner && destination !== 'platform') findings.push(file + ': forbidden owner dependency ' + target);
    }
    function visit(node) {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) check(node.moduleSpecifier);
      if (ts.isExternalModuleReference(node)) check(node.expression);
      if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) check(node.argument.literal);
      if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) check(node.arguments[0]);
      ts.forEachChild(node, visit);
    }
    visit(tree);
  }
  return findings;
}
test('actual BE-01 API source has no reverse/future import', () => {
  assert.deepEqual(verify(collect(sourceRoot)), []);
});
test('allowed composition and owner-local imports pass', () => {
  assert.deepEqual(verify([
    ['bootstrap/main.ts',"import '../modules/identity/owner.ts';"],
    ['modules/identity/owner.ts',"import '../identity/helper.ts'; import '../../platform/config.ts';"],
    ['modules/identity/helper.ts',"export const x = 1;"],
    ['platform/config.ts',"export const y = 2;"],
  ]), []);
});
test('future owner, platform reverse dependency and dynamic import are rejected', () => {
  const findings = verify([
    ['platform/config.ts',"import '../modules/identity/owner.ts';"],
    ['modules/identity/owner.ts',"export * from '../locations/owner.ts'; import(variable);"],
    ['modules/locations/owner.ts',"export const x = 1;"],
  ]);
  assert.ok(findings.some(x => x.includes('reverse platform')));
  assert.ok(findings.some(x => x.includes('forbidden owner')));
  assert.ok(findings.some(x => x.includes('undelivered source owner')));
  assert.ok(findings.some(x => x.includes('nonliteral module reference')));
});
test('missing target and unknown aliases fail closed', () => {
  const findings = verify([['bootstrap/main.ts',"import '../modules/identity/missing.ts'; import '@beaha/future';"]]);
  assert.ok(findings.some(x => x.includes('missing or future target')));
  assert.ok(findings.some(x => x.includes('unapproved module alias')));
});
