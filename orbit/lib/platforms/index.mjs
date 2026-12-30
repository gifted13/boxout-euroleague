import facebook from './facebook.mjs';
import instagram from './instagram.mjs';
import x from './x.mjs';
import tiktok from './tiktok.mjs';
import linkedin from './linkedin.mjs';
import gbp from './gbp.mjs';
import ga4 from './ga4.mjs';
import play from './play.mjs';
import appstore from './appstore.mjs';

/**
 * One object per network. Each offers only what its platform allows:
 *   authorizeUrl, exchange, refresh, access   connecting and staying connected
 *   candidates, byName, check                 which accounts there are, and whether they still answer
 *   publish(ctx, post, commit)                sends a post; whatever makes it public goes through commit()
 *   feed, inbox, reviews, insights            reading, with the platform's own names and numbers
 *   reply, answer, unanswer, creator
 */
export const PLATFORMS = { facebook, instagram, x, tiktok, linkedin, gbp, ga4, play, appstore };

/** The sign-in of company pages is a second LinkedIn app, so it counts as a network of its own there. */
export const CONNECT = { ...PLATFORMS, linkedinorg: { ...linkedin, app: 'linkedinorg' } };
export const APPS = ['meta', 'x', 'tiktok', 'linkedin', 'linkedinorg', 'google', 'appstore'];
