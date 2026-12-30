/* 6D Engine 1.0.0-alpha.18. MIT License. No dependencies. */
(function (root) {
'use strict';
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const MATERIALS = { plastic:['#cccccc',0,.4], steel:['#8d949c',.9,.35], aluminium:['#c4c8cc',.9,.45], copper:['#b87333',.9,.3], gold:['#e0b040',1,.25], rubber:['#222222',0,.95], glass:['#bfe6ff',0,.05,.35], wood:['#8b5a2b',0,.7], ceramic:['#f0eee8',0,.2], emissive:['#ffad80',0,1,1,1] };

/* Attribute types: s string, n number, p positive, i integer 3..256, v vec3, c color, b boolean */
const attrs = spec => Object.fromEntries(spec.split(' ').map(a => a.split(':')));
const NODE = 'id:s position:v rotation:v scale:v visible:b label:s description:s explode:v draggable:b';
const MESH = NODE + ' color:c material:s opacity:n wireframe:b segments:i ';
const GEOMETRY = { loft:'sections:l points:l ring:i steps:n', surface:'x:s y:s z:s u:l v:l usteps:i vsteps:i', extrude:'points:l holes:s height:p', lathe:'points:l', mesh:'vertices:l faces:l', box:'width:p height:p depth:p size:v', sphere:'radius:p', cylinder:'radius:p height:p', cone:'radius:p height:p', torus:'radius:p tube:p', plane:'width:p depth:p', circle:'radius:p', capsule:'radius:p height:p', ring:'radius:p inner:p', pyramid:'radius:p height:p', prism:'radius:p height:p sides:i', tube:'radius:p inner:p height:p', gear:'teeth:i radius:p thickness:p hole-radius:p tooth-depth:p' };
const SCHEMA = { scene:attrs('name:s version:s background:c id:s class:s style:s grid:b axes:b selectable:b quality:s'), model:attrs('name:s version:s'), group:attrs(NODE), camera:attrs('position:v target:s fov:p projection:s'), light:attrs('type:s intensity:n color:c position:v direction:v angle:p softness:n shadow:b'), material:attrs('id:s color:c metallic:n roughness:n opacity:n emissive:n'), script:{} };
Object.assign(SCHEMA, { joint:attrs('a:s b:s'), step:attrs('id:s label:s description:s target:s'), question:attrs('id:s text:s options:s answer:s'), import:attrs('src:s as:s'), instance:attrs(NODE + ' model:s'), physics:attrs('gravity:n ground:n'), body:attrs('mount:s spin:v torque:v hinge:v axis:s target:s mass:p velocity:v bounce:n friction:n fixed:b collider:s'), spring:attrs('a:s b:s stiffness:n damping:n length:n'), repeat:attrs('count:n offset:v rotate:v'), part:attrs(NODE), parameter:attrs('id:s label:s type:s min:n max:n value:n step:n unit:s'), animation:attrs('id:s target:s property:s from:n to:n keys:s duration:s loop:b easing:s autoplay:b delay:s') });
const BOOLEANS = ['union','subtract','intersect'];
for (const k of BOOLEANS) SCHEMA[k] = attrs(NODE + ' color:c material:s opacity:n wireframe:b');
for (const k in GEOMETRY) SCHEMA[k] = attrs(MESH + GEOMETRY[k]);

SCHEMA.materials = attrs(''); SCHEMA.animations = attrs('');
SCHEMA.instance.params = 's';

class SixDError extends Error {
  constructor(code, message, file, line, column) {
    super(`6D Error ${code}\nFile: ${file}` + (line ? `\nLine: ${line}\nColumn: ${column}` : '') + `\n\n${message}`);
    this.code = code; this.line = line; this.column = column;
  }
}
function suggest(word, list) {
  const dist = (a, b) => {
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j-1] + 1, row[j] + 1, row[j-1] + (a[i-1] !== b[j-1]));
      row = next;
    }
    return row[b.length];
  };
  const best = list.map(w => [dist(word, w), w]).sort((a, b) => a[0] - b[0])[0];
  return best && best[0] <= 2 ? `\n\nDid you mean "${best[1]}"?` : '';
}
function convert(type, s) {
  if (type === 's') return s;
  if (type === 'b') return s === '' || s === 'true' ? true : s === 'false' ? false : undefined;
  if (type === 'c') return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s) ? s : undefined;
  if (!s.trim()) return;
  if (type === 'l') { const l = s.split(',').map(g => g.trim().split(/\s+/).map(Number)); return l.length <= 2000 && l.every(g => g.every(Number.isFinite)) ? l : undefined; }
  const a = s.trim().split(/\s+/).map(Number), x = a[0];
  if (a.some(v => !Number.isFinite(v))) return;
  if (type === 'v') return a.length === 3 ? a : undefined;
  if (a.length !== 1 || (type === 'p' && x <= 0) || (type === 'i' && !(Number.isInteger(x) && x >= 3 && x <= 256))) return;
  return x;
}
function parse(src, file = 'inline') {
  if (src.length > 200000) throw new SixDError('E110', 'Source is larger than 200 000 characters', file);
  let i = 0, count = 0; const ids = new Set();
  const fail = (code, msg, at = i) => { const b = src.slice(0, at).split('\n'); throw new SixDError(code, msg, file, b.length, b[b.length-1].length + 1); };
  const take = re => { re.lastIndex = i; const m = re.exec(src); if (m) i = re.lastIndex; return m; };
  const skip = () => { while (take(/\s+|<!--[\s\S]*?-->/y)); };
  const name = t => t.toLowerCase() === 'sixd-scene' ? 'scene' : t.toLowerCase();
  let root = '';
  function element(depth) {
    const at = i, open = take(/<([a-zA-Z][\w-]*)/y);
    if (!open) fail('E101', 'Expected an element');
    const tag = name(open[1]), node = { tag, attrs:{}, children:[], at };
    if (!depth) root = tag;
    if (!Object.hasOwn(SCHEMA, tag)) fail('E102', `Unknown element: ${tag}` + suggest(tag, Object.keys(SCHEMA)), at);
    if (depth > 32 || ++count > 2000) fail('E110', 'Scene is too deep or has too many elements', at);
    for (;;) {
      skip();
      if (take(/\/>/y)) { node.end = i; return node; }
      if (take(/>/y)) break;
      const pos = i, a = take(/([a-zA-Z][\w-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/y);
      if (!a) fail('E101', `Malformed attribute in <${tag}>`);
      const key = a[1].toLowerCase(), raw = a[2] ?? a[3] ?? '';
      if (!Object.hasOwn(SCHEMA[tag], key)) { if (tag === 'script') continue; fail('E103', `Unknown attribute "${key}" on <${tag}>` + suggest(key, Object.keys(SCHEMA[tag])), pos); }
      if (root === 'model' && key !== 'id' && tag !== 'script' && /\{[^{}]+\}/.test(raw)) { (node.templates ??= {})[key] = raw; continue; }
      const v = convert(SCHEMA[tag][key], raw);
      if (v === undefined) fail('E104', `Invalid value "${raw}" for "${key}"`, pos);
      node.attrs[key] = v;
      if (key === 'id' && tag !== 'scene') { if (ids.has(v)) fail('E105', `Duplicate id: ${v}`, pos); ids.add(v); }
    }
    if (tag === 'script') {
      const end = src.indexOf('</script>', i);
      if (end < 0) fail('E101', '<script> is not closed', at);
      node.line = src.slice(0, i).split('\n').length; node.code = src.slice(i, end); node.end = i = end + 9; return node;
    }
    for (;;) {
      skip();
      const close = take(/<\/([a-zA-Z][\w-]*)\s*>/y);
      if (close) { if (name(close[1]) !== tag) fail('E101', `Expected </${tag}>`); node.end = i; return node; }
      if (i >= src.length) fail('E101', `<${tag}> is not closed`, at);
      node.children.push(element(depth + 1));
    }
  }
  skip(); const tree = element(0); skip();
  if (i < src.length) fail('E101', 'Only one root element is allowed');
  if (!['scene','model','materials','animations'].includes(tree.tag)) throw new SixDError('E101', 'Root must be <scene>, <model>, <materials> or <animations>', file);
  return tree;
}

/* Geometry: everything is a lathed profile or an extruded outline. */
function lathe(p, seg, flat) {
  const pos = [], nor = [];
  const sn = p.slice(1).map((b, k) => { const dr = b[0]-p[k][0], dy = b[1]-p[k][1], l = Math.hypot(dr, dy) || 1; return [dy/l, -dr/l]; });
  const blend = (k, j) => { const a = sn[k], b = sn[j]; if (!b || a[0]*b[0] + a[1]*b[1] < .7) return a; const x = a[0]+b[0], y = a[1]+b[1], l = Math.hypot(x, y); return [x/l, y/l]; };
  sn.forEach((_, k) => {
    const a = p[k], b = p[k+1], na = blend(k, k-1), nb = blend(k, k+1);
    for (let s = 0; s < seg; s++) {
      const t0 = s/seg*TAU, t1 = (s+1)/seg*TAU;
      const v = (q, n, t) => { const u = flat ? (t0+t1)/2 : t; pos.push(q[0]*Math.cos(t), q[1], q[0]*Math.sin(t)); nor.push(n[0]*Math.cos(u), n[1], n[0]*Math.sin(u)); };
      v(a,na,t0); v(b,nb,t0); v(b,nb,t1); v(a,na,t0); v(b,nb,t1); v(a,na,t1);
    }
  });
  return { pos, nor };
}
function extrude(outer, inner, height) {
  const pos = [], nor = [], h = height/2;
  const quad = (a, b, c, d, n) => { for (const v of [a,b,c,a,c,d]) { pos.push(...v); nor.push(...n); } };
  outer.forEach((a, k) => {
    const j = (k+1) % outer.length, b = outer[j], c = inner[j], d = inner[k];
    for (const y of [h, -h]) quad([a[0],y,a[1]], [b[0],y,b[1]], [c[0],y,c[1]], [d[0],y,d[1]], [0, y < 0 ? -1 : 1, 0]);
    for (const [u, v, sign] of [[a,b,1], [d,c,-1]]) {
      const dx = v[0]-u[0], dz = v[1]-u[1], l = Math.hypot(dx, dz);
      if (l) quad([u[0],-h,u[1]], [v[0],-h,v[1]], [v[0],h,v[1]], [u[0],h,u[1]], [sign*dz/l, 0, -sign*dx/l]);
    }
  });
  return { pos, nor };
}
const bad = msg => { throw new SixDError('E104', msg, 'scene'); };
/* Ear clipping for a simple polygon without holes. */
function triangulate(p) {
  const cross2 = (a, b, c) => (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]);
  const sign = Math.sign(p.reduce((t, a, i) => { const b = p[(i+1) % p.length]; return t + a[0]*b[1] - b[0]*a[1]; }, 0));
  const left = p.map((_, i) => i), out = [];
  while (left.length > 3) {
    const at = left.findIndex((i, k) => {
      const h = left[(k+left.length-1) % left.length], j = left[(k+1) % left.length];
      return cross2(p[h], p[i], p[j])*sign > 0 && !left.some(q => q !== h && q !== i && q !== j && [[h,i],[i,j],[j,h]].every(([u,v]) => cross2(p[u], p[v], p[q])*sign >= 0));
    });
    if (at < 0) bad('extrude: the outline crosses itself or has no area');
    out.push([left[(at+left.length-1) % left.length], left[at], left[(at+1) % left.length]]); left.splice(at, 1);
  }
  out.push(left); return out;
}
function polygon(faces) {
  const pos = [], nor = [];
  for (const f of faces) for (let i = 1; i+1 < f.length; i++) {
    const [a, b, c] = [f[0], f[i], f[i+1]], n = norm(cross(b.map((v, k) => v-a[k]), c.map((v, k) => v-a[k])));
    pos.push(...a, ...b, ...c); nor.push(...n, ...n, ...n);
  }
  return { pos, nor };
}
function geometry(type, a) {
  const r = a.radius ?? 1, h = a.height ?? 2, seg = a.segments ?? 32;
  const arc = (from, to, rad, y, n, x = 0) => Array.from({length:n+1}, (_, k) => { const t = from + (to-from)*k/n; return [x + rad*Math.cos(t), y + rad*Math.sin(t)]; });
  const hollow = (ri, ht) => { if (ri >= r) throw new SixDError('E104', `${type}: inner must be smaller than radius`, 'scene'); return lathe([[ri,-ht/2],[r,-ht/2],[r,ht/2],[ri,ht/2],[ri,-ht/2]], seg); };
  switch (type) {
    case 'loft': return loft(a, seg);
    case 'surface': return surface(a);
    case 'extrude': {
      const p = a.points ?? [[-1,-1],[1,-1],[0,1]];
      if (p.length < 3 || p.length > 500 || p.some(q => q.length !== 2)) bad('extrude: give 3 to 500 points as "x z, x z, ..."');
      if (a.holes !== undefined) return holed(p, a.holes, h);
      const q = p.reduce((t, c, i) => { const d = p[(i+1) % p.length]; return t + c[0]*d[1] - d[0]*c[1]; }, 0) > 0 ? p : [...p].reverse();
      const at = y => i => [q[i][0], y, q[i][1]];
      return polygon([...triangulate(q).flatMap(t => [[...t].reverse().map(at(h/2)), t.map(at(-h/2))]), ...q.map((_, i) => { const j = (i+1) % q.length; return [at(h/2)(i), at(h/2)(j), at(-h/2)(j), at(-h/2)(i)]; })]);
    }
    case 'lathe': {
      const p = a.points ?? [[0,-1],[1,-1],[.5,0],[.8,1]];
      if (p.length < 2 || p.length > 200 || p.some(q => q.length !== 2 || q[0] < 0)) bad('lathe: give 2 to 200 points as "radius y, ..." with radius 0 or more');
      return lathe(p, seg);
    }
    case 'mesh': {
      const v = a.vertices ?? [[-1,0,-1],[1,0,-1],[0,0,1],[0,1.5,0]], f = a.faces ?? [[0,1,2],[0,1,3],[1,2,3],[2,0,3]];
      if (v.some(q => q.length !== 3) || f.some(t => t.length < 3 || t.some(i => !v[i]))) bad('mesh: vertices need 3 numbers and faces need 3 or more valid vertex indices');
      return polygon(f.map(t => t.map(i => v[i])));
    }
    case 'box': case 'plane': {
      const [w, ht, d] = a.size ?? [a.width ?? 1, type === 'plane' ? 0 : a.height ?? 1, a.depth ?? 1];
      return extrude([[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]], Array(4).fill([0,0]), ht);
    }
    case 'sphere': return lathe(arc(-Math.PI/2, Math.PI/2, r, 0, Math.ceil(seg/2)), seg);
    case 'cylinder': return lathe([[0,-h/2],[r,-h/2],[r,h/2],[0,h/2]], seg);
    case 'prism': return lathe([[0,-h/2],[r,-h/2],[r,h/2],[0,h/2]], a.sides ?? 6, true);
    case 'cone': return lathe([[0,-h/2],[r,-h/2],[0,h/2]], seg);
    case 'pyramid': return lathe([[0,-h/2],[r,-h/2],[0,h/2]], 4, true);
    case 'torus': return lathe(arc(0, TAU, a.tube ?? .25, 0, 16, r), seg);
    case 'circle': return lathe([[0,0],[r,0]], seg);
    case 'capsule': return lathe([...arc(-Math.PI/2, 0, r, -h/2, 8), ...arc(0, Math.PI/2, r, h/2, 8)], seg);
    case 'ring': return hollow(a.inner ?? r/2, 0);
    case 'tube': return hollow(a.inner ?? r*.7, h);
    case 'gear': {
      const teeth = a.teeth ?? 16, depth = a['tooth-depth'] ?? r*2.2/teeth, hole = a['hole-radius'] ?? 0;
      if (hole >= r - depth) throw new SixDError('E104', 'gear: hole-radius must be smaller than the root radius', 'scene');
      const outer = [], inner = [];
      for (let k = 0; k < teeth; k++) [0,.2,.5,.7].forEach((f, n) => {
        const t = (k+f)/teeth*TAU, q = n === 1 || n === 2 ? r : r - depth;
        outer.push([q*Math.cos(t), q*Math.sin(t)]); inner.push([hole*Math.cos(t), hole*Math.sin(t)]);
      });
      return extrude(outer, inner, a.thickness ?? .5);
    }
  }
}

/* Loft: skins a surface through a series of closed rings, with a flat cap at each end. */
function loft(a, seg) {
  const steps = a.steps ?? 6;
  if (!(Number.isInteger(steps) && steps >= 1 && steps <= 32)) bad('loft: steps must be a whole number from 1 to 32');
  let rings;
  if (a.points) {
    const p = a.points, n = a.ring;
    if (!n || p.some(q => q.length !== 3) || p.length % n || p.length / n < 2) bad('loft: points need "x y z, ..." in 2 or more rings of "ring" points each');
    rings = Array.from({length:p.length/n}, (_, i) => p.slice(i*n, i*n+n));
  } else {
    const list = a.sections ?? [[-2,.6,-.3,.2],[-1,1.4,-.5,.5],[1,1.4,-.5,.5],[2,.6,-.3,.2]];
    if (list.length < 2 || list.some(q => q.length < 4 || q.length > 5 || !(q[1] > 0) || !(q[3] > q[2]) || (q.length === 5 && !(q[4] >= 2 && q[4] <= 20))))
      bad('loft: give 2 or more sections as "x width bottom top [roundness 2 to 20], ..." with width above 0 and top above bottom');
    const sq = (v, e) => Math.sign(v) * Math.abs(v) ** (2/e);
    rings = list.map(([x, w, lo, hi, e = 2.5]) => Array.from({length:seg}, (_, k) => {
      const t = k/seg*TAU;
      return [x, (lo+hi)/2 + (hi-lo)/2*sq(Math.sin(t), e), w/2*sq(Math.cos(t), e)];
    }));
  }
  const n = rings[0].length, last = rings.length-1;
  if ((last*steps+1)*n > 20000) throw new SixDError('E110', 'loft: too detailed. Lower steps or segments.', 'scene');
  /* Catmull-Rom between rings, so the surface passes through every section. */
  const spline = (p0, p1, p2, p3, t) => p1.map((v, k) => .5*(2*v + (p2[k]-p0[k])*t + (2*p0[k]-5*v+4*p2[k]-p3[k])*t*t + (3*v-p0[k]-3*p2[k]+p3[k])*t*t*t));
  const grid = [];
  for (let i = 0; i < last; i++) for (let s = 0; s < steps; s++)
    grid.push(rings[i].map((_, j) => spline(rings[Math.max(i-1, 0)][j], rings[i][j], rings[i+1][j], rings[Math.min(i+2, last)][j], s/steps)));
  grid.push(rings[last]);
  const diff = (p, q) => p.map((v, k) => v-q[k]), end = grid.length-1;
  const normals = grid.map((r, i) => r.map((_, j) => norm(cross(diff(grid[Math.min(i+1, end)][j], grid[Math.max(i-1, 0)][j]), diff(r[(j+1)%n], r[(j+n-1)%n])))));
  const pos = [], nor = [];
  const tri = (p, q) => { for (const v of p) pos.push(...v); for (const v of q) nor.push(...v); };
  for (let i = 0; i < end; i++) for (let j = 0; j < n; j++) {
    const k = (j+1)%n;
    for (const c of [[[i,j],[i+1,j],[i+1,k]], [[i,j],[i+1,k],[i,k]]]) tri(c.map(([u,v]) => grid[u][v]), c.map(([u,v]) => normals[u][v]));
  }
  const centre = r => r[0].map((_, k) => r.reduce((t, p) => t+p[k], 0)/r.length);
  for (const [r, back] of [[grid[0], true], [grid[end], false]]) {
    const c = centre(r);
    for (let j = 0; j < n; j++) {
      const p = back ? [c, r[j], r[(j+1)%n]] : [c, r[(j+1)%n], r[j]];
      const f = norm(cross(diff(p[1], p[0]), diff(p[2], p[0])));
      tri(p, [f, f, f]);
    }
  }
  /* Point normals outward whichever way the rings were wound. */
  let volume = 0;
  for (let i = 0; i < pos.length; i += 9) { const c = cross(pos.slice(i+3, i+6), pos.slice(i+6, i+9)); volume += pos[i]*c[0] + pos[i+1]*c[1] + pos[i+2]*c[2]; }
  if (volume < 0) for (let i = 0; i < nor.length; i++) nor[i] = -nor[i];
  return { pos, nor };
}

/* Extrusion with holes. Caps are cut into vertical slabs at every vertex, so no hole bridging is needed. */
function holed(outer, text, height) {
  const holes = text.split(';').map(t => convert('l', t));
  if (holes.length > 50 || holes.some(l => !l || l.length < 3 || l.some(q => q.length !== 2)) || holes.reduce((t, l) => t + l.length, outer.length) > 600)
    bad('extrude: holes are "x z, x z, x z; x z, ..." with 3 or more points each (up to 50 holes, 600 points in total)');
  const loops = [outer, ...holes];
  const edges = loops.flatMap((l, n) => l.map((a, i) => ({ a, b:l[(i+1) % l.length], n, i })));
  const side = (a, b, c) => Math.sign((b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]));
  const on = (a, b, c) => !side(a, b, c) && [0,1].every(k => c[k] >= Math.min(a[k], b[k]) && c[k] <= Math.max(a[k], b[k]));
  const meet = (e, f) => (side(e.a,e.b,f.a)*side(e.a,e.b,f.b) < 0 && side(f.a,f.b,e.a)*side(f.a,f.b,e.b) < 0) || on(e.a,e.b,f.a) || on(e.a,e.b,f.b) || on(f.a,f.b,e.a) || on(f.a,f.b,e.b);
  for (const [k, e] of edges.entries()) for (const f of edges.slice(k+1)) {
    const size = loops[e.n].length, neighbours = e.n === f.n && ((e.i+1) % size === f.i || (f.i+1) % size === e.i);
    if (!neighbours && meet(e, f)) bad('extrude: outlines must not cross or touch');
  }
  const inside = (q, l) => l.reduce((t, a, i) => { const b = l[(i+1) % l.length]; return (a[1] > q[1]) !== (b[1] > q[1]) && q[0] < a[0] + (q[1]-a[1])/(b[1]-a[1])*(b[0]-a[0]) ? !t : t; }, false);
  if (holes.some((l, i) => !inside(l[0], outer) || holes.some((m, j) => i !== j && inside(l[0], m)))) bad('extrude: each hole must be inside the outline and outside other holes');
  const pos = [], nor = [];
  const tri = (a, b, c, n) => { pos.push(...a, ...b, ...c); nor.push(...n, ...n, ...n); };
  const xs = [...new Set(loops.flat().map(q => q[0]))].sort((a, b) => a-b);
  for (let s = 0; s+1 < xs.length; s++) {
    const x0 = xs[s], x1 = xs[s+1], mid = (x0+x1)/2;
    const zAt = (e, x) => e.a[1] + (x-e.a[0])/(e.b[0]-e.a[0])*(e.b[1]-e.a[1]);
    const cut = edges.filter(e => (e.a[0] < mid) !== (e.b[0] < mid)).sort((e, f) => zAt(e, mid) - zAt(f, mid));
    for (let k = 0; k+1 < cut.length; k += 2) for (const y of [height, -height]) {
      const q = [[x0, y, zAt(cut[k], x0)], [x0, y, zAt(cut[k+1], x0)], [x1, y, zAt(cut[k+1], x1)], [x1, y, zAt(cut[k], x1)]];
      const n = [0, Math.sign(y), 0];
      tri(q[0], q[1], q[2], n); tri(q[0], q[2], q[3], n);
    }
  }
  loops.forEach((l, n) => {
    const area = l.reduce((t, a, i) => { const b = l[(i+1) % l.length]; return t + a[0]*b[1] - b[0]*a[1]; }, 0);
    const ring = (area > 0) === (n === 0) ? l : [...l].reverse();
    ring.forEach((a, i) => {
      const b = ring[(i+1) % ring.length], dx = b[0]-a[0], dz = b[1]-a[1], len = Math.hypot(dx, dz), out = [dz/len, 0, -dx/len];
      tri([a[0],-height,a[1]], [b[0],-height,b[1]], [b[0],height,b[1]], out);
      tri([a[0],-height,a[1]], [b[0],height,b[1]], [a[0],height,a[1]], out);
    });
  });
  return { pos, nor };
}

