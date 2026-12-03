// Serves the Vite build; /api/* is proxied to the Express API so the browser sees one origin
// (the refresh cookie is sameSite=lax). Everything else falls through to static assets.
interface Env {
  ASSETS: Fetcher;
  API_ORIGIN?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      if (!env.API_ORIGIN) {
        return new Response('API_ORIGIN is not configured', { status: 500 });
      }
      return fetch(new Request(new URL(url.pathname + url.search, env.API_ORIGIN), request));
    }
    return env.ASSETS.fetch(request);
  },
};
