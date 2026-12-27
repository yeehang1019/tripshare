import ExpenseApp from './trip-app';
import GlobalApp from './nx/global-app';
import {SpaceLangProvider} from './space-lang';
import PublicLanding from './public-landing';
import OfflineReady from './offline-ready';
import {getChatGPTUser} from './chatgpt-auth';
import {createTripShareSession} from './session';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const incoming=await searchParams,params=new URLSearchParams();
  for(const key of ['space','group','simple','activity','tab','view','section','new','invite','add']){const value=incoming?.[key];if(typeof value==='string'&&value.length<=200)params.set(key,value);}
  const returnTo=params.size?'/?'+params.toString():'/';
  const user=await getChatGPTUser();
  if(!user)return <PublicLanding returnTo={returnTo}/>;
  const session=await createTripShareSession(user.id,user.email);
  // Keyed by account so a different sign-in remounts with empty in-memory caches.
  // Opening a specific space (or any legacy link) shows that space; the bare address shows Home, Spaces, Settle and Me.
  const inSpace=['space','group','simple','activity','tab','view','new','invite'].some(key=>params.has(key));
  return <>{inSpace?<SpaceLangProvider><ExpenseApp key={user.id} authenticatedEmail={user.email} authenticatedAccount={user.id} authenticatedSession={session}/></SpaceLangProvider>:<GlobalApp key={user.id} email={user.email} session={session}/>}<OfflineReady account={user.id+':'+user.email.toLowerCase()}/></>;
}