/* Safe maths expressions in u and v. Parsed into closures, never eval. Angles are in degrees. */
function formula(text) {
  const toks = text.match(/\d+(\.\d+)?|[A-Za-z]+|\S/g) ?? []; let p = 0, depth = 0;
  const FN = { sin:d => Math.sin(d*RAD), cos:d => Math.cos(d*RAD), tan:d => Math.tan(d*RAD), sqrt:Math.sqrt, abs:Math.abs, min:Math.min, max:Math.max, pow:Math.pow, exp:Math.exp, floor:Math.floor };
  const fail = () => bad(`surface: cannot read the formula "${text.slice(0, 80)}"`);
  const eat = t => toks[p] === t && !!++p, need = t => eat(t) || fail();
  const sum = () => { let f = product(); for (;;) { const a = f; if (eat('+')) { const b = product(); f = (u, v) => a(u,v) + b(u,v); } else if (eat('-')) { const b = product(); f = (u, v) => a(u,v) - b(u,v); } else return f; } };
  const product = () => { let f = unary(); for (;;) { const a = f; if (eat('*')) { const b = unary(); f = (u, v) => a(u,v) * b(u,v); } else if (eat('/')) { const b = unary(); f = (u, v) => a(u,v) / b(u,v); } else return f; } };
  const unary = () => { if (++depth > 100) fail(); const neg = eat('-'), f = neg ? unary() : atom(); depth--; return neg ? (u, v) => -f(u,v) : f; };
  const atom = () => {
    const t = toks[p++];
    if (/^\d/.test(t ?? '')) { const n = Number(t); return () => n; }
    if (t === '(') { const f = sum(); need(')'); return f; }
    if (t === 'u') return u => u;
    if (t === 'v') return (u, v) => v;
    if (t === 'pi') return () => Math.PI;
    if (!Object.hasOwn(FN, t ?? '')) fail();
    need('('); const args = [sum()]; while (eat(',')) args.push(sum()); need(')');
    if (args.length !== FN[t].length && !(t === 'min' || t === 'max')) fail();
    return (u, v) => FN[t](...args.map(a => a(u,v)));
  };
  if (text.length > 500) fail();
  const f = sum(); if (p < toks.length) fail();
  return f;
}
function surface(a) {
  const range = r => { if (r && (r.length !== 1 || r[0].length !== 2)) bad('surface: u and v are "from to"'); return r ? r[0] : [-1, 1]; };
  const [u0, u1] = range(a.u), [v0, v1] = range(a.v), nu = a.usteps ?? 32, nv = a.vsteps ?? 32;
  const fs = [a.x ?? 'u', a.y ?? '0', a.z ?? 'v'].map(formula);
  const at = (u, v) => fs.map(f => { const n = f(u, v); if (!Number.isFinite(n)) bad('surface: a formula gave a value that is not a finite number'); return n; });
  const du = (u1-u0)/nu, dv = (v1-v0)/nv;
  const point = (i, j) => { const u = u0+du*i, v = v0+dv*j, e = 1e-4;
    const diff = (p, q) => p.map((c, k) => c-q[k]);
    /* Sample slightly inside the range for normals, so poles do not collapse to zero. */
    const cu = Math.min(Math.max(u, u0 + du*.01), u1 - du*.01), cv = Math.min(Math.max(v, v0 + dv*.01), v1 - dv*.01);
    return [at(u, v), norm(cross(diff(at(cu, cv+e), at(cu, cv-e)), diff(at(cu+e, cv), at(cu-e, cv))))]; };
  const grid = Array.from({length:nu+1}, (_, i) => Array.from({length:nv+1}, (_, j) => point(i, j)));
  const pos = [], nor = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++)
    for (const [s, t] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]]) { pos.push(...grid[s][t][0]); nor.push(...grid[s][t][1]); }
  return { pos, nor };
}

