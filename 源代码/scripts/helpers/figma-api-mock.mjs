import assert from 'node:assert/strict';
export function apiMock(availableFonts) {
  let next = 0;
  const all = [], loaded = [], available = availableFonts || [
    { family: 'Noto Sans SC', style: 'Regular' }, { family: 'Noto Sans SC', style: 'Bold' },
    { family: 'Noto Sans SC', style: 'Black' }, { family: 'Inter', style: 'Regular' },
  ];
  const page = { children: [], appendChild(node) { if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1); this.children.push(node); node.parent = this; } };
  function node(type) {
    const n = { id: `mock:${++next}`, type, x: 0, y: 0, width: 100, height: 100, visible: true, opacity: 1, blendMode: 'NORMAL', effects: [], strokes: [], fills: [], isMask: false, maskType: 'ALPHA', children: [], removed: false,
      resize(w, h) { this.width = w; this.height = h; }, appendChild: page.appendChild,
      remove() { for (const c of [...this.children]) c.remove(); if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; this.removed = true; },
      findAll() { return this.children.flatMap(c => [c, ...c.findAll()]); },
      clone() { const c = node(this.type); for (const k of ['name', 'x', 'y', 'width', 'height', 'visible', 'opacity']) c[k] = this[k]; for (const ch of this.children) c.appendChild(ch.clone()); return c; },
    };
    if (type === 'TEXT' || type === 'TEXT_PATH') {
      n.fontName = { family: 'Inter', style: 'Regular' }; n.characters = ''; n.ranges = [];
      for (const method of ['FontName', 'FontSize', 'Fills', 'LetterSpacing', 'LineHeight', 'TextDecoration', 'TextCase']) n[`setRange${method}`] = (start, end, value) => n.ranges.push({ method, start, end, value });
    }
    page.appendChild(n); all.push(n); return n;
  }
  const api = { currentPage: page, listAvailableFontsAsync: async () => available.map(fontName => ({ fontName })), loadFontAsync: async f => { assert.ok(available.some(a => a.family === f.family && a.style === f.style)); loaded.push(f); }, createFrame: () => node('FRAME'), createText: () => node('TEXT'), createRectangle: () => node('RECTANGLE'), createVector: () => { const n = node('VECTOR'); n.setVectorNetworkAsync = async value => { n.vectorNetwork = value; }; return n; }, createTextPath: (vector, segment, position) => { const n = node('TEXT_PATH'); n.vectorNetwork = vector.vectorNetwork; n.textPathStartData = { segment, position }; vector.remove(); return n; } };
  const existing = node('FRAME'); existing.name = 'unrelated'; existing.x = 40; existing.y = 50;
  return { api, all, loaded, existing };
}
