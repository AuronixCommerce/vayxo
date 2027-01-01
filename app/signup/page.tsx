import {Suspense} from 'react';
import {AuthForm} from '@/components/ex/auth-form';
export default function Page(){return <Suspense fallback={<main className="vx-boot" aria-label="Loading"><span className="vayxo-loader"/></main>}><AuthForm mode="signup"/></Suspense>}