/* Booleans (CSG) with BSP trees. A polygon is a list of [x,y,z,nx,ny,nz] vertices. Loops use explicit stacks. */
const EPS = 1e-5;
function plane(v) {
  const [a, b, c] = v, n = cross([0,1,2].map(k => b[k]-a[k]), [0,1,2].map(k => c[k]-a[k])), l = Math.hypot(...n);
  return l < 1e-10 ? null : { n:n.map(x => x/l), w:(n[0]*a[0] + n[1]*a[1] + n[2]*a[2])/l };
}
function split(pl, poly, cf, cb, front, back) {
  const d = poly.v.map(p => pl.n[0]*p[0] + pl.n[1]*p[1] + pl.n[2]*p[2] - pl.w), type = d.reduce((t, x) => t | (x > EPS ? 1 : x < -EPS ? 2 : 0), 0);
  if (!type) (pl.n[0]*poly.pl.n[0] + pl.n[1]*poly.pl.n[1] + pl.n[2]*poly.pl.n[2] > 0 ? cf : cb).push(poly);
  else if (type === 1) front.push(poly);
  else if (type === 2) back.push(poly);
  else {
    const f = [], b = [];
    poly.v.forEach((p, i) => {
      const j = (i+1) % poly.v.length, q = poly.v[j];
      if (d[i] >= -EPS) f.push(p);
      if (d[i] <= EPS) b.push(p);
      if ((d[i] > EPS && d[j] < -EPS) || (d[i] < -EPS && d[j] > EPS)) { const t = d[i]/(d[i]-d[j]), m = p.map((x, k) => x + (q[k]-x)*t); f.push(m); b.push(m); }
    });
    if (f.length > 2) front.push({ v:f, pl:poly.pl });
    if (b.length > 2) back.push({ v:b, pl:poly.pl });
  }
}
function bsp(list, tree = { polys:[] }) {
  const todo = [[tree, list]]; let work = 0;
  while (todo.length) {
    const [node, polys] = todo.pop();
    if (!polys.length) continue;
    if ((work += polys.length) > 3e6) throw new SixDError('E110', 'Boolean is too detailed. Lower segments or steps.', 'scene');
    node.pl ??= polys[polys.length >> 1].pl;
    const f = [], b = [];
    for (const p of polys) split(node.pl, p, node.polys, node.polys, f, b);
    if (f.length) todo.push([node.front ??= { polys:[] }, f]);
    if (b.length) todo.push([node.back ??= { polys:[] }, b]);
  }
  return tree;
}
const walkTree = (tree, fn) => { const todo = [tree]; while (todo.length) { const n = todo.pop(); fn(n); if (n.front) todo.push(n.front); if (n.back) todo.push(n.back); } };
const allPolys = tree => { const out = []; walkTree(tree, n => { for (const p of n.polys) out.push(p); }); return out; };
const flip = p => ({ v:[...p.v].reverse().map(q => [q[0], q[1], q[2], -q[3], -q[4], -q[5]]), pl:{ n:p.pl.n.map(x => -x), w:-p.pl.w } });
const invert = tree => walkTree(tree, n => { n.polys = n.polys.map(flip); if (n.pl) n.pl = { n:n.pl.n.map(x => -x), w:-n.pl.w }; [n.front, n.back] = [n.back, n.front]; });
function clip(tree, list) {
  const out = [], todo = [[tree, list]];
  while (todo.length) {
    const [node, polys] = todo.pop();
    if (!node.pl) { for (const p of polys) out.push(p); continue; }
    const f = [], b = [];
    for (const p of polys) split(node.pl, p, f, b, f, b);
    if (node.front) todo.push([node.front, f]); else for (const p of f) out.push(p);
    if (node.back) todo.push([node.back, b]);
  }
  return out;
}
const clipTo = (a, b) => walkTree(a, n => { n.polys = clip(b, n.polys); });
function csg(op, x, y) {
  const a = bsp(x), b = bsp(y);
  if (op === 'union') { clipTo(a, b); clipTo(b, a); invert(b); clipTo(b, a); invert(b); bsp(allPolys(b), a); }
  else if (op === 'subtract') { invert(a); clipTo(a, b); clipTo(b, a); invert(b); clipTo(b, a); invert(b); bsp(allPolys(b), a); invert(a); }
  else { invert(a); clipTo(b, a); invert(b); clipTo(a, b); clipTo(b, a); bsp(allPolys(b), a); invert(a); }
  return allPolys(a);
}
/* Turns a mesh into outward-wound polygons in the space of the boolean element. */
function solid(mesh, top) {
  const n = mesh.node;
  if (['plane','circle','ring','surface'].includes(n.type)) bad(`booleans need closed solids, not <${n.type}>`);
  let m = transform();
  for (let x = n; x && x !== top; x = x.parent) m = mul(transform(x.pos, x.rot, x.scl), m);
  const c = [m.slice(0,3), m.slice(4,7), m.slice(8,11)], nm = [cross(c[1],c[2]), cross(c[2],c[0]), cross(c[0],c[1])];
  const sign = Math.sign(c[0][0]*nm[0][0] + c[0][1]*nm[0][1] + c[0][2]*nm[0][2]) || 1, { pos, nor } = mesh.data, out = [];
  let volume = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const v = [0,3,6].map(o => { const k = i+o; return [...[0,1,2].map(r => m[r]*pos[k] + m[4+r]*pos[k+1] + m[8+r]*pos[k+2] + m[12+r]), ...norm([0,1,2].map(r => sign*(nm[0][r]*nor[k] + nm[1][r]*nor[k+1] + nm[2][r]*nor[k+2])))]; });
    let pl = plane(v);
    if (!pl) continue;
    if (pl.n.reduce((t, x, r) => t + x*(v[0][3+r] + v[1][3+r] + v[2][3+r]), 0) < 0) { v.reverse(); pl = plane(v); }
    out.push({ v, pl }); volume += pl.w * Math.hypot(...cross([0,1,2].map(r => v[1][r]-v[0][r]), [0,1,2].map(r => v[2][r]-v[0][r])));
  }
  return volume < 0 ? out.map(flip) : out;
}
function combine(op, operands, top) {
  let size = 0;
  const solids = operands.map(list => list.map(m => solid(m, top)).reduce((a, b) => { size += b.length; if (size > 8000) throw new SixDError('E110', 'Boolean is too detailed. Lower segments or steps.', 'scene'); return a.length ? csg('union', a, b) : b; }, []));
  const pos = [], nor = [];
  for (const p of solids.reduce((a, b) => csg(op, a, b)))
    for (let i = 1; i+1 < p.v.length; i++) for (const q of [p.v[0], p.v[i], p.v[i+1]]) { pos.push(q[0], q[1], q[2]); nor.push(q[3], q[4], q[5]); }
  return { pos, nor };
}

/* Column-major matrices. Local transform is T * Rz * Ry * Rx * S. */
function mul(a, b) { const o = []; for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3]; return o; }
function transform(p = [0,0,0], rot = [0,0,0], s = [1,1,1]) {
  const [x,y,z] = rot.map(d => d*RAD), cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  return [cz*cy*s[0], sz*cy*s[0], -sy*s[0], 0,
    (cz*sy*sx - sz*cx)*s[1], (sz*sy*sx + cz*cx)*s[1], cy*sx*s[1], 0,
    (cz*sy*cx + sz*sx)*s[2], (sz*sy*cx - cz*sx)*s[2], cy*cx*s[2], 0, p[0], p[1], p[2], 1];
}
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v/l); };
const rgb = h => { if (h.length === 4) h = '#' + [...h.slice(1)].map(c => c+c).join(''); return [1,3,5].map(k => parseInt(h.slice(k, k+2), 16)/255); };

