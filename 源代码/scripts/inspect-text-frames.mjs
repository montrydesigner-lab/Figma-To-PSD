import fs from 'node:fs';
import path from 'node:path';
import ag from 'ag-psd';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
await build({entryPoints:['src/text-paths.ts'],bundle:true,platform:'node',format:'cjs',outfile:'test-output/text-frame-inspector.cjs'});
const {recoverTextPaths}=require('../test-output/text-frame-inspector.cjs');
for(const name of fs.readdirSync(process.argv[2]).filter(n=>/\.psd$/i.test(n))) {
 const psd=ag.readPsd(fs.readFileSync(path.join(process.argv[2],name)),{useRawData:true,useImageData:true,skipThumbnail:true,skipLinkedFilesData:true});
 const before=new Set();function walk(ls,fn){for(const l of ls||[]){if(l.text)fn(l);walk(l.children,fn);}}walk(psd.children,l=>{if(l.text.textPath)before.add(l.id);});
 const report=recoverTextPaths(psd),texts=[];walk(psd.children,l=>{
 const t=l.text,p=t.textPath;
 texts.push({id:l.id,hidden:l.hidden,name:l.name,text:t.text,shape:t.shapeType,index:t.index,before:before.has(l.id),box:t.boxBounds,rect:[l.left,l.top,l.right,l.bottom],transform:t.transform,font:t.style?.font?.name,size:t.style?.fontSize,fontBaseline:t.style?.fontBaseline,baselineShift:t.style?.baselineShift,path:p});});
 fs.writeFileSync('test-output/'+name+'.text-frames.json',JSON.stringify({name,report,texts},null,2));
 console.log(JSON.stringify({name,report,paths:texts.filter(t=>t.path).map(({id,text,shape,index,before,path})=>({id,text:text.slice(0,30),shape,index,before,type:path.data?.type,data:path.data,points:path.bezierCurve?.controlPoints}))}));
}
