import fs from 'node:fs';
import {createCanvas,loadImage} from '@napi-rs/canvas';
const root='test-output/real/',file='JXU主图1.psd';
const before=await loadImage(root+file+'.before.png'),after=await loadImage(root+file+'.after.png');
const canvas=createCanvas(1260,920),c=canvas.getContext('2d');c.fillStyle='#e8e8e8';c.fillRect(0,0,1260,920);
c.fillStyle='#222';c.font='bold 23px "Microsoft YaHei"';c.fillText('旧逻辑：缺少形状（本地复现）',25,38);c.fillText('修复后：本地重建',655,38);
// The 3000×4000 large artboard starts at document x=1641 in this actual PSD.
const sx=1641*1000/4641,sw=3000*1000/4641;
c.drawImage(before,sx,0,sw,before.height,25,60,600,800);c.drawImage(after,sx,0,sw,after.height,655,60,600,800);
c.font='18px "Microsoft YaHei"';c.fillText('预览使用 Photoshop 缓存文字像素；尚未验证新版在 Figma 中的实际渲染。',25,899);
fs.writeFileSync('../release/大尺寸PSD修复对照.png',canvas.toBuffer('image/png'));
