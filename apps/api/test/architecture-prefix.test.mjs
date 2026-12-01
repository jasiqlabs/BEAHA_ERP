import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import ts from 'typescript';

// BE-01 prefix verification. Extend the delivered-owner graph when the next owner is accepted;
// do not silently add a future owner or alias. This is a source check, not a runtime boot test.
// Candidate locations source is allowed under the explicitly adopted unit-first policy, not runtime acceptance.
// Attendance is the explicitly authorized merged-predecessor candidate, not an accepted runtime owner.
// BE-05 is an authorized source candidate; no permission/route registration yet.
const delivered = new Set(['identity','locations','employees','attendance','products','customers','inventory','purchases','stock-transfers','discounts','wallet','delivery','sales','sales-returns','purchase-returns','leads']);
// BE14 scoped admin and review-only cashier composition; no reverse finance dependency.
// BE19 source candidate: exact bootstrap composition only, no reverse owner dependency.
const draft = new Set(['finance-do','estimates','complaints','journals','reporting']);
const allowedPublic = new Set(['modules/identity/public.ts','modules/locations/public.ts','modules/employees/public.ts','modules/products/public.ts','modules/inventory/public.ts','modules/discounts/public.ts','modules/customers/public.ts','modules/wallet/public.ts','modules/delivery/public.ts','modules/sales/public.ts','modules/purchases/public.ts']);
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
    if (!['platform','bootstrap'].includes(owner) && !delivered.has(owner) && !draft.has(owner)) findings.push(file + ': undelivered source owner');
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    function check(specifier) {
      if (!specifier || !ts.isStringLiteralLike(specifier)) {
        findings.push(file + ': nonliteral module reference');
        return;
      }
      const name = specifier.text;
      if (name.startsWith('node:') || external.has(name)) return;
      // Restricted BE04/05 private decoder and controlled shared SVG-to-PDF renderer; no global package exemption.
      if (name === 'sharp' && ['platform/private-image.ts','platform/document-pdf.ts'].includes(file)) return;
      if (!name.startsWith('.')) { findings.push(file + ': unapproved module alias/package ' + name); return; }
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), name));
      const destination = ownerOf(target);
      if (!known.has(target)) findings.push(file + ': missing or future target ' + target);
      const draftComposition=(file==='bootstrap/main.ts'&&['modules/finance-do/finance-provider.controller.ts','modules/finance-do/finance-provider-service.ts','modules/finance-do/finance-provider-verification-service.ts','modules/finance-do/finance-cashier.controller.ts','modules/finance-do/finance-cashier-service.ts'].includes(target))||(file==='bootstrap/health.controller.ts'&&target==='modules/finance-do/finance-provider-readiness.ts');
      const cashierPredecessor=(file==='modules/finance-do/finance-cashier-service.ts'&&['modules/locations/public.ts','modules/sales/public.ts'].includes(target))||(['modules/finance-do/finance-email-dispatch.ts','modules/finance-do/finance-report.ts'].includes(file)&&target==='modules/sales/public.ts');
      const estimatePredecessor=(['modules/estimates/estimate-save-service.ts','modules/estimates/estimate-conversion-service.ts'].includes(file)&&['modules/locations/public.ts','modules/sales/public.ts'].includes(target))||(file==='modules/estimates/estimate-read-store.ts'&&['modules/locations/public.ts','modules/sales/public.ts'].includes(target))||(file==='modules/estimates/estimate-lookup.ts'&&['modules/locations/public.ts','modules/products/public.ts','modules/discounts/public.ts'].includes(target));
      const estimateComposition=(file==='bootstrap/main.ts'&&['modules/estimates/estimates.controller.ts','modules/estimates/estimate-save-service.ts','modules/estimates/estimate-conversion-service.ts','modules/estimates/estimate-read-store.ts','modules/estimates/estimate-lookup.ts'].includes(target))||(file==='bootstrap/health.controller.ts'&&target==='modules/estimates/estimate-readiness.ts');
      const complaintComposition=(file==='bootstrap/main.ts'&&target==='modules/complaints/complaints.controller.ts')||(file==='bootstrap/health.controller.ts'&&target==='modules/complaints/complaint-readiness.ts');
      const journalComposition=(file==='bootstrap/main.ts'&&target==='modules/journals/journals.controller.ts')||(file==='bootstrap/health.controller.ts'&&target==='modules/journals/journal-readiness.ts');
      const reportingComposition=(file==='bootstrap/main.ts'&&['modules/reporting/reports.controller.ts','modules/reporting/report-service.ts'].includes(target))||(file==='bootstrap/health.controller.ts'&&target==='modules/reporting/report-readiness.ts');
      const reportingPredecessor=(['modules/reporting/report-service.ts','modules/reporting/report-adapters.ts','modules/reporting/report-choices.ts'].includes(file)&&target==='modules/finance-do/public.ts')||(file==='modules/reporting/report-choices.ts'&&['modules/locations/public.ts','modules/sales/public.ts','modules/purchases/public.ts','modules/sales-returns/public.ts','modules/purchase-returns/public.ts','modules/estimates/public.ts','modules/inventory/public.ts','modules/stock-transfers/public.ts','modules/wallet/public.ts','modules/delivery/public.ts','modules/leads/public.ts','modules/complaints/public.ts','modules/attendance/public.ts','modules/products/public.ts','modules/customers/public.ts'].includes(target))||(file==='modules/reporting/report-service.ts'&&target==='modules/locations/public.ts')||(file==='modules/reporting/tax-report.ts'&&['modules/locations/public.ts','modules/sales/public.ts','modules/purchases/public.ts','modules/sales-returns/public.ts','modules/purchase-returns/public.ts'].includes(target))||(file==='modules/reporting/payment-report.ts'&&['modules/locations/public.ts','modules/sales/public.ts','modules/purchases/public.ts'].includes(target))||(file==='modules/reporting/complaint-report-reader.ts'&&target==='modules/complaints/public.ts')||(file==='modules/reporting/scoped-report-reader.ts'&&target==='modules/locations/public.ts')||(file==='modules/reporting/report-adapters.ts'&&['modules/employees/public.ts','modules/sales/public.ts','modules/purchases/public.ts','modules/delivery/public.ts','modules/leads/public.ts','modules/complaints/public.ts','modules/sales-returns/public.ts','modules/purchase-returns/public.ts','modules/estimates/public.ts','modules/inventory/public.ts','modules/stock-transfers/public.ts','modules/wallet/public.ts','modules/attendance/public.ts'].includes(target));
      if (draft.has(destination) && owner !== destination && !draftComposition && !estimateComposition && !complaintComposition && !journalComposition && !reportingComposition && !reportingPredecessor) findings.push(file + ': unauthorized draft dependency ' + target);
      if (draft.has(owner) && destination !== owner && destination !== 'platform' && !(destination === 'identity' && target === 'modules/identity/public.ts') && !cashierPredecessor && !estimatePredecessor && !reportingPredecessor && !(owner==='estimates'&&['modules/estimates/estimate-report.ts','modules/estimates/report-choices.ts'].includes(file)&&target==='modules/locations/public.ts') && !(owner==='journals'&&['identity','locations'].includes(destination)&&allowedPublic.has(target)) && !(owner==='complaints'&&['identity','locations','customers','products','inventory','sales'].includes(destination)&&allowedPublic.has(target)) && !(file==='modules/estimates/estimates.controller.ts'&&target==='modules/customers/public.ts')) findings.push(file + ': forbidden draft owner dependency ' + target);
      if (owner === 'platform' && destination !== 'platform') findings.push(file + ': reverse platform dependency ' + target);
      if (delivered.has(owner) && destination !== owner && destination !== 'platform' && !(((owner === 'locations' && destination === 'identity') || (owner === 'employees' && ['identity','locations'].includes(destination)) || (owner === 'attendance' && ['identity','locations','employees'].includes(destination)) || (owner === 'products' && ['identity','locations'].includes(destination)) || (owner === 'customers' && ['identity','locations'].includes(destination)) || (owner === 'inventory' && ['identity','locations','products'].includes(destination)) || (owner === 'purchases' && ['identity','locations','products','inventory'].includes(destination)) || (owner === 'stock-transfers' && ['identity','locations','products','inventory'].includes(destination)) || (owner === 'discounts' && ['identity','locations','products'].includes(destination)) || (owner === 'wallet' && ['identity','locations','customers'].includes(destination)) || (owner === 'delivery' && ['identity','locations','customers'].includes(destination)) || (owner === 'sales' && ['identity','locations','products','customers','inventory','discounts','wallet','delivery'].includes(destination)) || (owner === 'sales-returns' && ['identity','locations','sales','inventory','wallet'].includes(destination)) || (owner === 'purchase-returns' && ['identity','locations','purchases','inventory'].includes(destination)) || (owner === 'leads' && ['identity','locations','products','employees','customers'].includes(destination))) && allowedPublic.has(target))) findings.push(file + ': forbidden owner dependency ' + target);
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
test('actual candidate API source has no reverse/future/private owner import', () => {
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
    ['modules/locations/owner.ts',"import '../identity/private.ts'; export const x = 1;"],
    ['modules/identity/private.ts',"export const x = 1;"],
    ['modules/future/owner.ts',"export const x = 1;"],
  ]);
  assert.ok(findings.some(x => x.includes('reverse platform')));
  assert.ok(findings.some(x => x.includes('forbidden owner')));
  assert.ok(findings.some(x => x.includes('undelivered source owner')));
  assert.ok(findings.some(x => x.includes('nonliteral module reference')));
});
test('locations may consume only the identity public facade', () => {
  assert.deepEqual(verify([['modules/locations/service.ts',"import '../identity/public.ts';"],['modules/identity/public.ts',"export const x=1;"]]),[]);
  assert.ok(verify([['modules/locations/service.ts',"import '../identity/private.ts';"],['modules/identity/private.ts',"export const x=1;"]]).some(x=>x.includes('forbidden owner')));
});
test('missing target and unknown aliases fail closed', () => {
  const findings = verify([['bootstrap/main.ts',"import '../modules/identity/missing.ts'; import '@beaha/future';"]]);
  assert.ok(findings.some(x => x.includes('missing or future target')));
  assert.ok(findings.some(x => x.includes('unapproved module alias')));
});

