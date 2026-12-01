import { build } from 'esbuild';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

fs.mkdirSync('test-output', { recursive: true });
await build({ entryPoints: ['src/text-paths.ts', 'src/normalize.ts'], bundle: true, platform: 'node', format: 'cjs', outdir: 'test-output/text-path-tests', external: ['ag-psd'] });
const require = createRequire(import.meta.url);
const { recoverTextPaths, normalizeTextPath, isAreaTextFrame } = require('../test-output/text-path-tests/text-paths.js');
const { normalizeText } = require('../test-output/text-path-tests/normalize.js');
const text = {
  text: 'Visible\nOverflow', transform: [2, 0, 0, 3, 100, 200],
  textPath: { bezierCurve: { controlPoints: [10, 20, 11, 20, 11, 21, 12, 21] }, data: { frameMatrix: [1, 0, 0, 1, -10, -20], textRange: [2, 6], pathData: { reversed: true } } },
};
assert.deepEqual(normalizeTextPath(text), { segments: [[100, 200, 102, 200, 102, 203, 104, 203]], reversed: true, textRange: [2, 6] });
assert.equal(normalizeText(text).characters, 'Visible\nOverflow', 'Path ranges must never slice the editable characters');
const invalid = { text: 'x', textPath: { bezierCurve: { controlPoints: [NaN, 0, 1, 0, 1, 1, 2, 1] }, data: {} } };
assert.equal(normalizeTextPath(invalid), undefined, 'Non-finite coordinates cannot reach Figma');
const area = {text:'Disclaimer inside a box',shapeType:'box',boxBounds:[0,0,684,169],transform:[1,0,0,1,62,1121],textPath:{bezierCurve:{controlPoints:[0,0,0,0,684,0,684,0,684,0,684,0,684,169,684,169,684,169,684,169,0,169,0,169,0,169,0,169,0,0,0,0]},data:{type:1,textRange:[-2,-2],pathData:{spacing:-2}}}};
assert.equal(isAreaTextFrame(area),true);assert.equal(normalizeTextPath(area),undefined);
const areaText=normalizeText(area);assert.equal(areaText.path,undefined);assert.equal(areaText.shapeType,'box');assert.deepEqual(areaText.boxBounds,[0,0,684,169]);
const closedPathText={...area,textPath:{...area.textPath,data:{type:2,textRange:[0,4],pathData:{reversed:false}}}};
assert.ok(normalizeTextPath(closedPathText),'A genuine closed/rectangular path must remain path text even when shapeType is box');
const star=normalizeText({text:'*',style:{fontSize:11.41337,fontBaseline:1,leading:49.67726,autoLeading:false},superscriptSize:.583,superscriptPosition:.333});
assert.equal(star.fontSize,11.41337*.583);assert.equal(star.lineHeight,49.67726,'Manual paragraph leading does not shrink with superscript');assert.equal(star.scriptOffset,11.41337*.333);
const mixed=normalizeText({text:'x2',style:{fontSize:20},superscriptSize:.6,subscriptSize:.5,styleRuns:[{length:1,style:{}},{length:1,style:{fontBaseline:1}}]});
assert.deepEqual(mixed.runs.map(r=>r.fontSize),[20,12]);
assert.equal(normalizeText({text:'x',style:{fontSize:20,fontBaseline:2},subscriptSize:.5}).fontSize,10);
const asciiEngine = '<< /0 << /8 [ << /0 << /0 << /1 << /0 [ 0 0 1 0 1 1 2 1 ] >> /2 << /2 [ 1 0 0 1 0 0 ] /6 [ 0 1 ] >> >> >> >> ] >> /98 (101001) >>';
const fixture = { width: 10, height: 10, engineData: Buffer.from(asciiEngine).toString('base64'), children: [{ text: { text: 'x', index: 0 } }] };
assert.deepEqual(recoverTextPaths(fixture), { recovered: 1, asciiStrings: 1 }, 'Valid ASCII literal recovery must work independently of the private test source');
assert.equal(fixture.children[0].text.textPath.bezierCurve.controlPoints.length, 8);
const areaEngine=asciiEngine.replace('/2 << /2 [ 1 0 0 1 0 0 ] /6 [ 0 1 ] >>','/2 << /0 1 /6 [ -2 -2 ] >>');
const areaFixture={width:10,height:10,engineData:Buffer.from(areaEngine).toString('base64'),children:[{text:{text:'area',index:0,shapeType:'box'}}]};
assert.equal(recoverTextPaths(areaFixture).recovered,0,'Global engine-data paragraph frame must not be recovered as a baseline');
assert.equal(areaFixture.children[0].text.textPath,undefined);
const unknownEncoding = { ...fixture, children: [{ text: { text: 'x', index: 0 } }], engineData: Buffer.from(asciiEngine.replace('101001', '\u00ff'), 'latin1').toString('base64') };
assert.match(recoverTextPaths(unknownEncoding).error, /Unknown engine-data string encoding/, 'Unknown encodings must be reported rather than guessed');
// Private source fixtures are never discovered/read automatically. The optional
// regression below is tailored to the historical four-path fixture and needs an
// explicitly supplied local path plus the user's authorization to read it.
const sourceIndex = process.argv.indexOf('--source');
const source = sourceIndex >= 0 ? process.argv[sourceIndex + 1] : undefined;
if (sourceIndex >= 0 && (!source || source.startsWith('--'))) throw new Error('Usage: node scripts/test-text-paths.mjs [--source /absolute/path/to/authorized-legacy-fixture.psb]');
if (source) {
  const { readPsd } = require('ag-psd');
  const psd = readPsd(fs.readFileSync(source), { skipLayerImageData: true, skipCompositeImageData: true, skipLinkedFilesData: true, skipThumbnail: true, useImageData: true });
  const report = recoverTextPaths(psd);
  assert.deepEqual(report, { recovered: 4, asciiStrings: 2 }, 'Actual PSB has exactly four circle text paths lost to two ASCII literals');
  const paths = [];
  function walk(nodes) { for (const layer of nodes || []) { if (layer.text?.textPath) paths.push({ sourceLayerId: layer.id, text: normalizeText(layer.text), x: layer.left, y: layer.top, width: layer.right-layer.left, height: layer.bottom-layer.top }); walk(layer.children); } }
  walk(psd.children);
  assert.deepEqual(paths.map(layer => layer.sourceLayerId), [10864, 10865, 10880, 10881]);
  assert(paths.every(layer => layer.text.path.segments.length === 4));
  assert.equal(paths[0].text.characters, '专属权益\n权益');
  assert.deepEqual(recoverTextPaths(psd), { recovered: 0, asciiStrings: 2 }, 'Recovery must be idempotent');
  fs.writeFileSync('test-output/source-text-paths.json', JSON.stringify(paths, null, 2));
}
console.log('Text path tests passed: synthetic affine coordinates, full editable text, invalid data, ASCII recovery and unknown-encoding handling.' + (source ? ' Explicitly supplied legacy PSB fixture recovery and idempotence also passed.' : ' No user source file was read.'));
