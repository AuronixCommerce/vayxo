import {Suspense} from 'react';import {ReelViewer} from '@/components/ex/reel-viewer';
export default async function Page({params}:{params:Promise<{postId:string}>}){const {postId}=await params;return <Suspense fallback={<main className="min-h-[100dvh] bg-black"/>}><ReelViewer postId={postId}/></Suspense>}
