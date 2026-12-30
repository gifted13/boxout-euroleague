import { serve } from '../../lib/media.mjs';

export default (req, context) => serve(req, context.params.id, context.params.name);
export const config = { path: '/m/:id/:name', method: ['GET', 'HEAD'] };