test('employee candidate consumes only predecessor public facades; no reverse dependency',()=>{
 assert.deepEqual(verify([['modules/employees/service.ts',"import '../identity/public.ts'; import '../locations/public.ts';"],['modules/identity/public.ts',"export const x=1;"],['modules/locations/public.ts',"export const y=1;"]]),[]);
 const findings=verify([['modules/employees/service.ts',"import '../locations/private.ts';"],['modules/locations/private.ts',"import '../employees/service.ts';"]]);
 assert.equal(findings.filter(x=>x.includes('forbidden owner')).length,2);
});

test('attendance candidate accepts earlier public facades only, not reverse or private/future dependencies',()=>{
 assert.deepEqual(verify([['modules/attendance/service.ts',"import '../identity/public.ts'; import '../locations/public.ts'; import '../employees/public.ts';"],['modules/identity/public.ts','export const x=1;'],['modules/locations/public.ts','export const y=1;'],['modules/employees/public.ts','export const z=1;']]),[]);
 const findings=verify([['modules/attendance/service.ts',"import '../employees/private.ts'; import '../products/public.ts';"],['modules/employees/private.ts',"import '../attendance/service.ts';"],['modules/products/public.ts','export const x=1;']]);
 assert.equal(findings.filter(x=>x.includes('forbidden owner')).length,3);
 assert.ok(!findings.some(x=>x.includes('undelivered source owner')));
});

