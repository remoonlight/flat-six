import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../apps/desktop/src/components/LocatorGlbViewer.tsx', import.meta.url), 'utf8');
const exterior = fs.readFileSync(new URL('../apps/desktop/src/components/exterior-981.ts', import.meta.url), 'utf8');
// Run the production predicate and production wheel catalogue without loading WebGL.
const wheels = exterior.slice(exterior.indexOf('export const wheels ='), exterior.indexOf('export const wheelPrLabel'));
const predicate = source.slice(source.indexOf('const catalogueOnly ='), source.indexOf('function FrontConfiguration('));
assert(wheels.includes('export const isWheel'));
assert(predicate.includes('function visualEquipment'));
const context = vm.createContext({ exports: {} });
vm.runInContext(ts.transpileModule(wheels + '\n' + predicate, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText, context);
const visible = context.visualEquipment;
const fit = { version: 'boxster', year: 2014 };
const hiddenExterior = ['342', '454', '639', '642', '672', 'P06', 'P07', 'XHM', 'XPT', '647', '029', '475', '193'];
for (const code of hiddenExterior) {
  assert.equal(visible(fit, code, 'exterior'), false, code);
  assert.equal(visible(fit, code, 'interior'), true, code);
  assert.equal(visible(fit, code, 'xray'), ['639', '642', '647', '029', '475'].includes(code), code);
  assert.equal(visible(fit, code, null), true, code);
}
for (const code of ['008', '009', '011', '981SP', 'XAT', 'XXR', '288', '625', '498', '423', '423-340', '423-XDH', 'XRT', '395', '393']) {
  assert.equal(visible(fit, code, 'exterior'), true, code);
}
for (const mode of ['exterior', 'interior', 'xray', null]) {
  for (const code of ['140', 'IY1', '665', '686', '255', '852']) assert.equal(visible(fit, code, mode), false, code);
}
assert.equal(visible(fit, '256', 'exterior'), false);
assert.equal(visible({ ...fit, version: 'spyder' }, '256', 'exterior'), true);
for (const code of ['009', '423', '640', '477', 'X73', '153', 'XLF', '195', '482', 'UX7', '638', '664', 'XYB']) {
  assert.equal(visible(fit, code, 'xray'), true, code);
}
for (const code of ['551', '810', 'XXR', 'P07', 'XMP', '250', 'XLS', 'unknown']) {
  assert.equal(visible(fit, code, 'xray'), false, code);
}
assert.equal(visible({ ...fit, version: 'spyder' }, '639', 'xray'), false);
assert.equal(visible({ ...fit, year: 2013 }, '625', 'xray'), false);
assert.match(exterior, /next\.padm = next\.chrono !== null;/);
assert.doesNotMatch(exterior, /"140": "padm"|codes\.add\("140"\)/);
// Both selected rows and menu choices use the same scope, and the viewer passes it.
assert.match(source, /modelEquipment\(fit, selected\)\.filter\(\(\{ code \}\) => visualEquipment\(fit, code, viewMode\)\)/);
assert.match(source, /options\.filter\(\(\{ code \}\) => visualEquipment\(fit, code, viewMode\)/);
assert.match(source, /<FrontConfiguration fit=\{frontFit\} viewMode=\{garageViewMode\}/);
console.log('PASS: exterior options, cabin and X-ray scopes, wheel variants, Spyder restrictions, rows/menu wiring');
