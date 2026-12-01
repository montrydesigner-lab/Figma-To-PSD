import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createCanvas,GlobalFonts} from '@napi-rs/canvas';
import {apiMock} from './helpers/figma-api-mock.mjs';
import {build} from 'esbuild';
const require=createRequire(import.meta.url);
await build({entryPoints:['src/normalize.ts'],bundle:true,platform:'node',format:'cjs',outfile:'test-output/real-text-normalize.cjs'});
await build({entryPoints:['src/importer.ts'],bundle:true,platform:'node',format:'cjs',outfile:'test-output/importer-test.cjs'});
const {normalizePsd}=require('../test-output/real-text-normalize.cjs');
const {importDocument,validateDocument}=require('../test-output/importer-test.cjs');
const {readPsd}=require('ag-psd');
const flat=ls=>ls.flatMap(l=>[l,...flat(l.children||[])]),out='test-output/real-text';fs.mkdirSync(out,{recursive:true});
const results=[];
const families=GlobalFonts.families.map(f=>f.family),fontFamily=f=>families.find(n=>n.replace(/[\s_]/g,'').toLowerCase()===f.replace(/[\s_]/g,'').toLowerCase())||f;
const measure=createCanvas(1,1).getContext('2d');
for(const name of fs.readdirSync(process.argv[2]).filter(n=>/\.psd$/i.test(n))) {
 const psd=readPsd(fs.readFileSync(path.join(process.argv[2],name)),{useRawData:true,useImageData:true,skipThumbnail:true,skipLinkedFilesData:true});
 const doc=await normalizePsd(psd,name,{includeHidden:false,includeComposite:false,rasterizeGradients:true},async()=>undefined);
 const source=flat(psd.children),layers=flat(doc.layers),texts=layers.filter(l=>l.kind==='text'),boxes=texts.filter(l=>l.text.shapeType==='box'),stars=texts.filter(l=>l.text.characters==='*');
 assert.ok(boxes.length>0);assert.ok(stars.length>0);
 for(const l of boxes)assert.equal(l.text.path,undefined,name+' area text cannot follow a boundary');
 assert.equal(texts.filter(l=>l.text.path).length,0,'These three source PSDs have no actual path text');
 const available=[{family:'Inter',style:'Regular'},...texts.flatMap(l=>[l.text,...l.text.runs||[]].map(t=>({family:t.fontFamily||'Inter',style:t.fontStyle||'Regular'})))];
 const {api,all}=apiMock(available);
 const originalCreate=api.createText;
 api.createText=()=>{
  const n=originalCreate();
  const ink=()=>{const size=n.fontSize||12;measure.font=`${/bold/i.test(n.fontName.style)?'bold ':''}${size}px "${fontFamily(n.fontName.family)}"`;const m=measure.measureText(n.characters);return {x:n.x-m.actualBoundingBoxLeft,y:n.y+size*.8-m.actualBoundingBoxAscent,width:m.actualBoundingBoxLeft+m.actualBoundingBoxRight,height:m.actualBoundingBoxAscent+m.actualBoundingBoxDescent};};
  Object.defineProperty(n,'absoluteBoundingBox',{get:()=>({x:n.x,y:n.y,width:n.width,height:n.height})});
  Object.defineProperty(n,'absoluteRenderBounds',{get:ink});return n;
 };
 api.createTextPath=()=>{throw Error('No paragraph/point text in these files may create a text path');};
 const boxOnly={...doc,layers:boxes},starOnly={...doc,layers:stars};
 await importDocument(api,boxOnly,{}, {keepTextBackup:false,fontMap:{}});
 const boxNodes=all.filter(n=>n.type==='TEXT');
 for(const [i,l] of boxes.entries()){const n=boxNodes[i];assert.equal(n.type,'TEXT');assert.equal(n.textAutoResize,'NONE');assert.equal(n.characters,l.text.characters);assert.equal(n.textAlignHorizontal,l.text.textAlignHorizontal);assert.equal(n.width,(l.text.boxBounds[2]-l.text.boxBounds[0])*Math.hypot(l.text.transform[0],l.text.transform[1]));assert.equal(n.height,(l.text.boxBounds[3]-l.text.boxBounds[1])*Math.hypot(l.text.transform[2],l.text.transform[3]));assert.equal(n.x,l.x);assert.equal(n.y,l.y);}
 const from=all.length;
 await importDocument(api,starOnly,{}, {keepTextBackup:false,fontMap:{}});
 const starNodes=all.slice(from).filter(n=>n.type==='TEXT');
 const starDetails=stars.map((l,i)=>{
  const raw=source.find(s=>String(s.id)===String(l.metadata.sourceLayerId)),t=raw.text,n=starNodes[i],scale=Math.hypot(t.transform[2],t.transform[3]);
  const expected=t.style.fontSize*t.superscriptSize*scale,old=t.style.fontSize*scale;
  assert.equal(t.style.fontBaseline,1);assert.ok(Math.abs(n.fontSize-expected)<1e-8);
  const ink=n.absoluteRenderBounds;assert.ok(Math.abs(ink.x-l.x)<1e-8);assert.ok(Math.abs(ink.y-l.y)<1e-8,'Superscript ink stays at source glyph origin');
  return {id:raw.id,oldFontSize:old,newFontSize:n.fontSize,ratio:t.superscriptSize,sourceGlyph:[l.x,l.y,l.width,l.height],measuredInk:{width:ink.width,height:ink.height}};
 });
 // Exercise the default backup wrapper under the original parent hierarchy as well.
 const targets=new Set([...boxes,...stars].map(l=>l.id));
 const prune=ls=>ls.flatMap(l=>{
  if(targets.has(l.id))return [{...l,raster:{width:l.width,height:l.height,tiles:[{assetId:'backup-'+l.id,x:l.x,y:l.y,width:l.width,height:l.height}]}}];
  const children=l.children&&prune(l.children);return children?.length?[{...l,children}]:[];
 });
 const backed={...doc,layers:prune(doc.layers)},expected=flat(backed.layers).filter(l=>l.kind==='text');
 const hashes=Object.fromEntries(expected.map(l=>['backup-'+l.id,'mock-image-hash']));
 const backupStart=all.length,resultWithBackup=await importDocument(api,backed,hashes,{keepTextBackup:true,fontMap:{}});
 const backedNodes=all.slice(backupStart).filter(n=>n.type==='TEXT'),rootFrame=all.find(n=>n.id===resultWithBackup.frameId);
 const primaryBoard=resultWithBackup.artboards.find(b=>b.frameId===rootFrame.id);
 const originX=rootFrame.x-(primaryBoard?.sourceBounds.x||0),originY=rootFrame.y-(primaryBoard?.sourceBounds.y||0);
 assert.equal(backedNodes.length,expected.length);
 for(const [i,l] of expected.entries()){
  const n=backedNodes[i],wrapper=n.parent,backup=wrapper.children.find(c=>c.name==='原始文字像素备份（隐藏）');
  assert.ok(backup);assert.equal(backup.visible,false);assert.equal(backup.locked,true);
  let x=n.x,y=n.y,p=n.parent;while(p&&p!==api.currentPage){x+=p.x||0;y+=p.y||0;p=p.parent;}x-=originX;y-=originY;
  if(l.text.characters==='*'){
   const ink=n.absoluteRenderBounds;assert.ok(Math.abs(x+ink.x-n.x-l.x)<1e-8);assert.ok(Math.abs(y+ink.y-n.y-l.y)<1e-8);
   assert.ok(Math.abs(n.fontSize-l.text.fontSize*Math.hypot(l.text.transform[2],l.text.transform[3]))<1e-8);
  }else{assert.equal(n.textAutoResize,'NONE');assert.ok(Math.abs(x-l.x)<1e-8);assert.ok(Math.abs(y-l.y)<1e-8);}
 }
 validateDocument(doc);
 const result={file:name,paragraphBoxes:boxes.map(l=>({id:l.metadata.sourceLayerId,width:l.text.boxBounds[2]-l.text.boxBounds[0],height:l.text.boxBounds[3]-l.text.boxBounds[1],characters:l.text.characters.length,type:'TEXT',path:false})),stars:starDetails,pathNodeCount:0,nestedBackupVerified:true,scope:'Actual PSD text metadata through normalization and Plugin API mock; native Canvas font metrics for star anchoring. Not live Figma rendering.'};
 results.push(result);fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
assert.equal(results.length,3);fs.writeFileSync('test-output/real-text-tests.json',JSON.stringify({passed:true,files:results.length,paragraphBoxes:results.reduce((n,r)=>n+r.paragraphBoxes.length,0),stars:results.reduce((n,r)=>n+r.stars.length,0),nestedBackupVerified:results.every(r=>r.nestedBackupVerified),results},null,2));