test('Sharp is restricted to the shared private image decoder and shared controlled document renderer',()=>{
 assert.deepEqual(verify([['platform/private-image.ts',"import sharp from 'sharp';"],['platform/document-pdf.ts',"import sharp from 'sharp';"]]),[]);
 for(const file of ['modules/attendance/service.ts','modules/identity/owner.ts','modules/products/product-image-service.ts','platform/config.ts'])assert.ok(verify([[file,"import sharp from 'sharp';"]]).some(x=>x.includes('unapproved module alias/package sharp')));
});

test('product candidate can use only identity and location public facades',()=>{
 assert.deepEqual(verify([['modules/products/service.ts',"import '../identity/public.ts'; import '../locations/public.ts';"],['modules/identity/public.ts','export const x=1;'],['modules/locations/public.ts','export const y=1;']]),[]);
 const findings=verify([['modules/products/service.ts',"import '../locations/private.ts'; import '../attendance/public.ts';"],['modules/locations/private.ts','export const x=1;'],['modules/attendance/public.ts','export const y=1;']]);
 assert.equal(findings.filter(x=>x.includes('forbidden owner')).length,2);
});

// BE06 is an explicitly authorized candidate, not an accepted runtime owner.
test('customer owner consumes only identity and location public facades',()=>{
 assert.deepEqual(verify([['modules/customers/service.ts',"import '../identity/public.ts'; import '../locations/public.ts';"],['modules/identity/public.ts','export const x=1;'],['modules/locations/public.ts','export const y=1;']]),[]);
 const findings=verify([['modules/customers/service.ts',"import '../locations/private.ts'; import '../products/public.ts';"],['modules/locations/private.ts','export const x=1;'],['modules/products/public.ts',"import '../customers/service.ts';"]]);
 assert.equal(findings.filter(x=>x.includes('forbidden owner')).length,3);
});

