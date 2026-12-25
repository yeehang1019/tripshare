import {timedJSON} from '@/lib/response-metrics';
import {database} from '@/db/raw';
import {identity} from '../trips/route';
import {PersonalError,loadAll,perform,transactionsCsv,today,type Db} from '@/lib/personal-ledger';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'};
const reply=(body:unknown,status=200)=>timedJSON(body,{status,headers});
const owner=(who:{email:string})=>who.email.toLowerCase();

// Personal ledger: every statement is scoped by the signed-in email. Shared spaces are never read or written here.
export async function GET(request:Request){
  const who=await identity(request);if(!who)return reply({error:'sign_in'},401);
  try{
    const data=await loadAll(database() as unknown as Db,owner(who),today());
    if(new URL(request.url).searchParams.get('format')==='csv')return new Response(transactionsCsv(data.transactions),{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="my-ledger.csv"'}});
    return reply(data);
  }catch(e){console.error('me.read',e);return reply({error:'unavailable'},503)}
}

export async function POST(request:Request){
  const who=await identity(request);if(!who)return reply({error:'sign_in'},401);
  const origin=request.headers.get('origin');
  if(!origin||origin!==new URL(request.url).origin)return reply({error:'origin'},403);
  try{
    const text=await request.text();if(text.length>16000)return reply({error:'too_large'},413);
    return reply(await perform(database() as unknown as Db,owner(who),JSON.parse(text),today()));
  }catch(e){
    if(e instanceof PersonalError)return reply({error:e.code},e.status);
    if(e instanceof SyntaxError)return reply({error:'request_invalid'},400);
    console.error('me.write',e);return reply({error:'save_failed'},503);
  }
}