function build(tree, file = 'inline') {
  const mats = { ...MATERIALS }, meshes = [], lights = [], nodes = new Map(), anims = [], scripts = [], params = [], bodies = [], steps = [], questions = [], springs = [], joints = []; let camera = {}, physics = {};
  let total = 0;
  const defaults = tree.tag === 'model' ? parameterValues(tree) : new Map();
  (function walk(n, parent, suffix = '') {
    const own = n.templates ? fill(n, defaults) : n.attrs;
    const a = suffix && own.id ? { ...own, id:own.id + suffix } : own; let node = parent;
    if (++total > 3000) throw new SixDError('E110', 'Too many objects. Lower the repeat counts.', file);
    if (n.tag === 'repeat') {
      const count = a.count ?? 2;
      if (!(Number.isInteger(count) && count >= 1 && count <= 200)) throw new SixDError('E104', 'repeat: count must be a whole number from 1 to 200', file);
      for (let k = 0; k < count; k++) {
        const copy = { type:'group', parent, attrs:{}, pos:(a.offset ?? [0,0,0]).map(v => v*k), rot:(a.rotate ?? [0,0,0]).map(v => v*k), scl:[1,1,1], visible:true, hl:false, ex:0 };
        nodes.set(Symbol(), copy); n.children.forEach(c => walk(c, copy, `${suffix}.${k}`));
      }
      return;
    }
    if (n.tag === 'camera') camera = a;
    else if (n.tag === 'light') lights.push(a);
    else if (n.tag === 'script') scripts.push(n);
    else if (n.tag === 'physics') physics = a;
    else if (n.tag === 'body') bodies.push(a);
    else if (n.tag === 'step') steps.push({ label:a.label ?? `Step ${steps.length + 1}`, description:a.description ?? '', target:a.target });
    else if (n.tag === 'question') {
      const options = (a.options ?? '').split('|').map(s => s.trim()).filter(Boolean);
      if (!a.text || options.length < 2 || !options.includes(a.answer)) throw new SixDError('E104', 'A question needs text, two or more options split by |, and an answer that is one of them', file);
      questions.push({ text:a.text, options, answer:a.answer });
    }
    else if (n.tag === 'joint') joints.push(a);
    else if (n.tag === 'spring') springs.push(a);
    else if (n.tag === 'animation') anims.push(a);
    else if (n.tag === 'parameter') params.push({ id:a.id, label:a.label ?? a.id, min:a.min ?? 0, max:a.max ?? 100, value:a.value ?? a.min ?? 0, step:a.step ?? 1, unit:a.unit ?? '' });
    else if (n.tag === 'material') mats[a.id] = [a.color ?? '#cccccc', a.metallic ?? 0, a.roughness ?? .5, a.opacity ?? 1, a.emissive ?? 0];
    else if (n.tag === 'group' || n.tag === 'part' || GEOMETRY[n.tag] || BOOLEANS.includes(n.tag)) {
      node = { type:n.tag, id:a.id, parent, attrs:a, pos:[...a.position ?? [0,0,0]], rot:[...a.rotation ?? [0,0,0]], scl:[...a.scale ?? [1,1,1]], visible:a.visible !== false, color:a.color, mat:a.material, hl:false, part:n.tag === 'part', ex:0 };
      if (a.id || n.tag === 'part') nodes.set(a.id ?? Symbol(), node);
      if (GEOMETRY[n.tag]) meshes.push({ node, data:geometry(n.tag, a), wire:!!a.wireframe, opacity:a.opacity });
    }
    if (BOOLEANS.includes(n.tag)) {
      const operands = n.children.map(c => { const s = meshes.length; walk(c, node, suffix); return meshes.splice(s); }).filter(l => l.length);
      if (!operands.length) throw new SixDError('E104', `${n.tag}: put at least one solid shape inside`, file);
      const first = operands[0][0].node;
      node.color ??= node.mat ? undefined : first.color; node.mat ??= first.mat;
      meshes.push({ node, data:combine(n.tag, operands, node), wire:!!a.wireframe, opacity:a.opacity });
      /* The shapes inside are used up, so their ids no longer exist. */
      for (const [key, v] of nodes) if (v !== node && within(v, x => x === node)) nodes.delete(key);
      return;
    }
    n.children.forEach(c => walk(c, node, suffix));
  })(tree, null);
  for (const m of meshes) if (!Object.hasOwn(mats, m.node.mat ?? 'plastic')) throw new SixDError('E106', `Unknown material: ${m.node.mat}`, file);
  let target = [0,0,0];
  if (camera.target) {
    target = nodes.has(camera.target) ? worldOf(nodes.get(camera.target)).slice(12, 15) : convert('v', camera.target);
    if (!target) throw new SixDError('E107', `Camera target not found: ${camera.target}`, file);
  }
  return { meshes, lights, camera, target, mats, nodes, anims, scripts, params, bodies, steps, questions, springs, joints, physics, file, settings:tree.attrs, background:tree.attrs.background ?? '#1E1E1E' };
}
const worldOf = n => n ? mul(worldOf(n.parent), transform(n.pos.map((v, i) => v + n.ex*(n.attrs.explode?.[i] ?? 0)), n.rot, n.scl)) : transform();
const within = (n, test) => !!n && (test(n) || within(n.parent, test));

/* Import paths. A source that starts with "../" must keep those leading segments, which URL() would drop. */
function joinPath(from, src) {
  if (!from.startsWith('../') || /^([a-z][\w+.-]*:|\/)/i.test(src)) return new URL(src, new URL(from, 'http://x/')).href.replace('http://x/', '');
  const out = from.split('/').slice(0, -1);
  for (const part of src.split('/')) {
    if (part === '..' && out.length && out[out.length-1] !== '..') out.pop();
    else if (part && part !== '.') out.push(part);
  }
  return out.join('/');
}

/* Model parameters: replaces {expressions} using the model's numeric <parameter> values. */
function parameterValues(model, text) {
  const values = new Map(model.children.filter(c => c.tag === 'parameter').map(c => [c.attrs.id, c.attrs.value ?? c.attrs.min ?? 0]));
  for (const pair of (text ?? '').split(',').map(s => s.trim()).filter(Boolean)) {
    const [id, value, extra] = pair.split(/\s+/);
    if (!values.has(id) || extra !== undefined || !Number.isFinite(Number(value))) throw new SixDError('E104', `Invalid model parameter: ${pair}`, 'model');
    values.set(id, Number(value));
  }
  return values;
}
function fill(node, values, used) {
  if (!node.templates) return { ...node.attrs };
  const attrs = { ...node.attrs };
  for (const [key, raw] of Object.entries(node.templates)) {
    const text = raw.replace(/\{([^{}]+)\}/g, (_, expr) => {
      const filled = expr.replace(/[A-Za-z_]\w*/g, word => { if (!values.has(word)) return word; used?.add(word); return `(${+values.get(word).toFixed(6)})`; });
      return String(+formula(filled)().toFixed(6));
    });
    const value = convert(SCHEMA[node.tag][key], text);
    if (value === undefined) throw new SixDError('E104', `Invalid value "${raw}" for "${key}"`, 'model');
    attrs[key] = value;
  }
  return attrs;
}

/* A .6dp project is one JSON file holding every source file and the name of the main one. */
function packProject(files, main) {
  if (!Object.hasOwn(files, main)) throw new SixDError('E107', `Main file not in project: ${main}`, main);
  return JSON.stringify({ format:'6dp', version:1, main, files }, null, 1);
}
function openProject(text) {
  let p; try { p = JSON.parse(text); } catch { p = null; }
  if (p?.format !== '6dp' || p.version !== 1 || !p.files || !Object.hasOwn(p.files, p.main) || Object.values(p.files).some(s => typeof s !== 'string'))
    throw new SixDError('E104', 'Not a valid .6dp project', 'project');
  return { main:p.main, read:async path => { if (!Object.hasOwn(p.files, path)) throw new SixDError('E109', 'File is not in the project', path); return p.files[path]; } };
}
/* Wavefront OBJ of the visible shapes, as currently posed. */
/* World bounding box of a node and its children: size in metres; with a second id, the distance between box centres. */
function measure(scene, a, b) {
  const box = id => {
    const node = scene.nodes.get(id), min = [Infinity,Infinity,Infinity], max = [-Infinity,-Infinity,-Infinity];
    if (!node) throw new SixDError('E107', `No object with id "${id}"`, scene.file);
    for (const m of scene.meshes) {
      let n = m.node; while (n && n !== node) n = n.parent;
      if (!n) continue;
      const w = worldOf(m.node), { pos } = m.data;
      for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) {
        const v = w[k]*pos[i] + w[4+k]*pos[i+1] + w[8+k]*pos[i+2] + w[12+k];
        min[k] = Math.min(min[k], v); max[k] = Math.max(max[k], v);
      }
    }
    if (min[0] === Infinity) throw new SixDError('E107', `"${id}" has no geometry to measure`, scene.file);
    return { size:max.map((v, i) => v - min[i]), center:max.map((v, i) => (v + min[i])/2) };
  };
  const first = box(a);
  if (b === undefined) return first;
  return { ...first, distance:Math.hypot(...box(b).center.map((v, i) => v - first.center[i])) };
}
function toOBJ(scene) {
  const out = ['# 6D Engine export']; let n = 1;
  scene.meshes.forEach((m, index) => {
    if (within(m.node, x => !x.visible)) return;
    const w = worldOf(m.node), { pos } = m.data;
    out.push(`o ${m.node.id ?? `${m.node.type}_${index}`}`);
    for (let i = 0; i < pos.length; i += 3) out.push('v ' + [0,1,2].map(k => +(w[k]*pos[i] + w[4+k]*pos[i+1] + w[8+k]*pos[i+2] + w[12+k]).toFixed(5)).join(' '));
    for (let i = 0; i < pos.length/3; i += 3, n += 3) out.push(`f ${n} ${n+1} ${n+2}`);
  });
  return out.join('\n') + '\n';
}

/* Imports: each instance becomes a group holding a prefixed copy of the model. */
async function resolve(tree, file, read, stack = [file], cache = new Map()) {
  const models = new Map();
  const clone = (n, p, values, used) => {
    const a = fill(n, values, used);
    if (a.id && n.tag !== 'material') a.id = `${p}.${a.id}`;
    if (n.tag === 'animation' || n.tag === 'body') a.target = `${p}.${a.target}`;
    if (n.tag === 'spring' || n.tag === 'joint') { a.a = `${p}.${a.a}`; a.b = `${p}.${a.b}`; }
    const copy = { ...n, attrs:a, templates:undefined, children:n.children.map(c => clone(c, p, values, used)) };
    if (n.tag === 'script') copy.prefix = n.prefix ? `${p}.${n.prefix}` : p;
    return copy;
  };
  async function walk(n) {
    const out = [];
    for (const c of n.children) {
      if (c.tag === 'import') {
        const path = joinPath(file, c.attrs.src);
        if (stack.includes(path)) throw new SixDError('E111', `Circular import: ${[...stack, path].join(' -> ')}`, file);
        if (!cache.has(path)) cache.set(path, read(path).then(src => resolve(parse(src, path), path, read, [...stack, path], cache)));
        const model = await cache.get(path);
        if (model.tag === 'materials' || model.tag === 'animations') { out.push(...model.children); continue; }
        if (model.tag !== 'model') throw new SixDError('E112', `${path} is not a <model>`, file);
        models.set(c.attrs.as, model);
      } else if (c.tag === 'instance') {
        const { model, params, ...attrs } = c.attrs, m = models.get(model);
        if (c.templates) throw new SixDError('E104', '<instance> attributes cannot use {parameters}', file);
        if (!m || !attrs.id) throw new SixDError('E107', m ? '<instance> needs an id' : `Unknown model: ${model} (import it first)`, file);
        const values = parameterValues(m, params), used = new Set(), children = m.children.map(k => clone(k, attrs.id, values, used));
        /* Parameters consumed by {templates} are build settings, not scene sliders. */
        out.push({ tag:'group', attrs, children:children.filter(k => !(k.tag === 'parameter' && used.has(k.attrs.id.slice(attrs.id.length+1)))) });
      } else { await walk(c); out.push(c); }
    }
    n.children = out;
    return n;
  }
  return walk(tree);
}