// BE07 candidate owner; only its actual merged identity/location/product public contracts.
test('inventory may consume product public contracts but not product private or future persistence',()=>{
 assert.deepEqual(verify([['modules/inventory/input.ts',"import '../products/public.ts';"],['modules/products/public.ts','export const x=1;']]),[]);
 const findings=verify([['modules/inventory/input.ts',"import '../products/private.ts'; import '../purchases/public.ts';"],['modules/products/private.ts','export const x=1;'],['modules/purchases/public.ts','export const y=1;']]);
 assert.equal(findings.filter(x=>x.includes('forbidden owner')).length,2);
});

// BE08 source candidate: no future or private persistence dependencies.
test('purchase drafts consume only actual earlier public owners',()=>{
 assert.deepEqual(verify([['modules/purchases/service.ts',"import '../identity/public.ts'; import '../locations/public.ts'; import '../products/public.ts';"],['modules/identity/public.ts','export const x=1;'],['modules/locations/public.ts','export const y=1;'],['modules/products/public.ts','export const z=1;']]),[]);
 const findings=verify([['modules/purchases/service.ts',"import '../products/private.ts'; import '../sales/public.ts';"],['modules/products/private.ts','export const x=1;'],['modules/sales/public.ts','export const y=1;']]);
 assert.equal(findings.filter(x=>x.includes('forbidden owner')).length,2);
});

test('purchase completion consumes inventory public only, never private stock or future POS',()=>{
 assert.deepEqual(verify([['modules/purchases/complete.ts',"import '../inventory/public.ts';"],['modules/inventory/public.ts','export const stock=1;']]),[]);
 const findings=verify([['modules/purchases/complete.ts',"import '../inventory/private.ts'; import '../sales/public.ts';"],['modules/inventory/private.ts','export const stock=1;'],['modules/sales/public.ts','export const sale=1;']]);
 assert.equal(findings.filter(x=>x.includes('forbidden owner')).length,2);
});

test('delivery consumes only identity, location and customer public owners; no future sale dependency',()=>{
 assert.deepEqual(verify([['modules/delivery/service.ts',"import '../identity/public.ts'; import '../locations/public.ts'; import '../customers/public.ts';"],['modules/identity/public.ts',"export const x=1;"],['modules/locations/public.ts',"export const y=1;"],['modules/customers/public.ts',"export const z=1;"]]),[]);
 assert.ok(verify([['modules/delivery/service.ts',"import '../customers/private.ts'; import '../sales/public.ts';"],['modules/customers/private.ts',"export const x=1;"]]).some(x=>x.includes('forbidden owner')));
});

