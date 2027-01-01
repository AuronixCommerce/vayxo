export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const response = await fetch('https://erprise-app.firebaseapp.com/__/firebase/init.json', { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(10000) });
    if (!response.ok) return new Response(null, { status: 502 });
    return new Response(response.body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
  } catch { return new Response(null, { status: 502 }); }
}
