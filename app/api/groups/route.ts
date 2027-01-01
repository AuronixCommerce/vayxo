import {verifiedUser,allowedAccount,readData} from "@/lib/firebase/server";
type Group = {members?:Record<string,boolean>;name:string;lastMessage?:string;lastMessageAt:number;ownerId:string;createdAt:number}
export async function POST(req:Request){
 const session=await verifiedUser(req);
 if(!session||!await allowedAccount(session.uid))return Response.json({error:'Sign in to see groups.'},{status:403});
 const groups:Record<string,Group>=await readData("groupConversations")||{};
 const items=Object.entries(groups).filter(([,row])=>row.members?.[session.uid]===true).map(([id,g])=>({id,name:String(g.name||'Group'),lastMessage:String(g.lastMessage||''),lastMessageAt:Number(g.lastMessageAt)||0,createdAt:Number(g.createdAt)||0,ownerId:g.ownerId,members:g.members})).sort((a,b)=>b.lastMessageAt-a.lastMessageAt);
 return Response.json(items,{headers:{"cache-control":"private, no-store"}})
}
