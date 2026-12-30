// Draws the pictures of the sample brand. Run: node demo/art.mjs
import fs from 'node:fs';
const out = new URL('./art/', import.meta.url);
fs.mkdirSync(out, { recursive: true });

const bike = (x, y, s, c = '#fff', w = '#22252e', sw = 9) => `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <g stroke="${w}" stroke-width="${sw}"><circle r="92"/><circle cx="262" r="92"/></g>
  <g stroke="${w}" stroke-width="2.4" opacity=".55">${[0, 262].map((cx) => Array.from({ length: 9 }, (_, k) => { const a = (k * Math.PI) / 9; const dx = 86 * Math.cos(a), dy = 86 * Math.sin(a); return `<path d="M${cx - dx} ${-dy}L${cx + dx} ${dy}"/>`; }).join('')).join('')}</g>
  <path d="M0 0 106 6 72 -132ZM106 6 214 -118M72 -128 208 -140" stroke="${c}" stroke-width="13"/><path d="M203 -158 222 -96 262 0" stroke="${c}" stroke-width="12"/>
  <path d="M72 -132 66 -156M44 -160H92" stroke="${w}" stroke-width="13"/><path d="M203 -158 198 -182 236 -190" stroke="${w}" stroke-width="10"/>
  <circle cx="106" cy="6" r="21" stroke="${w}" stroke-width="8"/><path d="M106 6 126 40M112 41H142" stroke="${w}" stroke-width="8"/></g>`;
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;
const save = (name, w, h, body) => fs.writeFileSync(new URL(`${name}.svg`, out), svg(w, h, body).replace(/\n\s*/g, ''));
const T = (x, y, size, text, fill, extra = '') => `<text x="${x}" y="${y}" font-family="Commissioner, Verdana, sans-serif" font-weight="800" font-size="${size}" fill="${fill}" ${extra}>${text}</text>`;

save('promenade', 1080, 1080, `<path fill="#ff9d6c" d="M0 0h1080v640H0z"/><circle cx="742" cy="560" r="172" fill="#ffe08a"/><path fill="#1f6f8b" d="M0 560h1080v260H0z"/>
  <g fill="#ffe08a" opacity=".75"><rect x="600" y="592" width="284" height="13" rx="6"/><rect x="640" y="634" width="204" height="12" rx="6"/><rect x="676" y="676" width="132" height="11" rx="5"/><rect x="704" y="716" width="76" height="9" rx="4"/></g>
  <path fill="#174f66" d="M0 560 160 512l120 26 170-54 130 76z"/><path fill="#f2dcc0" d="M0 800h1080v280H0z"/><path fill="#dcbf9b" d="M0 800h1080v26H0z"/>
  <g stroke="#12394a" stroke-width="10" stroke-linecap="round"><path d="M0 706h1080M0 760h1080"/>${Array.from({ length: 10 }, (_, k) => `<path d="M${k * 120 + 20} 690v116"/>`).join('')}</g>${bike(296, 852, 1.32, '#e23d3d', '#1d1f2b')}`);

save('night', 1080, 1350, `<path fill="#141a3c" d="M0 0h1080v1350H0z"/><g fill="#212a5c"><path d="M0 420h170v600H0zM210 300h190v720H210zM450 470h150v550H450zM650 240h210v780H650zM900 400h180v620H900z"/></g>
  <g fill="#ffd97a">${[[40, 480], [100, 560], [250, 360], [330, 450], [250, 560], [490, 530], [700, 320], [780, 320], [700, 430], [780, 560], [940, 470], [1000, 600], [330, 700], [540, 660]].map(([x, y]) => `<rect x="${x}" y="${y}" width="34" height="44" rx="4"/>`).join('')}</g>
  <path fill="#0d1129" d="M0 1010h1080v340H0z"/><path d="M742 880 1080 800v330z" fill="#fff3bf" opacity=".85"/><path fill="#fff3bf" opacity=".22" d="M742 880 1080 1130v90L560 1160z"/><path stroke="#fff" stroke-width="12" stroke-dasharray="90 70" d="M0 1240h1080"/>${bike(330, 1066, 1.5, '#3de0c1', '#eef1ff')}<circle cx="742" cy="880" r="17" fill="#fff"/>`);