// BE13 authorized candidate source only; no future finance/estimate/return imports.
test('sales uses only approved predecessor public facades',()=>{
 const owners=['identity','locations','products','customers','inventory','discounts','wallet','delivery'];
 const files=owners.map(o=>['modules/'+o+'/public.ts','export const x=1;']);
 assert.deepEqual(verify([['modules/sales/quote.ts',owners.map(o=>"import '../"+o+"/public.ts';").join('\n')],...files]),[]);
 const findings=verify([['modules/sales/quote.ts',"import '../delivery/private.ts'; import '../finance-do/public.ts'; import '../estimates/public.ts';"],['modules/delivery/private.ts','export const x=1;'],['modules/finance-do/public.ts','export const x=1;'],['modules/estimates/public.ts','export const x=1;']]);
 assert.equal(findings.filter(x=>x.includes('forbidden owner dependency')).length,3);
});

test('authorized BE14 draft may use identity public and platform only; no composition or delivered owner imports',()=>{
 const ok=[['modules/finance-do/service.ts',"import '../identity/public.ts'; import '../../platform/http-fault.ts';"],['modules/identity/public.ts',"export const x=1;"],['platform/http-fault.ts',"export const y=2;"]];
 assert.deepEqual(verify(ok),[]);
 const findings=verify([...ok,['modules/finance-do/private.ts',"import '../identity/private.ts'; import '../sales/public.ts';"],['modules/identity/private.ts',"export const z=3;"],['modules/sales/public.ts',"export const q=4;"],['modules/sales/receive.ts',"import '../finance-do/service.ts';"],['bootstrap/main.ts',"import '../finance-do/service.ts';"]]);
 assert.equal(findings.filter(x=>x.includes('forbidden draft owner dependency')).length,2);
 assert.equal(findings.filter(x=>x.includes('unauthorized draft dependency')).length,2);
});

test('only named standalone finance admin composition imports are permitted',()=>{
 const files=[['bootstrap/main.ts',"import '../modules/finance-do/finance-provider.controller.ts'; import '../modules/finance-do/finance-provider-service.ts';"],['bootstrap/health.controller.ts',"import '../modules/finance-do/finance-provider-readiness.ts';"],...['finance-provider.controller','finance-provider-service','finance-provider-readiness'].map(n=>['modules/finance-do/'+n+'.ts','export const x=1;'])];
 assert.deepEqual(verify(files),[]);
 assert.ok(verify([...files,['bootstrap/other.ts',"import '../modules/finance-do/finance-provider-service.ts';"]]).some(x=>x.includes('unauthorized draft dependency')));
});

test('only scoped finance cashier service consumes public quote and location owners',()=>{
 const files=[['bootstrap/main.ts',"import '../modules/finance-do/finance-cashier.controller.ts'; import '../modules/finance-do/finance-cashier-service.ts';"],['modules/finance-do/finance-cashier.controller.ts',"import './finance-cashier-service.ts';"],['modules/finance-do/finance-cashier-service.ts',"import '../locations/public.ts'; import '../sales/public.ts';"],['modules/locations/public.ts','export const scope=1;'],['modules/sales/public.ts','export const quote=1;']];
 assert.deepEqual(verify(files),[]);
 const bad=verify([...files,['modules/finance-do/private.ts',"import '../sales/public.ts';"],['modules/finance-do/finance-cashier-service.ts',"import '../sales/private.ts';"],['modules/sales/private.ts','export const x=1;'],['modules/sales/receive.ts',"import '../finance-do/finance-cashier-service.ts';"]]);
 assert.equal(bad.filter(x=>x.includes('forbidden draft owner dependency')).length,2);
 assert.ok(bad.some(x=>x.includes('unauthorized draft dependency')));
});
test('finance invoice dispatch uses only its exact sales public facade, never private/reverse access',()=>{
 const files=[['modules/finance-do/finance-email-dispatch.ts',"import '../sales/public.ts';"],['modules/sales/public.ts','export const x=1;']];
 assert.deepEqual(verify(files),[]);
 const bad=verify([...files,['modules/finance-do/other.ts',"import '../sales/public.ts';"],['modules/sales/private.ts','export const x=1;'],['modules/finance-do/finance-email-dispatch.ts',"import '../sales/private.ts'; import '../locations/public.ts';"],['modules/locations/public.ts','export const x=1;'],['modules/sales/receive.ts',"import '../finance-do/finance-email-dispatch.ts';"],['modules/finance-do/other-render.ts',"import sharp from 'sharp';"]]);
 assert.equal(bad.filter(x=>x.includes('forbidden draft owner dependency')).length,3);
 assert.equal(bad.filter(x=>x.includes('unauthorized draft dependency')).length,1);
 assert.equal(bad.filter(x=>x.includes('unapproved module alias/package sharp')).length,1);
});

