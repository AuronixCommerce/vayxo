import Link from "next/link";
export default function AdminPage(){
 return <main className="min-h-screen grid place-items-center p-6"><section className="max-w-sm"><h1 className="text-2xl font-bold">Moderation access</h1><p className="my-4">Account permissions are being updated. Chat review is temporarily paused.</p><Link className="underline" href="/home">Return to VAYROX</Link></section></main>
}
