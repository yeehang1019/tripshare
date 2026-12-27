import type {TransactionRow,RuleRow,OccurrenceRow,BudgetRow} from '@/lib/personal-ledger';
export type MeData={today:string;transactions:TransactionRow[];truncated:boolean;rules:RuleRow[];budgets:BudgetRow[];occurrences:OccurrenceRow[];due:OccurrenceRow[]};
export class ApiError extends Error{code:string;status:number;constructor(code:string,status:number){super(code);this.code=code;this.status=status}}
/** JSON call with the session header the app already uses; errors carry the server's stable code. */
export async function call<T=unknown>(path:string,session:string,body?:unknown):Promise<T>{
  const headers:Record<string,string>={};if(session)headers['X-TripShare-Session']=session;
  if(body!==undefined)headers['Content-Type']='application/json';
  let response:Response;
  try{response=await fetch(path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)})}
  catch{throw new ApiError('network',0)}
  const json:any=await response.json().catch(()=>({}));
  if(!response.ok)throw new ApiError(String(json.error||'generic'),response.status);
  return json as T;
}
/** GET that returns null when the server says nothing changed since `etag`. */
export async function callIfChanged<T>(path:string,session:string,etag:string):Promise<{data:T;etag:string}|null>{
  const headers:Record<string,string>={};if(session)headers['X-TripShare-Session']=session;if(etag)headers['If-None-Match']=etag;
  let response:Response;
  try{response=await fetch(path,{headers,cache:'no-store',signal:AbortSignal.timeout(20000)})}catch{throw new ApiError('network',0)}
  if(response.status===304)return null;
  const json:any=await response.json().catch(()=>({}));
  if(!response.ok)throw new ApiError(String(json.error||'generic'),response.status);
  return {data:json as T,etag:response.headers.get('ETag')||''};
}
export const newId=()=>'nx'+crypto.randomUUID().replace(/-/g,'');
