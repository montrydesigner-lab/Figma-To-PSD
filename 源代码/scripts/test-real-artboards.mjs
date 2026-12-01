import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {apiMock} from './helpers/figma-api-mock.mjs';
const require=createRequire(import.meta.url);
await build({entryPoints:['src/normalize.ts','src/importer.ts'],bundle:true,platform:'node',format:'cjs',outdir:'test-output/real-artboards'});
const {normalizePsd}=require('../test-output/real-artboards/normalize.js'),{importDocument}=require('../test-output/real-artboards/importer.js'),{readPsd}=require('ag-psd');
const results=[];
for(const file of fs.readdirSync(process.argv[2]).filter(n=>/\.psd$/i.test(n))){
 const psd=readPsd(fs.readFileSync(path.join(process.argv[2],file)),{useRawData:true,useImageData:true,skipThumbnail:true,skipLinkedFilesData:true});
 const doc=await normalizePsd(psd,file,{includeHidden:false},async()=>undefined),expected=doc.layers.filter(l=>l.metadata?.artboard);
 assert.equal(expected.length,2);
 const {api,all,existing}=apiMock();let committed;
 const r=await importDocument(api,doc,{}, {keepTextBackup:false,fontMap:{}},{onCommitted:(_,frames)=>committed=frames});
 const roots=api.currentPage.children.filter(n=>n!==existing);
 assert.equal(roots.length,2);assert.deepEqual(roots.map(n=>n.name),expected.map(l=>l.name));assert.deepEqual(committed,roots);
 assert.deepEqual(r.frameIds,roots.map(n=>n.id));assert.equal(r.frameId,roots[0].id);assert.equal(all.find(n=>n.id===r.frameId).removed,false);
 for(const [i,f] of roots.entries()){
  const l=expected[i];assert.equal(f.width,l.width);assert.equal(f.height,l.height);assert.equal(f.clipsContent,true);
  assert.equal(f.x-roots[0].x,l.x-expected[0].x);assert.equal(f.y-roots[0].y,l.y-expected[0].y);
  assert.equal(f.children.length,l.children.length);
  assert.equal(f.children[0].x,l.children[0].x-l.x);assert.equal(f.children[0].y,l.children[0].y-l.y);
 }
 const result={file,sourceArtboards:expected.map(l=>({name:l.name,x:l.x,y:l.y,width:l.width,height:l.height})),importedArtboards:roots.map(n=>({name:n.name,x:n.x,y:n.y,width:n.width,height:n.height,clipsContent:n.clipsContent})),filenameWrapperRemoved:true,scope:'Actual PSD metadata and hierarchy through real normalizer/importer with public Plugin API mock; no live Figma rendering or pixel claim.'};
 results.push(result);console.log(JSON.stringify(result));
}
assert.equal(results.length,3);fs.writeFileSync('test-output/real-artboards-tests.json',JSON.stringify({passed:true,files:3,artboards:results.reduce((n,r)=>n+r.importedArtboards.length,0),results},null,2));
