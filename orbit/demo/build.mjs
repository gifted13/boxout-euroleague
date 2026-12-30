// The design of Orbit as a folder of plain files: the interface with sample
// data in place of the server. Usage: node demo/build.mjs [folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] || path.join(root, '.netlify/design'));
if (fs.existsSync(out) && fs.readdirSync(out).length && !fs.existsSync(path.join(out, 'demo/start.js'))) throw new Error(`${out} holds something else. Give an empty folder.`);
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'public'), out, { recursive: true });
for (const f of ['demo.js', 'start.js', 'art']) fs.cpSync(path.join(root, 'demo', f), path.join(out, 'demo', f), { recursive: true });
fs.copyFileSync(path.join(root, 'demo/index.html'), path.join(out, 'index.html'));
console.log(out);
