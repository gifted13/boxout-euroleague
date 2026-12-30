import { api } from '../../lib/api.mjs';

export default api;
export const config = { path: '/api/*', excludedPath: '/api/login' };
