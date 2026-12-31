// Orbit with made-up platforms and a few posts already in it, to click around
// safely. No request leaves this computer, and everything goes away at the end.
//   npm run demo             http://localhost:8888
//   npm run demo -- 9000     on another port

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setPace } from '../lib/http.mjs';
import { Client, MEMBER } from '../test/client.mjs';
import { seed } from '../test/seed.mjs';
import { serve } from './dev.mjs';

const data = await mkdtemp(join(tmpdir(), 'orbit-demo-'));
const app = await serve({ port: Number(process.argv[2]) || 8888, data, demo: true, quiet: true });
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, async () => { await app.stop(); await rm(data, { recursive: true, force: true }); process.exit(0); });

setPace(0.01);
const me = new Client(app.origin);
await me.login();
const { nikos } = await seed(me);
setPace(0.3); // slow enough to see a post on its way
console.log(`Orbit: ${app.origin}\nΚωδικός: ${process.env.APP_PASSWORD}\nΩς μέλος που ζητά έγκριση: ${nikos.email}, ${MEMBER}\nΟι πλατφόρμες εδώ είναι δοκιμαστικές. Κλείνει με Ctrl+C.`);
