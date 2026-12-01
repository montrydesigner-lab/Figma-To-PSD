import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import ag from 'ag-psd';
import {createCanvas,ImageData,Path2D,loadImage} from '@napi-rs/canvas';
const require=createRequire(import.meta.url),{inspectFile,convertPsd}=require('../dist/pipeline.cjs');
ag.initializeCanvas(createCanvas,(w,h)=>new ImageData(w,h));
const out='test-output/real',dir=process.argv[2];fs.mkdirSync(out,{recursive:true});
const flatten=ls=>ls.flatMap(l=>[l,...flatten(l.children||[])]);
function paint(ctx,p,l) {
  if(p.type==='SOLID')return `rgba(${p.color.r*255},${p.color.g*255},${p.color.b*255},${p.opacity??1})`;
  if(p.type!=='GRADIENT_LINEAR')return '#888';
  const [[a,b,c],[d,e,f]]=p.gradientTransform,det=a*e-b*d;
  const inv=(u,v)=>({x:((e*(u-c)-b*(v-f))/det)*l.width+l.x,y:((-d*(u-c)+a*(v-f))/det)*l.height+l.y});
  const p0=inv(0,.5),p1=inv(1,.5),g=ctx.createLinearGradient(p0.x,p0.y,p1.x,p1.y);
  for(const s of p.gradientStops)g.addColorStop(s.position,`rgba(${s.color.r*255},${s.color.g*255},${s.color.b*255},${s.color.a*(p.opacity??1)})`);
  return g;
}
for(const file of fs.readdirSync(dir).filter(n=>/\.psd$/i.test(n))) {
  const bytes=fs.readFileSync(path.join(dir,file)),started=Date.now();
  const {psd,summary}=await inspectFile({name:file,size:bytes.length,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)});
  const assets=new Map();
  const doc=await convertPsd(psd,file,{includeHidden:false,includeComposite:false,rasterizeGradients:true},{onAsset:async(id,b)=>assets.set(id,b),isCancelled:()=>false});
  const flat=flatten(doc.layers),recovered=flat.filter(l=>l.vectorPaths);
  assert.ok(recovered.length>=10,file+' recovers missing vector shapes');
  assert.equal(doc.width,summary.width);assert.equal(doc.height,4000);
  assert.equal(doc.report.filter(i=>i.severity==='error').length,0);
  assert.equal(doc.report.filter(i=>i.code==='VECTOR_SHAPE_UNSUPPORTED').length,0);
  const images=new Map();for(const [id,b] of assets)images.set(id,await loadImage(Buffer.from(b)));
  const scale=1000/doc.width;
  async function render(includeRecovered) {
    const canvas=createCanvas(1000,Math.round(doc.height*scale)),ctx=canvas.getContext('2d');ctx.scale(scale,scale);
    function tiles(r,c) {for(const t of r?.tiles||[])c.drawImage(images.get(t.assetId),t.x,t.y,t.width,t.height);}
    function layer(l,c) {
      if(!l.visible)return;
      c.save();c.globalAlpha*=l.opacity;
      if(l.metadata?.artboard){c.beginPath();c.rect(l.x,l.y,l.width,l.height);c.clip();}
      let target=c,masked;
      if(l.mask){masked=createCanvas(canvas.width,canvas.height);target=masked.getContext('2d');target.scale(scale,scale);}
      if(l.children)for(const child of l.children)layer(child,target);
      else if(l.vectorPaths) {
        if(includeRecovered) {
          for(const p of l.vectorPaths) {
            const pp=new Path2D(p.data);pp.transform({a:1,b:0,c:0,d:1,e:l.x,f:l.y});
            for(const fill of [...l.fills||[]].reverse()){target.fillStyle=paint(target,fill,l);target.fill(pp,p.windingRule==='EVENODD'?'evenodd':'nonzero');}
            if(l.strokes?.length){target.strokeStyle=paint(target,l.strokes[0],l);target.lineWidth=l.strokeWeight||0;target.stroke(pp);}
          }
        }
      } else if(l.kind==='shape'&&l.fills?.length){for(const fill of [...l.fills].reverse()){target.fillStyle=paint(target,fill,l);target.fillRect(l.x,l.y,l.width,l.height);}}
      else tiles(l.raster,target);
      if(masked){target.globalCompositeOperation='destination-in';const maskCanvas=createCanvas(canvas.width,canvas.height),mc=maskCanvas.getContext('2d');mc.scale(scale,scale);tiles(l.mask,mc);target.save();target.resetTransform();target.drawImage(maskCanvas,0,0);target.restore();c.save();c.resetTransform();c.drawImage(masked,0,0);c.restore();}
      c.restore();
    }
    for(const l of doc.layers)layer(l,ctx);
    return canvas;
  }
  const before=await render(false),after=await render(true);
  fs.writeFileSync(path.join(out,file+'.before.png'),before.toBuffer('image/png'));
  fs.writeFileSync(path.join(out,file+'.after.png'),after.toBuffer('image/png'));
  const result={file,width:doc.width,height:doc.height,bits:psd.bitsPerChannel,layers:flat.length,recoveredShapes:recovered.length,recovered:recovered.map(l=>({name:l.name,x:l.x,y:l.y,width:l.width,height:l.height})),assets:assets.size,tileMax:Math.max(...flat.flatMap(l=>l.raster?.tiles.map(t=>Math.max(t.width,t.height))||[])),errors:doc.report.filter(i=>i.severity==='error'),missing:doc.report.filter(i=>['MISSING_LAYER_PIXELS','EMPTY_LAYER','VECTOR_SHAPE_UNSUPPORTED'].includes(i.code)),elapsedSeconds:(Date.now()-started)/1000,scope:'Real PSD pipeline + local Canvas reconstruction using cached Photoshop text pixels; not a live Figma render.'};
  fs.writeFileSync(path.join(out,file+'.result.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify({...result,recovered:undefined,missing:result.missing.map(i=>({name:i.layerName,code:i.code}))}));
}
