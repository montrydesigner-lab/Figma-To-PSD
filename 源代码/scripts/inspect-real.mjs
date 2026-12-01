import fs from 'node:fs';
import path from 'node:path';
import ag from 'ag-psd';
import {createCanvas, ImageData} from '@napi-rs/canvas';
ag.initializeCanvas(createCanvas, (w,h) => new ImageData(w,h));
const out = 'test-output/real'; fs.mkdirSync(out,{recursive:true});
for (const file of fs.readdirSync(process.argv[2]).filter(n=>/\.psd$/i.test(n))) {
  const bytes=fs.readFileSync(path.join(process.argv[2],file));
  const psd=ag.readPsd(bytes,{useRawData:true,useImageData:true,skipThumbnail:true,skipLinkedFilesData:true});
  const layers=[];
  function visit(list,parents=[],hidden=false) {for(const l of list||[]) {
    const off=hidden||l.hidden===true;
    layers.push({name:l.name,parents,hidden:off,id:l.id,bounds:[l.left,l.top,l.right,l.bottom],blend:l.blendMode,opacity:l.opacity,fillOpacity:l.fillOpacity,
      children:l.children?.length,clipping:l.clipping,adjustment:l.adjustment,vectorFill:l.vectorFill,vectorMask:!!l.vectorMask,
      mask:l.mask&&{...l.mask,imageData:undefined,rawData:undefined},realMask:l.realMask&&{...l.realMask,imageData:undefined,rawData:undefined},
      effects:l.effects,text:l.text&&{...l.text,engineData:undefined},placed:!!l.placedLayer});
    visit(l.children,[...parents,l.name],off);
  }} visit(psd.children);
  const summary={file,width:psd.width,height:psd.height,bits:psd.bitsPerChannel,resolution:psd.imageResources?.resolutionInfo,layers};
  fs.writeFileSync(path.join(out,file+'.json'),JSON.stringify(summary,null,2));
  console.log(JSON.stringify({file,width:psd.width,height:psd.height,bits:psd.bitsPerChannel,resolution:summary.resolution,layers:layers.length,visible:layers.filter(l=>!l.hidden).length,texts:layers.filter(l=>!l.hidden&&l.text).map(l=>({name:l.name,bounds:l.bounds,size:l.text.style?.fontSize,transform:l.text.transform,shape:l.text.shapeType,hScale:l.text.style?.horizontalScale,vScale:l.text.style?.verticalScale})),adjustments:layers.filter(l=>!l.hidden&&l.adjustment).map(l=>l.name)}));
  if(process.argv.includes('--preview')) {
    const pixels=ag.readPsd(bytes,{skipLayerImageData:true,skipLinkedFilesData:true,skipThumbnail:true,useImageData:true}).imageData;
    const rgba=Uint8ClampedArray.from(pixels.data,v=>pixels.data instanceof Uint16Array?Math.round(v/257):v);
    const canvas=createCanvas(pixels.width,pixels.height);canvas.getContext('2d').putImageData(new ImageData(rgba,pixels.width,pixels.height),0,0);
    const small=createCanvas(1000,Math.round(pixels.height*1000/pixels.width));small.getContext('2d').drawImage(canvas,0,0,small.width,small.height);
    fs.writeFileSync(path.join(out,file+'.png'),small.toBuffer('image/png'));
  }
}