/* 6DL Script: compiled to closures. No eval and no access to the host page. */
function compile(code, host, firstLine) {
  const toks = []; let line = firstLine, p = 0, steps = 0, depth = 0;
  const re = /(\s+|\/\/.*)|(\d+(?:\.\d+)?)|("[^"\n]*"|'[^'\n]*')|([A-Za-z_]\w*)|(===|!==|==|!=|<=|>=|&&|\|\||\+=|-=|[-+*\/%<>=!(){}\[\],.;])|(.)/g;
  for (const m of code.matchAll(re)) {
    if (m[6]) throw new SixDError('E101', `Unexpected character ${m[6]}`, host.file, line);
    if (!m[1]) toks.push({ t:m[0], line, num:!!m[2], str:!!m[3], id:!!m[4] });
    line += m[0].split('\n').length - 1;
  }
  const err = (c, msg, l) => { throw new SixDError(c, msg, host.file, l); };
  const peek = () => toks[p]?.t, next = () => toks[p++] ?? err('E101', 'Unexpected end of script', line);
  const eat = t => peek() === t && !!++p;
  const need = t => { const k = next(); if (k.t !== t) err('E101', `Expected ${t} but found ${k.t}`, k.line); };
  const ident = () => { const k = next(); if (!k.id) err('E101', `Expected a name, found ${k.t}`, k.line); return k.t; };
  const list = end => { const a = []; while (!eat(end)) { a.push(expr()); if (peek() !== end) need(','); } return a; };
  const tick = l => { if (++steps > 100000) err('E201', 'Script ran too long (possible infinite loop)', l); };
  const scope = up => ({ v:new Map(), k:new Set(), up });
  const find = (s, n) => s && (s.v.has(n) ? s : find(s.up, n));
  const safe = v => (typeof v === 'string' && v.length > 10000 ? err('E110', 'String too long') : v);
  const OPS = [['||'], ['&&'], ['==','!=','===','!=='], ['<','>','<=','>='], ['+','-'], ['*','/','%']];
  const F = { '==':(a,b)=>a===b, '===':(a,b)=>a===b, '!=':(a,b)=>a!==b, '!==':(a,b)=>a!==b, '<':(a,b)=>a<b, '>':(a,b)=>a>b, '<=':(a,b)=>a<=b, '>=':(a,b)=>a>=b, '+':(a,b)=>safe(a+b), '-':(a,b)=>a-b, '*':(a,b)=>a*b, '/':(a,b)=>a/b, '%':(a,b)=>a%b };
  function binary(level) {
    if (level === OPS.length) return unary();
    let left = binary(level + 1);
    while (OPS[level].includes(peek())) {
      const op = next().t, a = left, b = binary(level + 1);
      left = op === '||' ? s => a(s) || b(s) : op === '&&' ? s => a(s) && b(s) : s => F[op](a(s), b(s));
    }
    return left;
  }
  const expr = () => binary(0);
  function unary() {
    if (eat('-')) { const a = unary(); return s => -a(s); }
    if (eat('!')) { const a = unary(); return s => !a(s); }
    let f = atom();
    for (;;) {
      const obj = f, l = toks[p]?.line;
      if (eat('.')) {
        const key = ident();
        f = s => host.get(obj(s), key, l);
        f.set = (s, v) => host.set(obj(s), key, v, l);
      } else if (eat('[')) {
        const i = expr(); need(']');
        const at = s => { const a = obj(s), n = i(s); if (!Array.isArray(a) || !Number.isInteger(n) || n < 0 || n > 9999) err('E203', 'Bad array index', l); return [a, n]; };
        f = s => { const [a, n] = at(s); return a[n]; };
        f.set = (s, v) => { const [a, n] = at(s); a[n] = v; };
      } else if (eat('(')) {
        const args = list(')');
        f = s => { tick(l); const fn = obj(s); if (typeof fn !== 'function') err('E203', 'Not a function', l); return fn(...args.map(a => a(s))); };
      } else return f;
    }
  }
  function atom() {
    const k = next();
    if (k.num) return () => +k.t;
    if (k.str) return () => k.t.slice(1, -1);
    if (k.t === '(') { const e = expr(); need(')'); return e; }
    if (k.t === '[') { const items = list(']'); return s => items.map(i => i(s)); }
    if (k.t === 'true' || k.t === 'false') return () => k.t === 'true';
    if (!k.id) err('E101', `Unexpected ${k.t}`, k.line);
    const f = s => { const o = find(s, k.t); return o ? o.v.get(k.t) : host.global(k.t, k.line); };
    f.set = (s, v) => { const o = find(s, k.t); if (!o || o.k.has(k.t)) err('E204', `Cannot assign to ${k.t}`, k.line); o.v.set(k.t, v); };
    return f;
  }
  function block() {
    need('{'); const body = [];
    while (!eat('}')) body.push(statement());
    return s => { const inner = scope(s); for (const st of body) st(inner); };
  }
  function statement() {
    const l = toks[p]?.line;
    if (peek() === '{') return block();
    if (eat(';')) return () => {};
    if (peek() === 'let' || peek() === 'const') {
      const fixed = next().t === 'const', name = ident(); need('='); const e = expr(); eat(';');
      return s => { s.v.set(name, e(s)); if (fixed) s.k.add(name); };
    }
    if (eat('if')) {
      need('('); const c = expr(); need(')'); const a = block(), b = eat('else') ? (peek() === 'if' ? statement() : block()) : null;
      return s => { if (c(s)) a(s); else if (b) b(s); };
    }
    if (eat('while')) { need('('); const c = expr(); need(')'); const b = block(); return s => { while (c(s)) { tick(l); b(s); } }; }
    if (eat('for')) {
      need('('); const init = statement(), c = expr(); need(';'); const step = simple(); need(')'); const b = block();
      return s => { const o = scope(s); for (init(o); c(o); step(o)) { tick(l); b(o); } };
    }
    if (eat('return')) { const e = peek() === '}' || peek() === ';' ? () => 0 : expr(); eat(';'); return s => { throw { ret:e(s) }; }; }
    if (eat('function')) {
      const name = ident(); need('('); const params = [];
      while (!eat(')')) { params.push(ident()); eat(','); }
      const body = block();
      return s => s.v.set(name, (...args) => {
        const o = scope(s); params.forEach((n, i) => o.v.set(n, args[i]));
        if (++depth > 64) err('E201', 'Too much recursion', l);
        try { body(o); return 0; } catch (e) { if (e && 'ret' in e) return e.ret; throw e; } finally { depth--; }
      });
    }
    const st = simple(); eat(';'); return st;
  }
  function simple() {
    const e = expr(), op = peek();
    if (op !== '=' && op !== '+=' && op !== '-=') return e;
    p++; const v = expr();
    if (!e.set) err('E204', 'Cannot assign to this', toks[p-1].line);
    return s => e.set(s, op === '=' ? v(s) : F[op[0]](e(s), v(s)));
  }
  const globals = scope(), handlers = [], top = [];
  while (p < toks.length) {
    if (eat('on')) {
      const event = ident(), params = []; need('(');
      while (!eat(')')) { params.push(ident()); eat(','); }
      handlers.push({ event, params, body:block() });
    } else top.push(statement());
  }
  const run = (fn, s) => { steps = 0; fn(s); };
  return {
    init() { top.forEach(st => run(st, globals)); },
    fire(event, node, args = []) {
      for (const h of handlers) {
        if (h.event !== event || h.off) continue;
        const o = scope(globals), name = h.params[0];
        if (event === 'change') { if (name !== args[0]) continue; if (h.params[1]) o.v.set(h.params[1], args[1]); }
        else if (node && name && host.nodes.has(name)) { const id = host.local?.(name) ?? name; if (!within(node, n => n.id === id)) continue; }
        else h.params.forEach((n, i) => o.v.set(n, node ?? args[i]));
        try { run(h.body, o); } catch (e) { if (!(e && 'ret' in e)) { h.off = true; host.report(e); } }
      }
    },
    has:event => handlers.some(h => h.event === event && !h.off)
  };
}