test('BE15 save candidate consumes only the named public location and sales owners',()=>{
 const files=[['modules/estimates/estimate-save-service.ts',"import '../identity/public.ts'; import '../locations/public.ts'; import '../sales/public.ts';"],['modules/identity/public.ts','export const identity=1;'],['modules/locations/public.ts','export const location=1;'],['modules/sales/public.ts','export const sales=1;']];
 assert.deepEqual(verify(files),[]);
 const bad=verify([...files,['modules/estimates/other.ts',"import '../sales/public.ts'; import '../locations/private.ts';"],['modules/locations/private.ts','export const x=1;'],['modules/sales/receive.ts',"import '../estimates/estimate-save-service.ts';"],['bootstrap/other.ts',"import '../modules/estimates/estimate-save-service.ts';"]]);
 assert.equal(bad.filter(x=>x.includes('forbidden draft owner dependency')).length,2);
 assert.equal(bad.filter(x=>x.includes('unauthorized draft dependency')).length,2);
});

// Named Batch3 source candidates only. No acceptance of a future owner or private predecessor.
test('purchase return owner consumes only original purchase, inventory and identity/scope public contracts',()=>{
 const valid=[['modules/purchase-returns/service.ts',"import '../purchases/public.ts'; import '../inventory/public.ts'; import '../identity/public.ts'; import '../locations/public.ts';"],['modules/purchases/public.ts','export const p=1;'],['modules/inventory/public.ts','export const i=1;'],['modules/identity/public.ts','export const a=1;'],['modules/locations/public.ts','export const l=1;']];
 assert.deepEqual(verify(valid),[]);
 const bad=verify([['modules/purchase-returns/service.ts',"import '../purchases/private.ts'; import '../sales-returns/service.ts'; import '../complaints/public.ts';"],['modules/purchases/private.ts','export const p=1;'],['modules/sales-returns/service.ts','export const s=1;'],['modules/complaints/public.ts','export const l=1;']]);
 assert.equal(bad.filter(x=>x.includes('forbidden owner dependency')).length,3);
 assert.ok(bad.some(x=>x.includes('undelivered source owner')));
});

test('complaint private candidate accepts only approved predecessor public facades and rejects reverse or private references',()=>{
 const owner='modules/complaints/complaint-linkage.ts',destinations=['identity','locations','customers','products','inventory','sales'];
 assert.deepEqual(verify([[owner,destinations.map(x=>`import '../${x}/public.ts';`).join('\n')],...destinations.map(x=>[`modules/${x}/public.ts`,'export const x=1;'])]),[]);
 assert.ok(verify([[owner,"import '../sales/private.ts';"],['modules/sales/private.ts','export const x=1;']]).some(x=>x.includes('forbidden draft owner dependency')));
 assert.ok(verify([['bootstrap/main.ts',"import '../modules/complaints/complaint-linkage.ts';"],[owner,'export const x=1;']]).some(x=>x.includes('unauthorized draft dependency')));
});

test('journal candidate only uses identity and location public owners and approved bootstrap composition',()=>{const owner='modules/journals/journal-service.ts';const files=[['modules/identity/public.ts','export const x=1;'],['modules/locations/public.ts','export const x=1;']];assert.deepEqual(verify([[owner,"import '../identity/public.ts'; import '../locations/public.ts';"],...files]),[]);assert.ok(verify([[owner,"import '../locations/private.ts';"],['modules/locations/private.ts','export const x=1;']]).some(x=>x.includes('forbidden draft owner')));assert.ok(verify([['modules/locations/owner.ts',"import '../journals/journal-service.ts';"],[owner,'export const x=1;']]).some(x=>x.includes('unauthorized draft dependency')));});

