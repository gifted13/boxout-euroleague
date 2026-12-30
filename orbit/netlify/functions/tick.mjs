import { tick } from '../../lib/work.mjs';

export default async (req) => { await tick(req); };
export const config = { schedule: '*/5 * * * *' };
