// Public Web SDK configuration for the existing Firebase project.
// Firebase Hosting's init.json is absent for this project; the app already
// defines these public client values in its production environment.
export const dynamic = 'force-dynamic';
export function GET(request: Request) {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;
  if (!apiKey || projectId !== 'erprise-app' || !appId) {
    return new Response(null, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
  const host = new URL(request.url).hostname;
  const authDomain = host === 'www.vayrox.online' && process.env.NEXT_PUBLIC_VAYROX_BRANDED_AUTH === 'true'
    ? host : 'erprise-app.firebaseapp.com';
  return Response.json({
    apiKey, projectId, authDomain, appId,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
    measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
  }, { headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