test('private reporting foundation cannot import owner internals or be composed prematurely',()=>{const owner='modules/reporting/report-policy.ts';assert.deepEqual(verify([[owner,"import '../identity/public.ts';"],['modules/identity/public.ts','export const x=1;']]),[]);assert.ok(verify([[owner,"import '../sales/private.ts';"],['modules/sales/private.ts','export const x=1;']]).some(x=>x.includes('forbidden draft owner')));assert.ok(verify([['bootstrap/main.ts',"import '../modules/reporting/report-policy.ts';"],[owner,'export const x=1;']]).some(x=>x.includes('unauthorized draft dependency')));});

test('private complaint report reader consumes only exact owner facades, not private or bootstrap paths',()=>{const owner='modules/reporting/complaint-report-reader.ts';assert.deepEqual(verify([[owner,"import '../complaints/public.ts';"],['modules/complaints/public.ts','export const x=1;']]),[]);assert.ok(verify([[owner,"import '../complaints/complaint-service.ts';"],['modules/complaints/complaint-service.ts','export const x=1;']]).some(x=>x.includes('forbidden draft owner')));assert.ok(verify([['bootstrap/main.ts',"import '../modules/reporting/complaint-report-reader.ts';"],[owner,'export const x=1;']]).some(x=>x.includes('unauthorized draft dependency')));});

test('report registry and snapshot reader use only explicit owner facades; cannot bootstrap draft reports',()=>{const registry='modules/reporting/report-adapters.ts',reader='modules/reporting/scoped-report-reader.ts';const owners=['sales','purchases','delivery','leads','complaints','sales-returns','purchase-returns','estimates','inventory','stock-transfers','wallet','attendance','employees'];assert.deepEqual(verify([[registry,owners.map(o=>"import '../"+o+"/public.ts';").join(' ')],[reader,"import '../locations/public.ts';"],...owners.map(o=>['modules/'+o+'/public.ts','export const x=1;']),['modules/locations/public.ts','export const x=1;']]),[]);assert.ok(verify([[registry,"import '../sales/sales-report.ts';"],['modules/sales/sales-report.ts','export const x=1;']]).some(x=>x.includes('forbidden draft owner')));});

test('finance report candidate consumes only the scoped sales public receiving seam',()=>{
 assert.deepEqual(verify([['modules/finance-do/finance-report.ts',"import '../sales/public.ts';"],['modules/sales/public.ts',"export const facts=1;"]]),[]);
 assert.ok(verify([['modules/finance-do/finance-report.ts',"import '../sales/sales-report.ts';"],['modules/sales/sales-report.ts',"export const facts=1;"]]).some(x=>x.includes('forbidden draft owner dependency')));
 assert.ok(verify([['modules/reporting/report-adapters.ts',"import '../finance-do/finance-report.ts';"],['modules/finance-do/finance-report.ts',"export const facts=1;"]]).some(x=>x.includes('unauthorized draft dependency')));
});

// BE21 receives only the finance owner's scoped public reporting contract.
test('finance reporting dependency is restricted to named BE21 read consumers',()=>{
 const files=[['modules/finance-do/public.ts','export const read=1;'],['modules/reporting/report-service.ts',"import '../finance-do/public.ts';"],['modules/reporting/report-adapters.ts',"import '../finance-do/public.ts';"],['modules/reporting/report-choices.ts',"import '../finance-do/public.ts';"]];
 assert.deepEqual(verify(files),[]);
 assert.ok(verify([...files,['modules/reporting/other.ts',"import '../finance-do/public.ts';"]]).some(x=>x.includes('unauthorized draft dependency')));
 assert.ok(verify([...files,['modules/sales/receive.ts',"import '../finance-do/public.ts';"]]).some(x=>x.includes('unauthorized draft dependency')));
});