const EASE = { linear:u => u, easeIn:u => u*u, easeOut:u => u*(2-u), easeInOut:u => u*u*(3-2*u) };
function createRuntime(scene) {
  const listeners = {}, initial = new Map(), saved = scene.meshes.map(m => m.node);
  for (const n of [...scene.nodes.values(), ...saved]) initial.set(n, [[...n.pos], [...n.rot], [...n.scl], n.visible, n.color, n.mat]);
  let scripts = [], anims = new Map(), time = 0, sim = null;
  const force = (n, key, v) => { const b = sim?.body(n); if (!b) throw new SixDError('E107', `${n.id} has no physics body`, scene.file); if (b.inv) b[key] = key === 'f' ? b.f.map((x, i) => x + nums(v)[i]) : nums(v); };
  const values = new Map();
  const change = id => scripts.forEach(s => s.fire('change', null, [id, values.get(id)]));
  const report = e => { root.console.error(e.message); (listeners.error ?? []).forEach(f => f(e)); };
  const emit = (name, ...args) => {
    if (++emit.depth > 8) { emit.depth = 0; throw new SixDError('E201', 'Events are emitting each other in a loop', scene.file); }
    (listeners[name] ?? []).forEach(f => f(...args));
    scripts.forEach(s => s.fire(name, null, args)); emit.depth = Math.max(0, emit.depth - 1);
  };
  emit.depth = 0;
  const each = (node, fn) => { fn(node); for (const n of [...scene.meshes.map(m => m.node), ...scene.nodes.values()]) if (n !== node && within(n, x => x === node)) fn(n); };
  const nums = a => { if (a.some(v => !Number.isFinite(v))) throw new SixDError('E104', 'Expected numbers', scene.file); return a; };
  const api = n => ({
    applyTorque:(...v) => { const b = sim?.body(n); if (!b?.w) throw new SixDError('E107', `${n.id} cannot rotate. Give its body spin="0 0 0" first`, scene.file); const t = nums(v); b.t = b.t.map((x, i) => x + t[i]); },
    applyForce:(...v) => force(n, 'f', v), setVelocity:(...v) => force(n, 'v', v),
    move:(x,y,z) => { n.pos = nums([n.pos[0]+x, n.pos[1]+y, n.pos[2]+z]); }, rotate:(x,y,z) => { n.rot = nums([n.rot[0]+x, n.rot[1]+y, n.rot[2]+z]); },
    setPosition:(...v) => { n.pos = nums(v); }, setRotation:(...v) => { n.rot = nums(v); }, setScale:(...v) => { n.scl = nums(v); },
    show:() => { n.visible = true; }, hide:() => { n.visible = false; }, highlight:(on = true) => each(n, x => x.hl = on),
    setColor:c => { if (!convert('c', String(c))) throw new SixDError('E104', `Invalid color: ${c}`, scene.file); each(n, x => x.color = c); },
    setMaterial:m => { if (!Object.hasOwn(scene.mats, m)) throw new SixDError('E106', `Unknown material: ${m}`, scene.file); each(n, x => { x.mat = m; x.color = undefined; }); }
  });
  const PROPS = { x:['pos',0], y:['pos',1], z:['pos',2], rx:['rot',0], ry:['rot',1], rz:['rot',2] };
  const host = {
    file:scene.file, nodes:scene.nodes, report,
    global(name, line) {
      if (scene.nodes.has(name)) return scene.nodes.get(name);
      if (anims.has(name)) return anims.get(name);
      if (values.has(name)) return values.get(name);
      const math = { sin:d => Math.sin(d*RAD), cos:d => Math.cos(d*RAD), tan:d => Math.tan(d*RAD), abs:Math.abs, sqrt:Math.sqrt, min:Math.min, max:Math.max, floor:Math.floor, ceil:Math.ceil, round:Math.round, pow:Math.pow, random:Math.random, PI:Math.PI, emit, print:(...a) => root.console.log(...a) };
      if (Object.hasOwn(math, name)) return math[name];
      throw new SixDError('E202', `Unknown name: ${name}` + suggest(name, [...scene.nodes.keys()].filter(k => typeof k === 'string').concat(Object.keys(math))), scene.file, line);
    },
    get(o, key, line) {
      if (Array.isArray(o) && key === 'length') return o.length;
      if (Array.isArray(o) && key === 'push') return v => { if (o.length >= 10000) throw new SixDError('E110', 'Array too large', scene.file); return o.push(v); };
      if (o?.anim && Object.hasOwn(o, key)) return o[key];
      if (o?.pos) {
        if (Object.hasOwn(PROPS, key)) return o[PROPS[key][0]][PROPS[key][1]];
        if (key === 'visible' || key === 'id') return o[key];
        if (Object.hasOwn(api(o), key)) return api(o)[key];
        const child = scene.nodes.get(`${o.id}.${key}`) ?? anims.get(`${o.id}.${key}`); if (child) return child;
      }
      throw new SixDError('E203', `Unknown property or method: ${key}`, scene.file, line);
    },
    set(o, key, v, line) {
      if (o?.pos && Object.hasOwn(PROPS, key)) { nums([v]); o[PROPS[key][0]][PROPS[key][1]] = v; }
      else if (o?.pos && key === 'visible') o.visible = !!v;
      else throw new SixDError('E204', `Cannot set ${key}`, scene.file, line);
    }
  };
  /* A model's script sees its own instance first: its ids need no prefix, and "self" is the instance. */
  function scoped(prefix) {
    const local = name => name === 'self' ? prefix : scene.nodes.has(`${prefix}.${name}`) || anims.has(`${prefix}.${name}`) ? `${prefix}.${name}` : name;
    return { ...host, local, nodes:{ has:name => scene.nodes.has(local(name)) }, global:(name, line) => host.global(local(name), line) };
  }
  function animation(a) {
    const node = scene.nodes.get(a.target), [group, axis] = String(a.property).split('.');
    const field = { position:'pos', rotation:'rot', scale:'scl' }[group], i = { x:0, y:1, z:2 }[axis];
    const duration = parseFloat(a.duration ?? '1'), keys = a.keys ? a.keys.trim().split(/\s+/).map(k => k.split(':').map(Number)) : [[0, a.from ?? 0], [1, a.to ?? 0]];
    const ease = EASE[a.easing ?? 'linear'];
    if (!node) throw new SixDError('E107', `Animation target not found: ${a.target}`, scene.file);
    if (!field || i === undefined || !(duration > 0) || !ease || keys.some(k => k.length !== 2 || !k.every(Number.isFinite))) throw new SixDError('E104', `Invalid animation on ${a.target}`, scene.file);
    const delay = parseFloat(a.delay ?? '0');
    if (!(delay >= 0)) throw new SixDError('E104', `Invalid animation delay on ${a.target}`, scene.file);
    let t = 0, speed = 1, dir = 1, playing = a.autoplay !== false, wait = delay;
    const apply = () => {
      const u = ease(t/duration); let k = 1; while (k < keys.length-1 && u > keys[k][0]) k++;
      const [u0, v0] = keys[k-1], [u1, v1] = keys[k];
      node[field][i] = v0 + (v1-v0)*Math.max(0, Math.min(1, (u-u0)/((u1-u0) || 1)));
    };
    const self = { anim:true, id:a.id,
      play:() => { playing = true; if (!a.loop && (dir > 0 ? t >= duration : t <= 0)) t = dir > 0 ? 0 : duration; }, pause:() => { playing = false; },
      reset:() => { t = 0; dir = 1; wait = delay; apply(); }, reverse:() => { dir = -dir; playing = true; }, setSpeed:v => { speed = Math.max(0, nums([v])[0]); },
      step(dt) {
        if (!playing) return false;
        if (wait > 0) { const used = Math.min(wait, dt); wait -= used; dt -= used; if (!dt) return true; }
        t += dt*speed*dir;
        if (a.loop) t = ((t % duration) + duration) % duration;
        else if (t >= duration || t <= 0) { t = Math.max(0, Math.min(duration, t)); playing = false; apply(); emit('animationEnd', self); return false; }
        apply(); return true;
      }
    };
    return self;
  }
  function start() {
    emit.depth = 0; time = 0;
    anims = new Map(scene.anims.map((a, n) => [a.id ?? `animation${n}`, animation(a)]));
    sim = null;
    if (scene.bodies.length) {
      if (!SixD.physics) report(new SixDError('E112', 'This scene has physics bodies. Add 6d-physics.js after 6d-engine.js.', scene.file));
      else try { sim = SixD.physics(scene, node => scripts.forEach(s => s.fire('collision', node))); } catch (e) { report(new SixDError('E104', e.message, scene.file)); }
    }
    for (const p of scene.params) values.set(p.id, p.value);
    scripts = scene.scripts.map(s => compile(s.code, s.prefix ? scoped(s.prefix) : host, s.line));
    try { scripts.forEach(s => s.init()); scripts.forEach(s => s.fire('initialize')); scene.params.forEach(p => change(p.id)); } catch (e) { report(e); }
  }
  start();
  return {
    step(dt) { let busy = false; try { for (const a of anims.values()) busy = a.step(dt) || busy; if (sim) busy = sim.step(dt) || busy; scripts.forEach(s => s.fire('update', null, [dt])); } catch (e) { report(e); return false; } return busy || scripts.some(s => s.has('update')); },
    setParameter(id, v) {
      const p = scene.params.find(q => q.id === id);
      if (!p || !Number.isFinite(v)) throw new SixDError('E104', `Invalid parameter: ${id}`, scene.file);
      values.set(id, Math.max(p.min, Math.min(p.max, v)));
      try { change(id); } catch (e) { report(e); }
    },
    explode(f) { for (const n of scene.nodes.values()) n.ex = f; },
    fire(event, node) {
      let part = node; while (part && !part.part) part = part.parent;
      if (part && event === 'click') (listeners.partSelected ?? []).forEach(f => f({ id:part.id, label:part.attrs.label, description:part.attrs.description }));
      if (node && event.startsWith('drag')) (listeners[event] ?? []).forEach(f => f({ id:node.id, label:node.attrs.label }));
      if (node && event === 'click') (listeners.click ?? []).forEach(f => f({ id:node.id, label:node.attrs.label, description:node.attrs.description })); scripts.forEach(s => s.fire(event, node)); },
    has:event => scripts.some(s => s.has(event)),
    on(name, fn) { (listeners[name] ??= []).push(fn); }, emit,
    showStep(i) {
      const step = scene.steps[i], node = step?.target === undefined ? null : scene.nodes.get(step.target);
      if (!step || (step.target !== undefined && !node)) throw new SixDError('E107', `Step ${i + 1} or its target does not exist`, scene.file);
      for (const n of scene.nodes.values()) n.hl = false;
      if (node) for (const n of scene.nodes.values()) { let p = n; while (p && p !== node) p = p.parent; if (p) n.hl = true; }
      return step;
    },
    reset() { for (const [n, v] of initial) { [n.pos, n.rot, n.scl] = v.slice(0,3).map(x => [...x]); [n.visible, n.color, n.mat] = v.slice(3); n.hl = false; n.ex = 0; } start(); }
  };
}

/* Light data for the shader: 2 directional, 2 point, 2 spot. One light (directional or spot) may cast shadows. */
function packLights(list) {
  const u = { amb:[0,0,0], dl:[0,1,0,0,1,0], dc:Array(6).fill(0), pp:Array(6).fill(0), pc:Array(6).fill(0), sp:Array(6).fill(0), sd:[0,-1,0,0,-1,0], sc:Array(6).fill(0), sa:[1,1,1,1], shadow:null };
  let nd = 0, np = 0, ns = 0;
  const err = msg => { throw new SixDError('E108', msg, 'scene'); };
  for (const l of list) {
    const c = rgb(l.color ?? '#ffffff').map(v => v*(l.intensity ?? 1));
    const dir = norm(l.direction ?? (l.type === 'spot' ? [0,-1,0] : [-1,-2,-1]));
    let slot = -1, spot;
    if (l.type === 'ambient') c.forEach((v, k) => u.amb[k] += v);
    else if (l.type === 'directional' && nd < 2) { slot = nd; u.dl.splice(nd*3, 3, ...dir.map(v => -v)); u.dc.splice(nd++*3, 3, ...c); }
    else if (l.type === 'point' && np < 2) { u.pp.splice(np*3, 3, ...(l.position ?? [0,3,0])); u.pc.splice(np++*3, 3, ...c); }
    else if (l.type === 'spot' && ns < 2) {
      const angle = l.angle ?? 30, soft = l.softness ?? .2, position = l.position ?? [0,5,0];
      if (angle > 80 || !(soft >= 0 && soft <= 1)) err('A spot light needs angle up to 80 and softness from 0 to 1');
      u.sp.splice(ns*3, 3, ...position); u.sd.splice(ns*3, 3, ...dir); u.sc.splice(ns*3, 3, ...c);
      const outer = Math.cos(angle*RAD);
      u.sa.splice(ns*2, 2, outer, Math.max(Math.cos(angle*(1-soft)*RAD), outer + 1e-4));
      slot = 2 + ns++; spot = { position, angle };
    } else err(`Unsupported light or too many of one type: ${l.type}`);
    if (l.shadow && !u.shadow) { if (slot < 0) err('Only directional and spot lights can cast shadows'); u.shadow = { slot, dir, ...spot }; }
  }
  return u;
}
/* View-projection matrix of the shadow light, fitted around a sphere that holds the casting meshes. */
function lightMatrix(light, center, radius) {
  const z = light.dir.map(v => -v), x = norm(cross(Math.abs(z[1]) > .99 ? [0,0,1] : [0,1,0], z)), y = cross(z, x);
  const eye = light.position ?? center.map((v, k) => v + z[k]*radius*2);
  const d = a => -(a[0]*eye[0] + a[1]*eye[1] + a[2]*eye[2]);
  const view = [x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, d(x),d(y),d(z),1];
  const far = Math.hypot(...center.map((v, k) => v-eye[k])) + radius, n = light.position ? Math.max(.1, far/500) : radius*.5, f = Math.max(far, n+1);
  const k = light.position ? 1/Math.tan(light.angle*RAD) : 1/radius;
  const proj = light.position ? [k,0,0,0, 0,k,0,0, 0,0,(f+n)/(n-f),-1, 0,0,2*f*n/(n-f),0] : [k,0,0,0, 0,k,0,0, 0,0,-2/(f-n),0, 0,0,-(f+n)/(f-n),1];
  return mul(proj, view);
}
const DVS = 'attribute vec3 p;uniform mat4 vp,m;void main(){gl_Position=vp*m*vec4(p,1.);}';
const DFS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
void main(){vec4 e=fract(gl_FragCoord.z*vec4(1.,255.,65025.,16581375.));gl_FragColor=e-e.yzww*vec4(1./255.,1./255.,1./255.,0.);}`;
const VS = 'attribute vec3 p,n;uniform mat4 vp,m;uniform mat3 nm;varying vec3 N,W;void main(){vec4 w=m*vec4(p,1.);W=w.xyz;N=nm*n;gl_Position=vp*w;}';
const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec4 cut;varying vec3 N,W;uniform vec3 col,eye,amb,dl[2],dc[2],pp[2],pc[2];uniform float met,rough,alpha,emit;
uniform vec3 sp[2],sd[2],sc[2];uniform vec2 sa[2];uniform mat4 lvp;uniform sampler2D sm;uniform float sk;
float shadow(){vec4 q=lvp*vec4(W,1.);vec3 c=q.xyz/q.w*.5+.5;if(q.w<=0.||c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.)return 1.;float s=0.;
for(int x=-1;x<=1;x++){for(int y=-1;y<=1;y++){float d=dot(texture2D(sm,c.xy+vec2(x,y)/1024.),vec4(1.,1./255.,1./65025.,1./16581375.));s+=c.z-.004>d?0.:1.;}}return s/9.;}
vec3 lit(vec3 L,vec3 c,vec3 n,vec3 v){float d=max(dot(n,L),0.);float s=pow(max(dot(n,normalize(L+v)),0.),mix(90.,4.,rough));return c*(col*d*(1.-met*.4)+mix(vec3(1.),col,met)*s*(1.-rough));}
void main(){if(dot(W,cut.xyz)>cut.w)discard;vec3 v=normalize(eye-W),n=normalize(N);if(dot(n,v)<0.)n=-n;vec3 o=col*amb;
float lightShadow=sk<0.?1.:shadow();
for(int i=0;i<2;i++){float k=float(i);o+=lit(dl[i],dc[i],n,v)*(sk==k?lightShadow:1.)+lit(normalize(pp[i]-W),pc[i],n,v);
vec3 L=normalize(sp[i]-W);o+=lit(L,sc[i],n,v)*smoothstep(sa[i].x,sa[i].y,dot(-L,sd[i]))*(sk==k+2.?lightShadow:1.);}gl_FragColor=vec4(mix(o,col,emit),alpha);}`;
/* World-space bounding sphere of an element and everything inside it. */
function bounds(scene, node) {
  const lo = [Infinity,Infinity,Infinity], hi = [-Infinity,-Infinity,-Infinity];
  for (const m of scene.meshes) {
    if (!within(m.node, x => x === node)) continue;
    const w = worldOf(m.node), p = m.data.pos;
    for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { const v = w[k]*p[i] + w[4+k]*p[i+1] + w[8+k]*p[i+2] + w[12+k]; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }
  }
  return lo[0] > hi[0] ? null : { center:lo.map((v, k) => (v+hi[k])/2), radius:Math.hypot(...lo.map((v, k) => hi[k]-v))/2 };
}
/* Converts a world-space movement into the space of a parent with world matrix m. */
function toLocal(m, d) {
  const a = m.slice(0,3), b = m.slice(4,7), c = m.slice(8,11), dot = (p, q) => p[0]*q[0] + p[1]*q[1] + p[2]*q[2];
  const det = dot(a, cross(b, c));
  return det ? [cross(b, c), cross(c, a), cross(a, b)].map(r => dot(r, d)/det) : [0,0,0];
}
const QUALITY = { low:{ dpr:1, shadows:false }, medium:{ dpr:1.5, shadows:true }, high:{ dpr:2, shadows:true } };
const VIEWS = { front:[0,0], back:[Math.PI,0], side:[Math.PI/2,0], top:[0,1.57], isometric:[Math.PI/4,.6155] };

