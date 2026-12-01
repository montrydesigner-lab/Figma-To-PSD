import fs from 'node:fs';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {apiMock} from './helpers/figma-api-mock.mjs';
const require=createRequire(import.meta.url);
await build({entryPoints:['src/importer.ts','src/normalize.ts'],bundle:true,platform:'node',format:'cjs',outdir:'test-output/artboard-test'});
const {importDocument}=require('../test-output/artboard-test/importer.js'),{normalizePsd}=require('../test-output/artboard-test/normalize.js');
const options={keepTextBackup:false,fontMap:{}};
const shape=(id,x,y)=>({id,name:id,kind:'shape',x,y,width:20,height:30,visible:true,opacity:1,blendMode:'NORMAL',fills:[{type:'SOLID',color:{r:1,g:0,b:0}}]});
const board=(id,name,x,y,w,h)=>({id,name,kind:'group',x,y,width:w,height:h,visible:true,opacity:1,blendMode:'PASS_THROUGH',metadata:{artboard:{backgroundType:3}},children:[shape('content-'+id,x+10,y+20)]});
const a=board('a','主图 / 水箱版:3000 *',-200,-100,300,400),b=board('b',' 主图 B · 1440 ',600,200,100,120);
const doc={version:1,name:'Filename must not replace artboard names',width:1000,height:800,layers:[a,b],report:[]},tests=[];
{
 const {api,all,existing}=apiMock();let committed;
 const r=await importDocument(api,doc,{},options,{frameName:'filename wrapper',onCommitted:(first,frames)=>committed={first,frames}});
 const roots=api.currentPage.children.filter(n=>n!==existing);
 assert.deepEqual(roots.map(n=>n.name),[a.name,b.name]);assert.equal(roots[0].x,existing.x+existing.width+160);assert.equal(roots[1].x-roots[0].x,800);assert.equal(roots[1].y-roots[0].y,300);
 assert.deepEqual(roots.map(n=>[n.width,n.height]),[[300,400],[100,120]]);
 assert.ok(roots.every(n=>n.clipsContent));assert.deepEqual(roots[0].fills,[]);
 assert.deepEqual(roots[0].children.map(n=>[n.x,n.y]),[[10,20]]);
 assert.deepEqual(r.frameIds,roots.map(n=>n.id));assert.equal(r.frameId,roots[0].id);assert.deepEqual(r.artboards.map(n=>n.name),[a.name,b.name]);assert.equal(committed.first,roots[0]);assert.deepEqual(committed.frames,roots);
 const stage=all.find(n=>n.name==='filename wrapper');assert.equal(stage.removed,true);assert.ok(r.removedNodeIds.includes(stage.id));
 const r2=await importDocument(api,doc,{},options);const second=all.find(n=>n.id===r2.frameId);
 assert.equal(second.name,a.name,'Repeat imports preserve exact source names');assert.ok(second.x>Math.max(...roots.map(n=>n.x+n.width)));
 tests.push('Exact Unicode/punctuation/space names, negative origins, sizes, relative layout, local children, clipping, live result IDs and duplicate-import placement');
}
{
 const {api,all,existing}=apiMock();const loose=shape('Loose outside artboards',20,30);
 const r=await importDocument(api,{...doc,layers:[a,loose,b]}, {},options,{frameName:'Filename · 可编辑'});
 const roots=api.currentPage.children.filter(n=>n!==existing);assert.equal(roots.length,3);assert.deepEqual(r.artboards.map(n=>n.name),[a.name,b.name]);
 const container=roots.find(n=>n.name==='Filename · 可编辑');assert.equal(container.children.length,1);assert.equal(container.children[0].name,loose.name);
 assert.equal(all.find(n=>n.id===r.frameId).name,a.name);tests.push('Loose content remains in a file container alongside all source-named artboards');
}
{
 const {api,existing}=apiMock();const r=await importDocument(api,{...doc,layers:[shape('pixel-only',10,20)]},{},options,{frameName:'Ordinary PSD · 可编辑'});
 assert.equal(r.frameIds.length,1);assert.deepEqual(r.artboards,[]);assert.equal(api.currentPage.children.filter(n=>n!==existing)[0].name,'Ordinary PSD · 可编辑');
 tests.push('PSD without artboards retains existing file-name import behavior');
}
for(const failure of ['cancel','throw']){
 const {api,existing}=apiMock();const append=api.currentPage.appendChild;let cancelled=false;
 api.currentPage.appendChild=function(n){const promoting=n.name===a.name&&n.parent?.name==='filename wrapper';append.call(this,n);if(promoting){if(failure==='cancel')cancelled=true;else throw Error('promotion failed');}};
 await assert.rejects(importDocument(api,doc,{},options,{frameName:'filename wrapper',isCancelled:()=>cancelled}),failure==='cancel'?/取消/:/promotion failed/);
 assert.deepEqual(api.currentPage.children,[existing]);tests.push(failure==='cancel'?'Cancellation after first promotion rolls back every root':'API failure after promotion rolls back every root');
}
{
 const source={width:1000,height:800,colorMode:3,children:[{name:'Empty PS artboard',artboard:{rect:{left:200,top:30,right:900,bottom:700},backgroundType:1}},{name:'Hidden board',hidden:true,artboard:{rect:{left:0,top:0,right:100,bottom:100}}}]};
 const n=await normalizePsd(source,'file',{includeHidden:false},async()=>undefined);assert.equal(n.layers.length,1);assert.equal(n.layers[0].kind,'group');assert.equal(n.layers[0].name,'Empty PS artboard');assert.deepEqual(n.layers[0].children,[]);
 const {api,all}=apiMock();const r=await importDocument(api,n,{},options);const f=all.find(n=>n.id===r.frameId);assert.equal(f.name,'Empty PS artboard');assert.equal(f.width,700);assert.equal(f.height,670);assert.deepEqual(f.fills,[{type:'SOLID',color:{r:1,g:1,b:1}}]);
 const h=await normalizePsd(source,'file',{includeHidden:true},async()=>undefined);assert.equal(h.layers.length,2);assert.equal(h.layers[1].visible,false);
 tests.push('Empty artboards, source background and hidden-artboard option preserved');
}
fs.writeFileSync('test-output/artboards-tests.json',JSON.stringify({passed:tests.length,scope:'Synthetic PSD metadata and actual importer through a public Plugin API mock',tests},null,2));console.log(JSON.stringify({passed:tests.length,tests}));
