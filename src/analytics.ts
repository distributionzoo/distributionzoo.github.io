import { init } from '@plausible-analytics/tracker';

// Counts visits. Left alone, Plausible sends the page's whole address,
// including the settings after the "#", so cut it back to the page's path.
// The referrer loses anything after a "?" too.
init({
  domain: 'distributionzoo.app',
  endpoint: 'https://plausible-oxrse.fly.dev/api/event',
  outboundLinks: true,
  logging: false,
  transformRequest: (event) => ({
    ...event,
    u: location.origin + location.pathname,
    r: event.r?.split(/[?#]/)[0],
  }),
});
