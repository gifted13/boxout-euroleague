// What the mock platforms share.

/** Tests read it and change it, and reset it between them. */
export const world = { origin: '', calls: [], fail: null, local: null, challenges: {}, n: 0 };
export const next = (prefix = '') => `${prefix}${7000000000 + (world.n += 1)}`;
export const ago = (hours) => new Date(Date.now() - hours * 36e5);
export const art = (name) => `${world.origin}/demo/art/${name}.svg`;
export const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...headers } });
/** The connection broke after the request had left. */
export const lost = () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_SOCKET' } }); };
