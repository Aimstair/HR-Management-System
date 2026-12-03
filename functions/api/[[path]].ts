// Proxies /api/* to the Express API so the browser sees one origin (the refresh cookie is sameSite=lax).
interface Env {
  API_ORIGIN: string;
}

export const onRequest = async ({ request, env }: { request: Request; env: Env }) => {
  if (!env.API_ORIGIN) {
    return new Response('API_ORIGIN is not configured', { status: 500 });
  }
  const url = new URL(request.url);
  const target = new URL(url.pathname + url.search, env.API_ORIGIN);
  return fetch(new Request(target, request));
};
