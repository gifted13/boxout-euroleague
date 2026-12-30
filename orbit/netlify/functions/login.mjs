import { login } from '../../lib/api.mjs';

export default login;
export const config = { path: '/api/login', rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 10 } };