function view(el, scene) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl');
  if (!gl) throw new SixDError('E120', 'WebGL is not available (or too many scenes are open)', 'renderer');
  if (!el.clientHeight) el.style.height = '320px';
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y'; canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '3D scene. Drag or use arrow keys to orbit.');
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new SixDError('E120', gl.getProgramInfoLog(prog), 'renderer');
  gl.useProgram(prog); el.replaceChildren(canvas);
  const U = n => gl.getUniformLocation(prog, n), P = gl.getAttribLocation(prog, 'p'), Nn = gl.getAttribLocation(prog, 'n');
  const buffer = d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); return b; };
  const meshes = scene.meshes.map(m => {
    let { pos, nor } = m.data;
    if (m.wire) {
      const p = [], n = [];
      for (let t = 0; t < pos.length; t += 9) for (const k of [0,1,1,2,2,0]) { p.push(...pos.slice(t+k*3, t+k*3+3)); n.push(...nor.slice(t+k*3, t+k*3+3)); }
      pos = p; nor = n;
    }
    return { ...m, local:m.data.pos, pos:buffer(pos), nor:buffer(nor), size:pos.length/3 };
  }).sort((a, b) => (a.opacity ?? scene.mats[a.node.mat ?? 'plastic'][3] ?? 1) < 1 ? 1 : -1);

  const lights = packLights(scene.lights.length ? scene.lights : [{type:'ambient', intensity:.45}, {type:'directional', intensity:.8, direction:[-1,-2,-1]}]);
  let depth = null;
  if (lights.shadow) {
    const program = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, DVS], [gl.FRAGMENT_SHADER, DFS]]) { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(program, sh); }
    gl.bindAttribLocation(program, P, 'p'); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new SixDError('E120', gl.getProgramInfoLog(program), 'renderer');
    const map = gl.createTexture(), frameBuffer = gl.createFramebuffer(), z = gl.createRenderbuffer();
    gl.bindTexture(gl.TEXTURE_2D, map); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1024, 1024, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, 1024, 1024);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const casters = meshes.filter(m => !m.wire && (m.opacity ?? scene.mats[m.node.mat ?? 'plastic'][3] ?? 1) >= 1).map(m => {
      let r = 0;
      for (let i = 0; i < m.local.length; i += 3) r = Math.max(r, Math.hypot(m.local[i], m.local[i+1], m.local[i+2]));
      return { m, r };
    });
    depth = { program, frameBuffer, casters };
  }
  /* Draws the scene from the shadow light. Returns the light matrix, or null when nothing casts. */
  const drawShadow = () => {
    const shown = depth.casters.filter(c => !within(c.m.node, x => !x.visible)).map(c => {
      const w = worldOf(c.m.node), scale = Math.max(Math.hypot(w[0],w[1],w[2]), Math.hypot(w[4],w[5],w[6]), Math.hypot(w[8],w[9],w[10]));
      return { ...c, w, at:w.slice(12, 15), size:c.r*scale };
    });
    if (!shown.length) return null;
    const lo = [0,1,2].map(k => Math.min(...shown.map(c => c.at[k]-c.size))), hi = [0,1,2].map(k => Math.max(...shown.map(c => c.at[k]+c.size)));
    const vp = lightMatrix(lights.shadow, lo.map((v, k) => (v+hi[k])/2), Math.hypot(...lo.map((v, k) => hi[k]-v))/2 || 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, depth.frameBuffer); gl.useProgram(depth.program); gl.viewport(0, 0, 1024, 1024);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disableVertexAttribArray(Nn); gl.uniformMatrix4fv(gl.getUniformLocation(depth.program, 'vp'), false, vp);
    for (const c of shown) {
      gl.uniformMatrix4fv(gl.getUniformLocation(depth.program, 'm'), false, c.w);
      gl.bindBuffer(gl.ARRAY_BUFFER, c.m.pos); gl.enableVertexAttribArray(P); gl.vertexAttribPointer(P, 3, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, c.m.size);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(prog);
    return vp;
  };

  const set = scene.settings;
  if (set.quality !== undefined && !Object.hasOwn(QUALITY, set.quality)) throw new SixDError('E104', 'quality must be low, medium or high', 'scene');
  let quality = QUALITY[set.quality ?? 'medium'], showGrid = !!set.grid, showAxes = !!set.axes, selected = null;
  const lines = points => ({ buffer:buffer(points), size:points.length/3 });
  const grid = lines(Array.from({length:21}, (_, k) => k-10).flatMap(k => [k,0,-10, k,0,10, -10,0,k, 10,0,k]));
  const axes = [[1,0,0], [0,1,0], [0,0,1]].map(c => ({ ...lines([0,.002,0, c[0]*5, c[1]*5 + .002, c[2]*5]), color:c }));
  const drawLines = (line, color) => {
    gl.uniformMatrix4fv(U('m'), false, transform()); gl.uniform3fv(U('col'), color); gl.uniform1f(U('emit'), 1); gl.uniform1f(U('alpha'), 1); gl.depthMask(true);
    gl.disableVertexAttribArray(Nn); gl.vertexAttrib3f(Nn, 0, 1, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, line.buffer); gl.enableVertexAttribArray(P); gl.vertexAttribPointer(P, 3, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.LINES, 0, line.size);
  };
  const cam = scene.camera, fov = (cam.fov ?? 45)*RAD, t0 = scene.target;
  const from = (cam.position ?? [5,4,7]).map((v, k) => v - t0[k]);
  const home = { dist:Math.hypot(...from) || 8, yaw:Math.atan2(from[0], from[2]), pitch:Math.asin(norm(from)[1]), target:t0 };
  let s = { ...home }, frame = 0;
  const draw = () => {
    frame = 0;
    const dpr = Math.min(root.devicePixelRatio || 1, quality.dpr), w = canvas.clientWidth*dpr|0, h = canvas.clientHeight*dpr|0;
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const z = [Math.cos(s.pitch)*Math.sin(s.yaw), Math.sin(s.pitch), Math.cos(s.pitch)*Math.cos(s.yaw)];
    const eye = z.map((v, k) => s.target[k] + v*s.dist), x = norm(cross([0,1,0], z)), y = cross(z, x), d = a => -(a[0]*eye[0] + a[1]*eye[1] + a[2]*eye[2]);
    const V = [x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, d(x),d(y),d(z),1];
    const n = .1, f = 1000, k = 1/Math.tan(fov/2), hh = s.dist*Math.tan(fov/2), asp = w/h;
    const Pm = cam.projection === 'orthographic' ? [1/(hh*asp),0,0,0, 0,1/hh,0,0, 0,0,-2/(f-n),0, 0,0,-(f+n)/(f-n),1] : [k/asp,0,0,0, 0,k,0,0, 0,0,(f+n)/(n-f),-1, 0,0,2*f*n/(n-f),0];
    const lvp = depth && quality.shadows && drawShadow();
    gl.uniform1f(U('sk'), lvp ? lights.shadow.slot : -1); if (lvp) gl.uniformMatrix4fv(U('lvp'), false, lvp);
    gl.uniform3fv(U('sp[0]'), lights.sp); gl.uniform3fv(U('sd[0]'), lights.sd); gl.uniform3fv(U('sc[0]'), lights.sc); gl.uniform2fv(U('sa[0]'), lights.sa);
    gl.viewport(0, 0, w, h); gl.clearColor(...rgb(scene.background), 1); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix4fv(U('vp'), false, mul(Pm, V)); gl.uniform4fv(U('cut'), cut); gl.uniform3fv(U('eye'), eye); gl.uniform3fv(U('amb'), lights.amb);
    gl.uniform3fv(U('dl[0]'), lights.dl); gl.uniform3fv(U('dc[0]'), lights.dc); gl.uniform3fv(U('pp[0]'), lights.pp); gl.uniform3fv(U('pc[0]'), lights.pc);
    if (showGrid) drawLines(grid, [.35,.35,.35]);
    if (showAxes) axes.forEach(a => drawLines(a, a.color));
    for (const m of meshes) {
      if (within(m.node, x => !x.visible)) continue;
      const [mc, met, rough, mo = 1, em = 0] = scene.mats[m.node.mat ?? 'plastic'], alpha = m.opacity ?? mo;
      const world = worldOf(m.node), c = [world.slice(0,3), world.slice(4,7), world.slice(8,11)];
      gl.depthMask(alpha >= 1);
      gl.uniformMatrix4fv(U('m'), false, world); gl.uniformMatrix3fv(U('nm'), false, [...cross(c[1],c[2]), ...cross(c[2],c[0]), ...cross(c[0],c[1])]); gl.uniform3fv(U('col'), rgb(m.node.color ?? mc));
      gl.uniform1f(U('met'), met); gl.uniform1f(U('rough'), rough); gl.uniform1f(U('alpha'), alpha); gl.uniform1f(U('emit'), m.node.hl || within(m.node, x => x === selected) ? Math.max(em, .5) : em);
      for (const [loc, b] of [[P, m.pos], [Nn, m.nor]]) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0); }
      gl.drawArrays(m.wire ? gl.LINES : gl.TRIANGLES, 0, m.size);
    }
  };
  let cut = [0,0,0,1];
  const render = () => { frame = frame || requestAnimationFrame(draw); };
  const orbit = (x, y) => { s.yaw += x; s.pitch = Math.max(-1.57, Math.min(1.57, s.pitch + y)); render(); };
  const zoom = f => { s.dist = Math.max(.5, Math.min(500, s.dist*f)); render(); };
  const runtime = createRuntime(scene);
  let loop = 0, last = 0, playing = true, onScreen = true;
  const animate = now => {
    loop = 0;
    const busy = runtime.step(Math.min(.1, (now - (last || now))/1000)); last = now; draw();
    if (busy) wake(); else last = 0;
  };
  const wake = () => { if (playing && onScreen && !loop) loop = requestAnimationFrame(animate); };
  const seen = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; last = 0; wake(); }); seen.observe(canvas);
  const pick = e => {
    const r = canvas.getBoundingClientRect(), k = Math.tan(fov/2), nx = ((e.clientX-r.left)/r.width*2-1)*k*r.width/r.height, ny = (1-(e.clientY-r.top)/r.height*2)*k;
    const z = [Math.cos(s.pitch)*Math.sin(s.yaw), Math.sin(s.pitch), Math.cos(s.pitch)*Math.cos(s.yaw)], x = norm(cross([0,1,0], z)), y = cross(z, x);
    const off = x.map((v, n) => (v*nx + y[n]*ny)), flat = cam.projection === 'orthographic';
    const o = z.map((v, n) => s.target[n] + v*s.dist + (flat ? off[n]*s.dist : 0)), d = z.map((v, n) => (flat ? 0 : off[n]) - v);
    const sub3 = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
    let best = Infinity, hit = null;
    for (const m of meshes) {
      if (within(m.node, x => !x.visible)) continue;
      const w = worldOf(m.node), pt = i => [0,1,2].map(n => w[n]*m.local[i] + w[4+n]*m.local[i+1] + w[8+n]*m.local[i+2] + w[12+n]);
      for (let i = 0; i < m.local.length; i += 9) {
        const a = pt(i), e1 = sub3(pt(i+3), a), e2 = sub3(pt(i+6), a), h = cross(d, e2), det = dot(e1, h);
        if (Math.abs(det) < 1e-9) continue;
        const q = sub3(o, a), u = dot(q, h)/det, c = cross(q, e1), v = dot(d, c)/det, t = dot(e2, c)/det;
        if (u >= 0 && v >= 0 && u+v <= 1 && t > 0 && t < best) { best = t; hit = m.node; }
      }
    }
    return hit;
  };
  const find = id => { const n = scene.nodes.get(id); if (!n) throw new SixDError('E107', `Element not found: ${id}`, scene.file); return n; };
  let picked = [];
  const select = node => { if (node === selected) return; selected = node; picked.forEach(f => f(node ? { id:node.id, label:node.attrs?.label } : null)); render(); };
  const focus = node => { const b = node && bounds(scene, node); if (!b) return; s.target = b.center; s.dist = Math.max(.5, Math.min(500, b.radius/Math.sin(fov/2)*1.1)); render(); };
  const draggable = node => { while (node && !node.attrs?.draggable) node = node.parent; return node; };
  let dragging = null, dragged = false;
  const moveDrag = (dx, dy) => {
    const k = 2*s.dist*Math.tan(fov/2)/canvas.clientHeight, right = [Math.cos(s.yaw), 0, -Math.sin(s.yaw)];
    const up = [-Math.sin(s.pitch)*Math.sin(s.yaw), Math.cos(s.pitch), -Math.sin(s.pitch)*Math.cos(s.yaw)];
    const move = toLocal(worldOf(dragging.parent), right.map((v, n) => (v*dx - up[n]*dy)*k));
    dragging.pos = dragging.pos.map((v, n) => v + move[n]);
    if (!dragged) { dragged = true; runtime.fire('dragStart', dragging); }
    runtime.fire('drag', dragging); render(); wake();
  };
  const endDrag = () => { if (dragging && dragged) runtime.fire('dragEnd', dragging); dragging = null; render(); wake(); };
  const pan = (dx, dy) => {
    const k = s.dist/canvas.clientHeight, right = [Math.cos(s.yaw), 0, -Math.sin(s.yaw)];
    s.target = s.target.map((v, n) => v - right[n]*dx*k + (n === 1 ? dy*k : 0)); render();
  };
  canvas.addEventListener('touchmove', e => { if (e.touches.length > 1 || dragging) e.preventDefault(); }, {passive:false});
  canvas.addEventListener('touchstart', e => { if (e.touches.length > 1 || (e.touches[0] && draggable(pick(e.touches[0])))) e.preventDefault(); }, {passive:false});
  const touch = (event, e) => { const node = pick(e); if (node) { runtime.fire(event, node); render(); wake(); } };
  let down = null, over = null;
  canvas.ondblclick = e => { touch('doubleClick', e); if (set.selectable) focus(pick(e)); };
  const pointers = new Map();
  canvas.onpointerdown = e => { dragged = false; dragging = pointers.size ? null : draggable(pick(e)); down = [e.clientX, e.clientY]; touch('pointerDown', e); pointers.set(e.pointerId, e); canvas.setPointerCapture(e.pointerId); canvas.focus({preventScroll:true}); };
  canvas.onpointerup = e => { pointers.delete(e.pointerId); touch('pointerUp', e); const tap = !dragged && down && !pointers.size && Math.hypot(e.clientX-down[0], e.clientY-down[1]) < 6; endDrag(); if (tap) { if (set.selectable) select(pick(e)); touch('click', e); } };
  canvas.onpointercancel = e => { pointers.delete(e.pointerId); down = null; endDrag(); };
  canvas.onpointermove = e => {
    const old = pointers.get(e.pointerId); if (!old) { if (runtime.has('hover')) { const n = pick(e); if (n !== over && (over = n)) { runtime.fire('hover', n); render(); wake(); } } return; }
    const dx = e.clientX - old.clientX, dy = e.clientY - old.clientY;
    const other = [...pointers.values()].find(p => p.pointerId !== e.pointerId);
    pointers.set(e.pointerId, e);
    if (dragging && !other) { if (dragged || Math.hypot(e.clientX-down[0], e.clientY-down[1]) >= 6) { moveDrag(dragged ? dx : e.clientX-down[0], dragged ? dy : e.clientY-down[1]); } return; }
    if (other) { endDrag(); down = null; pan(dx/2, dy/2); }
    if (other) return zoom(Math.hypot(old.clientX-other.clientX, old.clientY-other.clientY) / (Math.hypot(e.clientX-other.clientX, e.clientY-other.clientY) || 1));
    if (e.shiftKey || e.buttons === 2) {
      pan(dx, dy);
    } else orbit(-dx*.008, dy*.008);
  };
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.addEventListener('wheel', e => { if (document.activeElement !== canvas && !e.ctrlKey) return; e.preventDefault(); zoom(Math.exp(e.deltaY*.001)); }, {passive:false});
  canvas.onkeydown = e => {
    const move = {ArrowLeft:[-.1,0], ArrowRight:[.1,0], ArrowUp:[0,.1], ArrowDown:[0,-.1]}[e.key];
    if (move) { e.preventDefault(); orbit(...move); } else if (e.key === '+') zoom(.9); else if (e.key === '-') zoom(1.1); else if (e.key === 'f') focus(selected);
  };
  const observer = new ResizeObserver(render); observer.observe(canvas);
  wake();
  return {
    on:runtime.on,
    parameters:scene.params,
    setParameter(id, v) { runtime.setParameter(id, v); render(); wake(); },
    explode(f) { runtime.explode(f); render(); },
    emit(name, ...a) { runtime.emit(name, ...a); render(); wake(); },
    play() { playing = true; wake(); },
    pause() { playing = false; cancelAnimationFrame(loop); loop = 0; last = 0; },
    reset() { runtime.reset(); render(); wake(); },
    setView(n) { if (VIEWS[n]) { [s.yaw, s.pitch] = VIEWS[n]; render(); } },
    resetCamera() { s = { ...home }; render(); },
    select(id) { select(id == null ? null : find(id)); },
    onSelect(fn) { picked.push(fn); },
    focus(id) { focus(id == null ? selected : find(id)); },
    steps:scene.steps,
    questions:scene.questions.map(({ text, options }) => ({ text, options })),
    showStep(i) { const step = runtime.showStep(i); render(); return step; },
    answer(i, choice) { return scene.questions[i]?.answer === choice; },
    measure(a, b) { return measure(scene, a, b); },
    setSection(axis, offset = 0) {
      if (axis == null) cut = [0,0,0,1];
      else {
        if (!['x','y','z'].includes(axis) || !Number.isFinite(offset)) throw new SixDError('E104', 'section needs axis x, y or z and a number', 'scene');
        cut = [+(axis === 'x'), +(axis === 'y'), +(axis === 'z'), offset];
      }
      render();
    },
    setGrid(v) { showGrid = !!v; render(); },
    setAxes(v) { showAxes = !!v; render(); },
    setQuality(q) { if (!Object.hasOwn(QUALITY, q)) throw new SixDError('E104', 'quality must be low, medium or high', 'scene'); quality = QUALITY[q]; render(); },
    fullscreen() { return el.requestFullscreen?.(); },
    destroy() { playing = false; cancelAnimationFrame(loop); seen.disconnect(); cancelAnimationFrame(frame); observer.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); }
  };
}

