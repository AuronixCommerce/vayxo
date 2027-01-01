// Same-origin Firebase OAuth helpers. The upstream project is fixed; never
// forward application cookies or authorization headers to Firebase Hosting.
const helperFiles = new Set(['handler', 'handler.js', 'iframe', 'iframe.js', 'experiments.js', 'links', 'links.js']);
const projectHost = 'https://erprise-app.firebaseapp.com';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ file: string }> };
async function proxy(request: Request, context: Context) {
  const { file } = await context.params;
  if (!helperFiles.has(file) || (request.method === 'POST' && file !== 'handler')) {
    return new Response(null, { status: 404 });
  }
  const target = new URL(`/__/auth/${file}`, projectHost);
  target.search = new URL(request.url).search;
  const contentType = request.headers.get('content-type') || '';
  let body: string | undefined;
  if (request.method === 'POST') {
    if (!contentType.startsWith('application/x-www-form-urlencoded') || Number(request.headers.get('content-length') || 0) > 65536) {
      return new Response(null, { status: 400 });
    }
    body = await request.text();
    if (Buffer.byteLength(body) > 65536) return new Response(null, { status: 413 });
  }
  try {
    const upstream = await fetch(target, {
      method: request.method, body, headers: contentType ? { 'content-type': contentType } : {},
      redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(10000),
    });
    const headers = new Headers({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'strict-origin-when-cross-origin' });
    for (const name of ['content-type', 'content-security-policy', 'x-content-type-options', 'location']) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return new Response('Authentication service temporarily unavailable.', { status: 502, headers: { 'cache-control': 'no-store' } });
  }
}
export { proxy as GET, proxy as POST };
