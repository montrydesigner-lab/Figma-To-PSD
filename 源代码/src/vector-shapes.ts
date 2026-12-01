import type { Layer, VectorContent } from 'ag-psd';
import { gradientPaint, solidPaint } from './styles';

export interface ShapeGeometry {
  x: number; y: number; width: number; height: number;
  paths: VectorPath[];
}

// Path knots are already in document pixels: [incoming control, anchor, outgoing control].
// Control points alone overestimate curved bounds, which would shift/scale native vectors.
function extrema(a: number, b: number, c: number, d: number): number[] {
  const A = -a + 3*b - 3*c + d, B = 2*(a - 2*b + c), C = b-a;
  const roots: number[] = [];
  if (Math.abs(A) < 1e-12) { if (Math.abs(B) > 1e-12) roots.push(-C/B); }
  else {
    const disc = B*B - 4*A*C;
    if (disc >= 0) { const s = Math.sqrt(disc); roots.push((-B+s)/(2*A),(-B-s)/(2*A)); }
  }
  return [a,d,...roots.filter(t=>t>0&&t<1).map(t=>(1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t*t*c+t**3*d)];
}

/** Recover only representable shapes; do not silently reinterpret Boolean operations. */
export function vectorShapeGeometry(layer: Layer): ShapeGeometry | undefined {
  const mask = layer.vectorMask;
  if (!mask || mask.disable || mask.invert || mask.fillStartsWithAllPixels || !mask.paths.length) return;
  if (mask.paths.some(p => p.operation && p.operation !== 'combine')) return;
  if (mask.paths.reduce((n,p)=>n+p.knots.length,0)>100000) return;
  let left=Infinity, top=Infinity, right=-Infinity, bottom=-Infinity;
  for (const path of mask.paths) {
    if (!path.knots.length || path.knots.some(k=>k.points.length!==6||!k.points.every(Number.isFinite))) return;
    const knots=path.knots;
    for (let i=0;i<knots.length;i++) {
      const p=knots[i].points;
      left=Math.min(left,p[2]);right=Math.max(right,p[2]);top=Math.min(top,p[3]);bottom=Math.max(bottom,p[3]);
      if (i===knots.length-1&&path.open) continue;
      const q=knots[(i+1)%knots.length].points;
      const xs=extrema(p[2],p[4],q[0],q[2]), ys=extrema(p[3],p[5],q[1],q[3]);
      left=Math.min(left,...xs);right=Math.max(right,...xs);top=Math.min(top,...ys);bottom=Math.max(bottom,...ys);
    }
  }
  if (![left,top,right,bottom].every(Number.isFinite)) return;
  const paths=mask.paths.map(path=>{
    const first=path.knots[0].points;
    let data=`M ${first[2]-left} ${first[3]-top}`;
    for(let i=0;i<path.knots.length-(path.open?1:0);i++) {
      const p=path.knots[i].points,q=path.knots[(i+1)%path.knots.length].points;
      data+=` C ${p[4]-left} ${p[5]-top} ${q[0]-left} ${q[1]-top} ${q[2]-left} ${q[3]-top}`;
    }
    if(!path.open)data+=' Z';
    return {data,windingRule:path.open?'NONE' as const:path.fillRule==='even-odd'?'EVENODD' as const:'NONZERO' as const};
  });
  return {x:left,y:top,width:Math.max(.01,right-left),height:Math.max(.01,bottom-top),paths};
}

export function vectorContentPaint(content: VectorContent | undefined, width: number, height: number): Paint | undefined {
  if(content?.type==='color') return solidPaint(content.color);
  if(content?.type==='solid') return gradientPaint(content,content,width,height);
  return undefined;
}

export function needsVectorRecovery(layer: Layer): boolean {
  return Boolean((layer.vectorFill || layer.vectorStroke) && layer.vectorMask &&
    !((layer.right??0)>(layer.left??0)&&(layer.bottom??0)>(layer.top??0)));
}