async function load({ container, source, code, read: reader }) {
  const el = typeof container === 'string' ? document.querySelector(container) : container;
  if (!el) throw new SixDError('E107', `Container not found: ${container}`, 'load');
  let file = source ?? 'inline';
  const files = {};
  try {
    let read = reader ?? (async path => {
      const res = await fetch(path).catch(() => null);
      if (!res || !res.ok) throw new SixDError('E109', 'File could not be loaded. Check the path and serve the folder over http.', path);
      return res.text();
    });
    if (code === undefined && file.endsWith('.6dp')) { const project = openProject(await read(file)); file = project.main; read = project.read; }
    if (code === undefined) code = await read(file);
    files[file] = code;
    const scene = build(await resolve(parse(code, file), file, async path => (files[path] = await read(path))), file);
    const api = view(el, scene);
    api.export = format => {
      if (format === 'obj') return toOBJ(scene);
      if (format === '6d') return code;
      if (format === '6dp') return packProject(files, file);
      throw new SixDError('E104', 'export format must be obj, 6d or 6dp', file);
    };
    api.save = name => {
      const link = document.createElement('a'), url = URL.createObjectURL(new Blob([api.export(name.split('.').pop())], { type:'text/plain' }));
      link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    return api;
  } catch (error) {
    const pre = document.createElement('pre'); pre.textContent = error.message; pre.style.cssText = 'white-space:pre-wrap;color:#FFAD80'; el.replaceChildren(pre);
    throw error;
  }
}
const SixD = { schema:SCHEMA, version:'1.0.0-alpha.29', load, parse, build, resolve, createRuntime, SixDError, packLights, lightMatrix, bounds, toLocal, packProject, openProject, toOBJ };
if (typeof module !== 'undefined') module.exports = SixD;
root.SixD = SixD;
if (root.document) {
  const init = () => document.querySelectorAll('sixd-scene').forEach(node => {
    const code = node.outerHTML, host = document.createElement('div');
    node.style.display = 'none'; node.after(host);
    load({ container:host, code }).catch(e => console.error(e.message));
  });
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
}
})(typeof window !== 'undefined' ? window : globalThis);
