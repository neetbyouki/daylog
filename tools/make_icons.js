// アプリのアイコン（土星：惑星と傾いた環）を作る：node tools/make_icons.js → final/ に出る。icons/ に写して使う（2027-01-02）
const { chromium } = require('playwright'); const fs = require('fs');
const B = '#4ea1ff', W = '#ffffff';
const mix = (a, b, t) => { const h = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)); const A = h(a), Bb = h(b); return '#' + A.map((v, i) => Math.round(v + (Bb[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const ep = (t, rx, ry, deg, cx, cy) => { const a = t * 2 * Math.PI, r = deg * Math.PI / 180; const x = rx * Math.cos(a), y = ry * Math.sin(a); return [cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)]; };
// 環を短い線に分けて、不透明な色で描く（重なってもつぶつぶにならない）
const ring = (t0, t1, color, w, g) => { const n = 90; let s = ''; for (let i = 0; i < n; i++) { const a = t0 + (t1 - t0) * i / n, b = t0 + (t1 - t0) * (i + 1) / n; const [x0, y0] = ep(a, g.rx, g.ry, g.deg, g.cx, g.cy), [x1, y1] = ep(b, g.rx, g.ry, g.deg, g.cx, g.cy); s += `<path d="M${x0.toFixed(2)} ${y0.toFixed(2)}L${x1.toFixed(2)} ${y1.toFixed(2)}" stroke="${color(i / (n - 1))}" stroke-width="${w}" stroke-linecap="${i === 0 || i === n - 1 ? 'round' : 'butt'}"/>`; } return s; };
function art(k = 1) { // k：中身の大きさ（maskable は小さく）
  const cx = 256, cy = 262, rx = 182 * k, ry = 48 * k, deg = -18, R = 96 * k, w = 20 * k;
  const ell = (stroke, sw, extra = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${deg} ${cx} ${cy})" fill="none" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;
  return `<defs>
  <radialGradient id="bg" cx="50%" cy="36%" r="78%"><stop offset="0" stop-color="#1b2030"/><stop offset="1" stop-color="#000"/></radialGradient>
  <radialGradient id="pl" cx="36%" cy="30%" r="80%"><stop offset="0" stop-color="#fff"/><stop offset=".62" stop-color="#e6eefb"/><stop offset="1" stop-color="#8fb2e6"/></radialGradient>
  <radialGradient id="rim" cx="50%" cy="50%" r="50%"><stop offset=".86" stop-color="${B}" stop-opacity="0"/><stop offset="1" stop-color="${B}" stop-opacity=".55"/></radialGradient>
  <linearGradient id="rg" gradientUnits="userSpaceOnUse" x1="${cx - rx}" y1="0" x2="${cx + rx}" y2="0"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#cfe4ff"/><stop offset="1" stop-color="${B}"/></linearGradient>
  <linearGradient id="bk" gradientUnits="userSpaceOnUse" x1="${cx - rx}" y1="0" x2="${cx + rx}" y2="0"><stop offset="0" stop-color="#4a5670"/><stop offset=".5" stop-color="#2c3650"/><stop offset="1" stop-color="#2f4f80"/></linearGradient>
  <clipPath id="lo"><rect x="-400" y="${cy}" width="1300" height="700" transform="rotate(${deg} ${cx} ${cy})"/></clipPath>
  <clipPath id="up"><rect x="-400" y="${cy - 700}" width="1300" height="700" transform="rotate(${deg} ${cx} ${cy})"/></clipPath>
  <filter id="gl" filterUnits="userSpaceOnUse" x="0" y="0" width="512" height="512"><feGaussianBlur stdDeviation="${9 * k}" result="b"/><feFlood flood-color="${B}" flood-opacity=".9"/><feComposite in2="b" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <filter id="pg" filterUnits="userSpaceOnUse" x="0" y="0" width="512" height="512"><feGaussianBlur stdDeviation="${22 * k}" result="b"/><feFlood flood-color="${B}" flood-opacity=".35"/><feComposite in2="b" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <g clip-path="url(#up)">${ell('url(#bk)', w * .8)}</g>
  <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#pl)" filter="url(#pg)"/>
  <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#rim)"/>
  <g clip-path="url(#lo)">${ell('#0b0e16', w + 12 * k)}</g>
  <g filter="url(#gl)"><g clip-path="url(#lo)">${ell('url(#rg)', w)}</g></g>`;
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 512, height: 512 } });
  const shot = async (k, size, out) => { const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">${art(k)}</svg>`; await p.setViewportSize({ width: size, height: size }); await p.setContent(`<body style="margin:0">${svg}`); await p.screenshot({ path: out }); return svg; };
  fs.mkdirSync('final', { recursive: true });
  const svg = await shot(1, 512, 'final/icon-512.png'); fs.writeFileSync('final/icon.svg', svg.replace(/ width="512" height="512"/, ''));
  await shot(1, 192, 'final/icon-192.png'); await shot(1, 180, 'final/apple-touch-icon.png'); await shot(.78, 512, 'final/maskable-512.png');
  const cell = (src, l, r = 34, sz = 150) => `<div style="text-align:center;color:#ddd;font:14px sans-serif"><img src="${src}" style="width:${sz}px;border-radius:${r}px;display:block;margin:0 auto 8px">${l}</div>`;
  fs.writeFileSync('final/sheet.html', `<body style="margin:0;background:#1c1c1e;padding:24px;display:flex;gap:30px;align-items:end;justify-content:center">
  ${cell('icon-512.png', 'スマホ・PCのアイコン', 40, 200)}${cell('maskable-512.png', 'Android（丸く切られる）', 999, 150)}
  <div style="text-align:center;color:#ddd;font:14px sans-serif"><div style="display:flex;gap:14px;align-items:center;justify-content:center;margin-bottom:8px"><img src="icon-192.png" style="width:60px;border-radius:14px"><img src="icon-192.png" style="width:40px;border-radius:9px"><img src="icon-192.png" style="width:24px;border-radius:5px"><img src="icon-192.png" style="width:16px;border-radius:3px"></div>小さい大きさ</div>
  <div style="text-align:center;color:#333;font:14px sans-serif;background:#e9e9ee;padding:14px;border-radius:16px"><img src="icon-192.png" style="width:64px;border-radius:15px;display:block;margin:0 auto 8px">明るい背景</div></body>`);
  await p.setViewportSize({ width: 1000, height: 300 }); await p.goto('file://' + process.cwd() + '/final/sheet.html'); await p.screenshot({ path: 'final/sheet.png' });
  await b.close();
})();
