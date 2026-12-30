import { pages } from '../../lib/pages.mjs';

export default pages;
export const config = { path: ['/privacy', '/terms', '/:file'], method: ['GET', 'HEAD'], preferStatic: true };
