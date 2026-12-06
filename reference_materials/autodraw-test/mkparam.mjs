// Build ab.js: a copy of autoBound.js whose top-level numeric constants live in a mutable P object.
import fs from 'node:fs';
const [src, out] = process.argv.slice(2);
let s = fs.readFileSync(src, 'utf8');
const names = [];
s = s.replace(/^const ([A-Z_]+) = ([-\d.]+);/gm, (m, n, v) => { names.push([n, v]); return `P.${n} = ${v};`; });
let body = s;
for (const [n] of names) body = body.replace(new RegExp(`(?<![.\\w])${n}(?![\\w])`, 'g'), `P.${n}`);
body = body.replace(/P\.P\./g, 'P.');
body = 'export const P = {};\nexport function setParams(o) { Object.assign(P, o); }\n' + body;
body += `
export function resetField() { fieldPromise = null; }
export async function debugAt(url, sx, sy) {
  const f = await prepareAutoBound(url);
  if (notField(f, sx, sy)) return { why: 'notField' };
  const pts = traceField(f, sx, sy);
  const area = polygonArea(pts);
  const hull = convexHull(pts);
  const sol = area / polygonArea(hull);
  let why = 'ok';
  if (area < P.MIN_AREA) why = 'small'; else if (area > P.MAX_AREA) why = 'big'; else if (sol < P.MIN_SOLIDITY) why = 'ragged';
  return { why, area: Math.round(area), sol: +sol.toFixed(2), hull: hull.map(([x, y]) => [+x.toFixed(1), +y.toFixed(1)]) };
}
`;
fs.writeFileSync(out, body);
console.log(names.map(n => n.join('=')).join(' '));