save('route', 1080, 1080, `<path fill="#dff0e4" d="M0 0h1080v1080H0z"/><path fill="#9fd4e8" d="M0 720c180-70 300 40 470-20s240-190 420-170 190 60 190 60v490H0z"/>
  <g stroke="#fff" stroke-width="34" fill="none"><path d="M-20 210h1120M-20 470h820M210-20v620M520-20v700M840-20v560M-20 640l480-420 640-200"/></g><g fill="#b9dfc3"><rect x="580" y="260" width="200" height="160" rx="26"/><rect x="30" y="250" width="140" height="180" rx="26"/></g>
  <path d="M130 610C240 560 200 470 330 470S520 420 520 330 640 210 760 210 900 330 960 440" fill="none" stroke="#e23d3d" stroke-width="22" stroke-linecap="round" stroke-dasharray="1 40"/>
  ${[[130, 610, '#1d1f2b'], [960, 440, '#e23d3d']].map(([x, y, c]) => `<path d="M${x} ${y}c-60-70-78-100-78-140a78 78 0 0 1 156 0c0 40-18 70-78 140z" fill="${c}"/><circle cx="${x}" cy="${y - 140}" r="30" fill="#fff"/>`).join('')}`);

save('app', 1080, 1350, `<path fill="#e23d3d" d="M0 0h1080v1350H0z"/><circle cx="540" cy="700" r="560" fill="#f0605a"/><rect x="286" y="150" width="508" height="1050" rx="76" fill="#1d1f2b"/><rect x="310" y="174" width="460" height="1002" rx="56" fill="#fff"/>
  <path d="M310 230a56 56 0 0 1 56-56h348a56 56 0 0 1 56 56v430H310z" fill="#dff0e4"/><g stroke="#fff" stroke-width="22"><path d="M310 320h460M310 520h460M440 174v486M640 174v486"/></g>
  ${[[400, 420], [560, 300], [690, 470]].map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="${k === 1 ? 46 : 34}" fill="${k === 1 ? '#e23d3d' : '#1d1f2b'}"/><circle cx="${x}" cy="${y}" r="13" fill="#fff"/>`).join('')}
  ${bike(432, 900, 0.84, '#e23d3d', '#1d1f2b')}<rect x="356" y="1036" width="368" height="88" rx="44" fill="#1d1f2b"/>${T(540, 1093, 38, 'Ξεκλείδωμα', '#fff', 'text-anchor="middle"')}`);

save('sale', 1080, 1080, `<path fill="#ffd23f" d="M0 0h1080v1080H0z"/><g fill="none" stroke="#1d1f2b"><circle cx="850" cy="850" r="380" stroke-width="42"/><circle cx="850" cy="850" r="60" stroke-width="24"/></g><g stroke="#1d1f2b" stroke-width="7">${Array.from({ length: 14 }, (_, k) => { const a = (k * Math.PI) / 7; return `<path d="M${850 + 70 * Math.cos(a)} ${850 + 70 * Math.sin(a)}L${850 + 362 * Math.cos(a + 0.18)} ${850 + 362 * Math.sin(a + 0.18)}"/>`; }).join('')}</g>${T(70, 270, 210, '−20%', '#1d1f2b')}${T(78, 370, 78, 'κάθε Τρίτη', '#1d1f2b')}`);

save('helmets', 1080, 1080, `<path fill="#2b8c84" d="M0 0h1080v1080H0z"/><path fill="#237970" d="M0 700h1080v380H0z"/>${[[210, 560, '#ffd23f'], [540, 640, '#fff'], [870, 560, '#ff7a59']].map(([x, y, c]) => `<g transform="translate(${x} ${y})"><path d="M-150 60C-150-70-80-130 6-130S156-60 156 60z" fill="${c}"/><path d="M-172 60h346" stroke="#1d1f2b" stroke-width="22" stroke-linecap="round"/><g fill="#1d1f2b" opacity=".82"><path d="M-96-8C-84-62-52-86-34-90L-46-8zM-12-8 0-98h22L36-8zM70-8 56-88C82-78 108-50 116-8z"/></g><path d="M-110 70c10 70 50 110 100 116M100 70C96 130 50 176-10 186" stroke="#1d1f2b" stroke-width="10" fill="none"/></g>`).join('')}`);

save('rain', 1080, 1350, `<path fill="#8fb3c9" d="M0 0h1080v1350H0z"/><path fill="#6f97b0" d="M0 980h1080v370H0z"/><g stroke="#cfe2ee" stroke-width="7" stroke-linecap="round">${Array.from({ length: 34 }, (_, k) => { const x = (k * 137) % 1080, y = (k * 211) % 960; return `<path d="M${x} ${y}l-16 58"/>`; }).join('')}</g>
  <path d="M296 640a252 252 0 0 1 504 0c-42-40-84-40-126 0-42-40-84-40-126 0-42-40-84-40-126 0-42-40-84-40-126 0z" fill="#e23d3d"/><path d="M548 392v-26M548 640v260" stroke="#1d1f2b" stroke-width="14" stroke-linecap="round"/>${bike(364, 1010, 1.4, '#ffd23f', '#1d1f2b')}<g opacity=".25" transform="matrix(1 0 0 -.42 0 1570)">${bike(364, 1010, 1.4, '#ffd23f', '#1d1f2b')}</g>`);

save('workshop', 1080, 1080, `<path fill="#f5e6d3" d="M0 0h1080v1080H0z"/><path fill="#e8d2b7" d="M0 760h1080v320H0z"/><g fill="#1d1f2b">${[0, 1, 2, 3, 4].map((k) => `<path d="M${150 + k * 130} 150h26v${190 + (k % 3) * 40}h-26z"/><circle cx="${163 + k * 130}" cy="${150}" r="${34 + (k % 2) * 8}"/><circle cx="${163 + k * 130}" cy="${142}" r="15" fill="#f5e6d3"/>`).join('')}</g>
  <path d="M430 470v430M330 900h200M430 600h70" stroke="#e23d3d" stroke-width="22" stroke-linecap="round" fill="none"/>${bike(410, 720, 1.36, '#2b8c84', '#1d1f2b')}`);

save('basket', 1080, 1350, `<path fill="#ffb6a3" d="M0 0h1080v1350H0z"/><path d="M80 360C260 300 330 470 540 470S820 300 1000 360" stroke="#1d1f2b" stroke-width="36" fill="none" stroke-linecap="round"/><path d="M80 360h110M890 360h110" stroke="#7a4b2a" stroke-width="58" stroke-linecap="round"/>
  <g transform="translate(540 850)"><g transform="rotate(-24)"><rect x="-120" y="-390" width="92" height="420" rx="46" fill="#d99a52"/><path d="M-104-300l58 34M-104-210l58 34M-104-120l58 34" stroke="#a86a2b" stroke-width="12" stroke-linecap="round"/></g>
  ${[[80, -250, '#fff'], [180, -200, '#ffd23f'], [130, -330, '#e23d3d'], [230, -300, '#fff']].map(([x, y, c]) => `<path d="M${x} ${y}L120 40" stroke="#2b8c84" stroke-width="12"/>${[0, 60, 120, 180, 240, 300].map((r) => `<ellipse cx="${x}" cy="${y - 34}" rx="20" ry="34" fill="${c}" transform="rotate(${r} ${x} ${y})"/>`).join('')}<circle cx="${x}" cy="${y}" r="17" fill="#d99a52"/>`).join('')}
  <path d="M-290-40h580l-54 380a50 50 0 0 1-50 43h-372a50 50 0 0 1-50-43z" fill="#b9743c"/><g stroke="#8d5325" stroke-width="13" fill="none"><path d="M-280 50h560M-268 140h536M-254 230h508M-242 312h484"/>${[-200, -120, -40, 40, 120, 200].map((x) => `<path d="M${x}-40l${-x * 0.17} 420"/>`).join('')}</g><rect x="-316" y="-76" width="632" height="60" rx="30" fill="#cf8a4d"/></g>`);

save('logo', 200, 200, `<path fill="#e23d3d" d="M0 0h200v200H0z"/><g fill="none" stroke="#fff" stroke-width="13"><circle cx="100" cy="100" r="52"/><path d="M100 100 137 63M100 100 63 137M100 100l37 37M100 100 63 63"/></g><circle cx="100" cy="100" r="15" fill="#ffd23f"/>`);
console.log(fs.readdirSync(out).map((f) => `${f} ${fs.statSync(new URL(f, out)).size}`).join('\n'));
