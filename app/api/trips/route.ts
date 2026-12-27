import {agongBatches} from '@/lib/agong-activity';
import {resolveSelfMember} from '@/lib/self-member';
import {timedJSON,stringifyJSON} from '@/lib/response-metrics';
import {env} from 'cloudflare:workers';
import {snapshotSpace} from '@/lib/backup';
import {alternativePlan} from '@/lib/plan-alternatives';
import {recordedBatch,preparePaymentBatch,undoBatch} from '@/lib/settlement-recording';
import {checksum,restoredGroup,checkpointDiff} from '@/lib/checkpoints';
import {InputError,validateInput,trackedRequest,RequestTimings,timedDatabase,type RequestContext} from '@/lib/request-observability';
import {readJSON,RequestTooLarge} from '@/lib/http-body';
import { database } from "@/db/raw";
import {collaboratorRecord,travellerContext,auditVisible,personalAuditValue} from "@/lib/personal";
import {
  agongBalance,
  duplicateFingerprint,
  normalize,
  validateEvent,
  permissionKeys,
  allowed,
  ledger,
  attachPaymentAllocations,
  paymentAllocations,
  type AgongMovement,
  Event,
  Expense,
  Permission,
} from "@/lib/ledger";
import {identitySeed} from "@/lib/workspace-store";
export const dynamic = "force-dynamic";
const response = (data: unknown, status = 200) =>
  timedJSON(data, {
    status,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
const email = (r: Request) =>
  (r.headers.get("oai-authenticated-user-email") || "").toLowerCase();
type Identity = { user: string; email: string };
const sessionToken = (r: Request) =>
  (r.headers.get("cookie") || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("tripshare_session="))
    ?.slice("tripshare_session=".length) || "";
export async function identity(r: Request, db=database()): Promise<Identity | null> {
  const headerUser = r.headers.get("oai-authenticated-user-id") || "";
  const headerEmail = email(r);
  if (headerUser && headerEmail) return { user: headerUser, email: headerEmail };
  const token = r.headers.get("x-tripshare-session") || sessionToken(r);
  if (!token) return headerEmail ? { user: headerEmail, email: headerEmail } : null;
  const row: any = await db
    .prepare("SELECT user,email FROM sessions WHERE token=? AND expires_at>?")
    .bind(token, Date.now())
    .first();
  return row ? { user: row.user, email: row.email } : null;
}
export async function access(row: any, who: Identity, db=database(), prefetched?:{grant:any}) {
  const owner =
    row.owner === who.user ||
    (!!row.owner_email && row.owner_email === who.email);
  const grant: any = prefetched ? prefetched.grant : await db
        .prepare("SELECT * FROM grants WHERE trip=? AND email=?")
        .bind(row.id, who.email)
        .first();
  const current=JSON.parse(row.data),linked=grant?.person&&current.people?.find((p:any)=>p.id===grant.person);
  if(!owner&&linked?.active===false)return {owner:false,permissions:[] as Permission[],person:'',blocked:true};
  return {
    owner,
    permissions: (owner
      ? [...permissionKeys]
      : grant
        ? JSON.parse(grant.permissions)
        : []) as Permission[],
    person: grant?.person || "",
  };
}
async function appOwner(who: Identity, db=database()) {
  const row: any = await db
    .prepare("SELECT 1 AS allowed FROM app_owner WHERE id='primary' AND (user=? OR email=?)")
    .bind(who.user, who.email)
    .first();
  return !!row;
}
export async function GET(r:Request){const timing=new RequestTimings((env as any).TRIPSHARE_PERFORMANCE_TIMING!=='0' && new URL(r.url).searchParams.get('timing')!=='off');return timing.finish(await trackedRequest(r,()=>getTrips(r,timing)))}
async function getTrips(r: Request,timing:RequestTimings) {
  const db=timedDatabase(database(),timing);
  const who = await timing.stage("identity",()=>identity(r,db));
  if (!who) return response({ error: "Sign in to manage your events" }, 401);
  try {
    const params=new URL(r.url).searchParams,directory=params.get('directory')==='1',group=params.get('group')||'',slim=params.get('audit')==='0';
    if(group.length>200)return response({error:'Invalid group'},400);
    if(directory){
      const result:any=await timing.stage('directory',()=>db.prepare(`SELECT t.id,t.revision,t.owner,t.owner_email,json_object('name',json_extract(t.data,'$.name'),'kind',json_extract(t.data,'$.kind'),'people',json(json_extract(t.data,'$.people'))) AS data,g.permissions AS grant_permissions,g.person AS grant_person,EXISTS(SELECT 1 FROM app_owner WHERE id='primary' AND (user=? OR email=?)) AS can_create FROM trips t LEFT JOIN grants g ON g.trip=t.id AND g.email=? WHERE t.owner=? OR t.owner_email=? OR g.id IS NOT NULL OR EXISTS(SELECT 1 FROM members m WHERE m.trip=t.id AND m.user=?)`).bind(who.user,who.email,who.email,who.user,who.email,who.user).all());
      const groups=[];for(const row of result.results){const a=await access(row,who,db,{grant:row.grant_permissions!==null?{permissions:row.grant_permissions,person:row.grant_person}:null});if(a.blocked||!a.owner&&!a.permissions.length&&!a.person)continue;const data=JSON.parse(row.data);groups.push({id:row.id,revision:row.revision,name:data.name,kind:data.kind||'daily',...a})}return response({groups,user:who.email,canCreate:result.results.some((r:any)=>r.can_create)||(!result.results.length?await appOwner(who,db):false)})
    }
    const snapshotIdentity=who;
    async function snapshot(metadataOnly:boolean){
      const who=snapshotIdentity;
      const result:any=await db.prepare(`SELECT t.id,t.revision,t.owner,t.owner_email,json_extract(t.data,'$.people') AS people_json,(SELECT json_group_array(json_object('email',g.email,'permissions',g.permissions,'person',g.person,'identity_key',l.identity_key)) FROM (SELECT * FROM grants WHERE trip=t.id ORDER BY id) g LEFT JOIN account_links l ON l.email=g.email) AS grants_json,(SELECT data FROM personal_workspace WHERE email=?) AS self_preferences,EXISTS(SELECT 1 FROM app_owner WHERE id='primary' AND (user=? OR email=?)) AS can_create${metadataOnly?'':',t.data'} FROM trips t WHERE (t.owner=? OR t.owner_email=? OR EXISTS(SELECT 1 FROM grants g WHERE g.trip=t.id AND g.email=?) OR EXISTS(SELECT 1 FROM members m WHERE m.trip=t.id AND m.user=?))${group?' AND t.id=?':''}`).bind(who.email,who.user,who.email,who.user,who.email,who.email,who.user,...(group?[group]:[])).all();
      const canCreate=result.results.length?result.results.some((r:any)=>r.can_create):await appOwner(who,db);
      const visible=[];for(const row of result.results){const grants=JSON.parse(row.grants_json||'[]'),grant=grants.find((g:any)=>g.email===who.email),check=metadataOnly?{...row,data:JSON.stringify({people:JSON.parse(row.people_json||'[]')})}:row,a=await access(check,who,db,{grant});if(a.blocked||!a.owner&&!a.permissions.length&&(!a.person||!JSON.parse(check.data).people.some((p:any)=>p.id===a.person)))continue;visible.push(row)}result.results=visible;
      const version=result.results.map((r:any)=>[r.id,r.revision,r.owner,r.owner_email,r.people_json,r.grants_json,r.self_preferences]).sort((a:any,b:any)=>a[0].localeCompare(b[0]));
      const etag='"'+await checksum(JSON.stringify(['trip-snapshot-v2',who.user,who.email,group,canCreate,version,...(slim?['slim']:[])]))+'"';
      return {rows:result,canCreate,etag};
    }
    const conditional=r.headers.get('If-None-Match');
    if(conditional){const meta=await timing.stage('version_query',()=>snapshot(true));if(conditional.split(',').some(tag=>tag.trim().replace(/^W\//,'')===meta.etag||tag.trim()==='*'))return new Response(null,{status:304,headers:{ETag:meta.etag}})}
    // Fresh full snapshot repeats authorization/bindings in the same SELECT as data.
    // A mutation between version read and data read cannot reuse stale permissions.
    const {rows,canCreate,etag}=await timing.stage('trip_query',()=>snapshot(false));
    timing.count('groupsRead',rows.results.length);if(timing.enabled)timing.count('sourceChars',rows.results.reduce((n:number,row:any)=>n+row.data.length,0));
    const contexts:{row:any;a:Awaited<ReturnType<typeof access>>;memberKeys:Record<string,string>}[]=[];
    for(const row of rows.results){
      const grants=JSON.parse(row.grants_json||'[]'),grant=grants.find((g:any)=>g.email===who.email),a=await access(row,who,db,{grant});
      if(a.blocked||!a.owner&&!a.permissions.length&&(!a.person||!JSON.parse(row.data).people.some((p:any)=>p.id===a.person)))continue;
      const byPerson=new Map<string,any[]>();for(const g of grants)if(g.person){const list=byPerson.get(g.person)||[];list.push(g);byPerson.set(g.person,list)}
      const memberKeys:Record<string,string>={};for(const [person,list] of byPerson)if(list.length===1&&list[0].identity_key)memberKeys[person]=list[0].identity_key;
      contexts.push({row,a,memberKeys});
    }
    const trips = timing.sync("projection",()=>{const trips = [];
    for (const {row,a,memberKeys} of contexts) {
      const raw=timing.sync("json_parse",()=>JSON.parse(row.data));
      const data = timing.sync("bills",()=>normalize(raw));
      if(timing.enabled){timing.add("billsRead",(data.expenses||[]).length);timing.add("plansRead",(data.activities||[]).length);timing.add("historyRead",(data.audit||[]).length)}
      if(a.blocked)continue;
      if (!a.owner && !a.permissions.includes('viewAll')&&!a.permissions.includes('editAll')) {
        if(a.person&&data.people.some(p=>p.id===a.person)||a.permissions.length){
          const record=collaboratorRecord(row.id,row.revision,data,a.person,a.permissions,who.email);
          const visible=new Set([a.person,...record.personal.transfers.flatMap(t=>[t.from,t.to])]);
          trips.push({...record,memberKeys:Object.fromEntries(Object.entries(memberKeys).filter(([id])=>visible.has(id)))});
        }
        continue;
      }
      if (!a.owner) {
        data.audit = [];
        data.expenses = data.expenses.map((expense) => ({
          ...expense,
          createdBy: expense.createdBy === who.email ? who.email : "",
        }));
        data.payments = data.payments.map((payment) => ({
          ...payment,
          createdBy: payment.createdBy === who.email ? who.email : "",
        }));
      }
      if(!a.owner&&!a.permissions.includes('plan')){const travel=timing.sync("itinerary",()=>travellerContext(data));data.activities=travel.activities;data.travel=undefined;data.checklist=undefined;}
      trips.push({ id: row.id, revision: row.revision, data, memberKeys, ...a, person:a.owner?resolveSelfMember(data.people,a.person,JSON.parse(row.self_preferences||'{}').selfMembers||{},row.id,JSON.parse(row.grants_json||'[]').filter((g:any)=>g.email!==who.email&&g.person).map((g:any)=>g.person)):a.person });
    }
    return trips;});
    // The overview screens never show history, which is most of a large space's size.
    if(slim)for(const trip of trips as any[])if(trip.data?.audit)trip.data={...trip.data,audit:[]};
    timing.count("groupsReturned",trips.length);
    const body=timing.sync("serialize",()=>stringifyJSON({trips,user:who.email,canCreate}));
    timing.count("responseChars",body.length);
    return new Response(body,{headers:{ETag:etag,"Content-Type":"application/json"}});
  } catch (e) {
    throw e;
  }
}
export async function POST(r:Request){const context:RequestContext={};return trackedRequest(r,()=>postTrip(r,context),context)}
const canonical=(value:unknown):string=>value&&typeof value==='object'?Array.isArray(value)?'['+value.map(canonical).join(',')+']':'{'+Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>JSON.stringify(k)+':'+canonical(v)).join(',')+'}':JSON.stringify(value)??'null';
// Fields the server sets itself are ignored when recognising a resend.
const sameBill=(a:any,b:any)=>canonical({...a,createdBy:'',deleted:false,adjustmentLedger:undefined})===canonical({...b,createdBy:'',deleted:false,adjustmentLedger:undefined});
async function postTrip(r: Request,context:RequestContext,replay?:{body:any;attempt:number}):Promise<Response> {
  const who = await identity(r),
    actor = who?.email || "";
  if (!who || !actor)
    return response({ error: "Sign in to manage events" }, 401);
  if (
    r.headers.get("origin") &&
    r.headers.get("origin") !== new URL(r.url).origin
  )
    return response({ error: "Invalid origin" }, 403);
  try {
    if (Number(r.headers.get("content-length") || 0) > 4000000)
      return response({ error: "Request too large" }, 413);
    const b:any = replay?structuredClone(replay.body):await readJSON(r,4000000).catch(e=>{if(e instanceof RequestTooLarge)throw e;throw new InputError('Check the submitted JSON')}),
      db = database();
    const sent=b.action==='expense'?structuredClone(b):null;
    if (["create", "import"].includes(b.action)) {
      await db
        .prepare("INSERT OR IGNORE INTO app_owner(id,user,email) SELECT 'primary',?,? WHERE NOT EXISTS(SELECT 1 FROM app_owner WHERE id='primary') AND NOT EXISTS(SELECT 1 FROM trips)")
        .bind(who.user, actor)
        .run();
      if (!(await appOwner(who)))
        return response({ error: "Only the TripShare owner can create or import events" }, 403);
      const data: Event = normalize(b.data);
      if (b.action === "import") {
        data.audit = [];
        data.expenses = data.expenses.map((x) => ({ ...x, createdBy: actor }));
        data.payments = data.payments.map((x) => ({ ...x, createdBy: actor }));
      }
      validateInput(()=>validateEvent(data));
      if (new TextEncoder().encode(JSON.stringify(data)).byteLength > 1900000)
        throw new InputError("Backup is too large");
      const id = crypto.randomUUID();
      data.audit.push({
        id: crypto.randomUUID(),
        actor,
        date: new Date().toISOString(),
        action: b.action,
        entity: id,
        before: null,
        after: { name: data.name },
      });
      // Imported history over the limit is archived in the same batch as the new space.
      const archived = compactAudit(data);
      await db.batch([
        db.prepare("INSERT INTO trips(id,owner,owner_email,invite,data,revision) VALUES(?,?,?,?,?,0)")
          .bind(id, who.user, actor, crypto.randomUUID(), JSON.stringify(data)),
        ...(archived.length ? [db.prepare("INSERT OR IGNORE INTO trip_audit_archive(trip,id,entry) SELECT ?,json_extract(value,'$.id'),value FROM json_each(?)").bind(id, JSON.stringify(archived))] : []),
      ]);
      return response({ id });
    }
    if(b.action==='acceptInvite'){

      const invite:any=await db.prepare('SELECT * FROM member_invitations WHERE token=? AND expires_at>?').bind(String(b.token||''),Date.now()).first();
      if(!invite||invite.accepted_email&&invite.accepted_email!==actor)return response({error:'This invitation has expired or was already used'},410);
      if(invite.email&&invite.email!==actor)return response({error:'Sign in with the invited email'},403);
      const trip:any=await db.prepare('SELECT data FROM trips WHERE id=?').bind(invite.trip).first();
      if(!trip||!normalize(JSON.parse(trip.data)).people.some(p=>p.id===invite.person&&p.active!==false))return response({error:'Invitation is no longer valid'},410);
      const own:any=await db.prepare('SELECT person FROM grants WHERE trip=? AND email=?').bind(invite.trip,actor).first();
      if(own&&own.person!==invite.person)return response({error:'Your account is already bound to another member. Ask the owner to review it.'},409);
      const id=invite.trip+':'+actor;
      const results=await db.batch([
        db.prepare("INSERT OR IGNORE INTO grants(id,trip,email,permissions,person) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM grants WHERE trip=? AND person=? AND email<>?) AND EXISTS(SELECT 1 FROM member_invitations WHERE token=? AND expires_at>? AND (accepted_email IS NULL OR accepted_email=?))").bind(id,invite.trip,actor,'[]',invite.person,invite.trip,invite.person,actor,b.token,Date.now(),actor),
        identitySeed(db,actor),
        db.prepare('UPDATE member_invitations SET accepted_email=? WHERE token=? AND EXISTS(SELECT 1 FROM grants WHERE id=? AND person=?)').bind(actor,b.token,id,invite.person)
      ]);
      if(!results[2].meta.changes)return response({error:'This member is already bound. Ask the owner to review it.'},409);
      return response({ok:true,id:invite.trip});
    }
    const row: any = await db
      .prepare("SELECT * FROM trips WHERE id=?")
      .bind(b.id)
      .first();
    if (!row) return response({ error: "Event not found" }, 404);
    const a = await access(row, who);
    if(a.blocked)return response({error:"Membership is inactive"},403);
    if(['createInvite','revokeInvite'].includes(b.action)){
      if(!a.owner)return response({error:'Owner access required'},403);

      if(b.action==='revokeInvite'){await db.prepare('DELETE FROM member_invitations WHERE token=? AND trip=?').bind(b.token,row.id).run();return response({ok:true})}
      const data=normalize(JSON.parse(row.data)),person=String(b.person||''),target=String(b.email||'').trim().toLowerCase();
      if(!data.people.some(p=>p.id===person&&p.active!==false))throw new InputError('Choose an active member');
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target))throw new InputError('Enter a valid email');
      const bound:any=await db.prepare('SELECT email FROM grants WHERE trip=? AND person=?').bind(row.id,person).first();
      if(bound)throw new InputError('This member already has a sign-in account. Manage its existing binding instead.');
      const token=crypto.randomUUID()+crypto.randomUUID(),expires=Date.now()+7*86400000;
      await db.prepare('INSERT INTO member_invitations(token,trip,person,email,expires_at) VALUES(?,?,?,?,?)').bind(token,row.id,person,target,expires).run();
      return response({token,expires_at:expires});
    }
    if (b.action === "accessInfo") {
      if (!a.owner) return response({ error: "Owner access required" }, 403);
      const grants = await db
        .prepare("SELECT id,email,permissions,person FROM grants WHERE trip=?")
        .bind(row.id)
        .all();

      const invitations=await db.prepare('SELECT token,person,email,expires_at,accepted_email FROM member_invitations WHERE trip=? AND expires_at>?').bind(row.id,Date.now()).all();
      return response({
        invitations:invitations.results,
        grants: grants.results.map((x: any) => ({
          ...x,
          permissions: JSON.parse(x.permissions),
        })),
      });
    }
    if (["grant", "revoke"].includes(b.action)) {
      if (!a.owner)
        return response({ error: "Only the owner can change access" }, 403);
      if (b.action === "grant") {
        const target = String(b.email || "")
          .trim()
          .toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target))
          throw new InputError("Enter a valid email");
        if (
          !Array.isArray(b.permissions) ||
          b.permissions.some((p: any) => !permissionKeys.includes(p))
        )
          throw new InputError("Invalid permissions");
        const person = String(b.person || "");
        if (person && !normalize(JSON.parse(row.data)).people.some((p) => p.id === person))
          throw new InputError("Choose a valid member for this account");
        if(b.permissions.includes('settle')&&!b.permissions.includes('viewAll')&&!b.permissions.includes('editAll'))throw new InputError('Repayment administrators need full group Money visibility');
        if(b.permissions.includes('addExpense')&&!b.permissions.includes('viewAll')&&!b.permissions.includes('editAll')&&!person)throw new InputError('Bind a member before granting personal Money editing');
        if (!b.permissions.length && !person)
          throw new InputError("Choose which member this account belongs to");
        if(person){const bound:any=await db.prepare('SELECT email FROM grants WHERE trip=? AND person=? AND email<>?').bind(row.id,person,target).first();if(bound)throw new InputError('This member is already linked to another account. Revoke that binding explicitly before reassigning it.');}
        const savedGrant=await db
          .prepare(
            "INSERT INTO grants(id,trip,email,permissions,person) SELECT ?,?,?,?,? WHERE ?='' OR NOT EXISTS(SELECT 1 FROM grants WHERE trip=? AND person=? AND email<>?) ON CONFLICT(id) DO UPDATE SET permissions=excluded.permissions,person=excluded.person",
          )
          .bind(
            row.id + ":" + target,
            row.id,
            target,
            JSON.stringify(b.permissions),
            person,person,row.id,person,target,
          )
          .run();
        if(!savedGrant.meta.changes)return response({error:'Member binding changed. Refresh and review before saving.'},409);
        if(person)await identitySeed(db,target).run();
        return response({ ok: true });
      }
      if (b.action === "revoke") {
        await db.batch([
          db.prepare('DELETE FROM member_invitations WHERE trip=? AND (person=(SELECT person FROM grants WHERE id=? AND trip=?) OR email=(SELECT email FROM grants WHERE id=? AND trip=?))').bind(row.id,b.grant,row.id,b.grant,row.id),
          db.prepare('DELETE FROM grants WHERE id=? AND trip=?').bind(b.grant,row.id),
        ]);
        return response({ ok: true });
      }
    }
    let data = normalize(JSON.parse(row.data));
    context.group=row.id;context.action=typeof b.action==='string'&&/^[a-zA-Z]{1,40}$/.test(b.action)?b.action:'invalid';
    attachPaymentAllocations(data);
    if(['paymentBatch','undoPaymentBatch'].includes(b.action)){
      if(!a.owner&&!allowed(a.permissions,'payment',actor))return response({error:'Repayment permission required'},403);
      if(b.action==='paymentBatch'&&validateInput(()=>recordedBatch(data,b.entity)))return response({ok:true,alreadyApplied:true,revision:row.revision,count:b.entity.payments.length});
      if(b.action==='undoPaymentBatch'&&validateInput(()=>undoBatch(data,b.entity?.batchId)).alreadyUndone)return response({ok:true,alreadyApplied:true,revision:row.revision});
    }
    if(b.action==='payment'){
      if(!a.owner&&!allowed(a.permissions,'payment',actor))return response({error:'Repayment permission required'},403);
      const prior=data.payments.find(p=>p.id===b.entity?.id);
      if(prior){
        if(prior.deleted)throw new InputError('This repayment was undone. Start a new payment.');
        if(['from','to','amount','date'].some(k=>(prior as any)[k]!==b.entity[k])||(prior.note||'')!==(b.entity.note||'')||!!prior.simplified!==!!b.entity.simplified)throw new InputError('Repayment identity is already used for different details');
        return response({ok:true,alreadyApplied:true});
      }
      if(b.entity?.simplified)throw new InputError('Settlement preserves original payees. Refresh and choose a current payment.');
    }
    if (b.action === 'deleteEvent' && !a.owner)
      return response({error:'Only the owner can delete this event'},403);
    if(b.action==='restoreCheckpoint'){
      if(!a.owner)return response({error:'Only the owner can restore a checkpoint'},403);
      if(typeof b.operationId!=='string'||!b.operationId||b.operationId.length>150)throw new InputError('Check the recovery operation identity');
      let applied=data.audit.find(x=>x.action==='restoreCheckpoint'&&x.entity===b.operationId);
      if(applied?.archived)applied=await withArchivedAudit(db,row.id,[applied]).then(x=>x[0]);
      if(applied){if((applied.after as any)?.checkpoint!==b.checkpointId)throw new InputError('Recovery operation identity is already used');return response({ok:true,alreadyApplied:true})}
    }
    if(b.action==='planAlternative'){
      if(!a.owner&&!a.permissions.includes('plan'))return response({error:'Trip planning permission required'},403);
      const existing=data.activities.find(p=>p.id===b.entity?.newId);
      if(existing){if(existing.alternativeOf===b.entity.sourceId&&existing.alternativeKey===b.entity.alternativeId&&data.activities.find(p=>p.id===b.entity.sourceId)?.status==='Cancelled')return response({ok:true,alreadyApplied:true});throw new InputError('That plan identity is already used')}
    }
    if(b.action==='agongContribution'&&a.owner&&data.agong&&Array.isArray(b.entity?.contributions)&&b.entity.contributions.length>0&&b.entity.contributions.length<=50){
      const prior=data.agong.contributions;
      const incoming=b.entity.contributions as NonNullable<Event['agong']>['contributions'];
      const byId=new Map(prior.map(entry=>[entry.id,entry]));
      if(incoming.every(entry=>{
        const old=byId.get(entry?.id);
        return old&&old.person===entry.person&&old.amount===entry.amount&&old.date===entry.date;
      })&&b.entity.currency===data.agong.currency&&new Set(incoming.map(entry=>entry.id)).size===incoming.length)
        return response({ok:true,alreadyApplied:true,revision:row.revision});
    }
    if(b.action==='agongMovement'&&a.owner){
      const entry=data.agong?.movements?.find(item=>item.id===b.entity?.id);
      if(entry){
        if(!entry.voided&&entry.person===b.entity.person&&entry.amount===b.entity.amount&&entry.date===b.entity.date&&entry.kind===b.entity.kind)
          return response({ok:true,alreadyApplied:true,revision:row.revision});
        throw new InputError('Agong settlement ID is already in use');
      }
    }
    // Adding a new bill does not overwrite anyone's work, so a newer revision alone is no reason to refuse it.
    let adding=false;
    if(b.action==='expense'&&typeof b.entity?.id==='string'&&Number.isInteger(b.revision)&&b.revision<=row.revision){
      const existing=data.expenses.find(x=>x.id===b.entity.id);
      if(existing){
        if(b.revision<row.revision&&!existing.deleted&&sameBill(existing,b.entity)&&(a.owner||allowed(a.permissions,'expense',actor,existing)))return response({ok:true,alreadyApplied:true,revision:row.revision});
      }else{
        adding=true;
        if(b.revision<row.revision){
          // Someone else may have just entered the same purchase: let the person check that case.
          let twin=false;
          try{const key=duplicateFingerprint(b.entity,data.settlement);twin=data.expenses.some(x=>!x.deleted&&duplicateFingerprint(x,data.settlement)===key)}catch{}
          if(!twin)b.revision=row.revision;
        }
      }
    }
    if (row.revision !== b.revision)
      return response(
        {
          error:
            "Another admin updated this event. Your input is kept. Refresh and review the latest data before saving.",
        },
        409,
      );
    if (b.action === 'deleteEvent') {
      if (b.confirmName !== data.name) throw new InputError('Event name confirmation does not match');
      const store=(env as any).BACKUPS;if(store)await snapshotSpace(db,store,row.id);
      const results=await db.batch([
        db.prepare('DELETE FROM shares WHERE trip=? AND EXISTS (SELECT 1 FROM trips WHERE id=? AND revision=?)').bind(row.id,row.id,b.revision),
        db.prepare('DELETE FROM grants WHERE trip=? AND EXISTS (SELECT 1 FROM trips WHERE id=? AND revision=?)').bind(row.id,row.id,b.revision),
        db.prepare('DELETE FROM members WHERE trip=? AND EXISTS (SELECT 1 FROM trips WHERE id=? AND revision=?)').bind(row.id,row.id,b.revision),
        db.prepare('DELETE FROM trip_audit_archive WHERE trip=? AND EXISTS (SELECT 1 FROM trips WHERE id=? AND revision=?)').bind(row.id,row.id,b.revision),
        db.prepare('DELETE FROM trips WHERE id=? AND revision=?').bind(row.id,b.revision),
        db.prepare("UPDATE payable_delivery SET revision=revision+1,next_attempt=0 WHERE id='payables'"),
      ]);
      if(!results[4].meta.changes)return response({error:'This event changed. Refresh and review before deleting.'},409);
      return response({ok:true});
    }
    if(['person','group','deleteGroup'].includes(b.action)&&!a.owner)return response({error:'Only the owner manages members'},403);
    if(b.action==='history'){
      if(!a.owner&&!a.permissions.length&&!a.person)return response({error:'Group access required'},403);
      const full=a.owner||a.permissions.includes('viewAll')||a.permissions.includes('editAll');
      // History needs before/after to decide visibility and show details: read archived copies back.
      data.audit=await withArchivedAudit(db,row.id,data.audit);
      return response({entries:data.audit.filter(x=>(a.owner||a.permissions.includes('plan')||!['activity','deleteActivity','planBasics','planChecklist','planOrder','travelKit','planBulk','planBatch','planAlternative'].includes(x.restoredAction||x.action))&&auditVisible(data,x,a.person,actor,full)).slice(-150).reverse().map(x=>{
        if(a.owner)return x;
        if(!full&&x.actor!==actor)return {id:x.id,date:x.date,action:x.action,entity:x.entity,actor:'Group collaborator',before:personalAuditValue(data,x.before,a.person,x.restoredAction||x.action),after:personalAuditValue(data,x.after,a.person,x.restoredAction||x.action)};
        const sanitize=(value:unknown)=>value===null?null:JSON.parse(JSON.stringify(value,(key,v)=>key==='createdBy'&&v!==actor?'':v));
        return {...x,actor:x.actor===actor?actor:'Group collaborator',before:sanitize(x.before),after:sanitize(x.after)};
      })});
    }
    const originalAction=b.action;
    if(b.action==='restoreAudit'){
      let log=data.audit.find(x=>x.id===b.auditId);
      if(log?.archived){const stored:any=await db.prepare('SELECT entry FROM trip_audit_archive WHERE trip=? AND id=?').bind(row.id,log.id).first();log=stored?{...log,...JSON.parse(stored.entry),archived:false}:undefined;}
      if(!log||!log.before)return response({error:'This change cannot be restored from history'},400);
      const kind=log.restoredAction||log.action;
      if(kind==='deleteExpense'){b.action='restoreExpense';b.entityId=(log.before as any).id;}else if(kind==='restoreExpense'){b.action='deleteExpense';b.entityId=(log.before as any).id;}else if(['expense','restoreAudit'].includes(kind)&&typeof (log.before as any)?.items!=='undefined'){
        b.action='expense';b.entity=log.before;
      }else if(['activity','deleteActivity'].includes(kind)){b.action='activity';b.entity=log.before;}
      else if(kind==='planChecklist'){b.action='planChecklist';b.entity={tasks:log.before};}
      else return response({error:'Use the dedicated repayment or settings controls for this change'},400);
    }
    let before: unknown = null,
      after: unknown = null,
      entity = String(b.action==='restoreCheckpoint'?b.operationId:b.entity?.id || b.entityId || row.id);
    let recoverySnapshot:any=null;
    const old = data.expenses.find((x) => x.id === entity);
    if(b.action==='restoreCheckpoint'){
      const saved:any=await db.prepare('SELECT * FROM trip_checkpoints WHERE id=? AND trip=?').bind(b.checkpointId,row.id).first();
      if(!saved||saved.checksum!==await checksum(saved.data))throw new InputError('Checkpoint is missing or failed its integrity check');
      if(b.confirmName!==data.name)throw new InputError('Type the current group name to confirm recovery');
      const restored=validateInput(()=>restoredGroup(data,JSON.parse(saved.data)));before={checkpoint:saved.id,revision:row.revision};after={checkpoint:saved.id,summary:checkpointDiff(data,restored)};recoverySnapshot={id:await checksum(row.id+':'+row.revision),checksum:await checksum(row.data)};data=restored;
    }else if(b.action==='agongContribution'){
      if(!a.owner)return response({error:'Only the trip owner can record Agong contributions'},403);
      const input=b.entity as {currency?:Event['currency'];contributions?:NonNullable<Event['agong']>['contributions']};
      if(!input?.currency||!Array.isArray(input.contributions)||!input.contributions.length||input.contributions.length>50)throw new InputError('Enter 1–50 Agong contributions');
      if(data.agong&&data.agong.currency!==input.currency)throw new InputError('Agong currency is locked after the first contribution');
      if(input.contributions.some(item=>!item||!data.people.some(person=>person.id===item.person&&person.active)))throw new InputError('Select active trip members');
      const batchId=input.contributions[0].id;
      const entries=input.contributions.map(({id,person,amount,date})=>({id,person,amount,date,batchId}));
      data.agong={...data.agong,currency:input.currency,contributions:[...(data.agong?.contributions||[]),...entries]};
      after=entries;
    }else if(b.action==='changeAgongContribution'){
      if(!a.owner)return response({error:'Only the trip owner can manage Agong contributions'},403);
      const fund=data.agong;
      const entry=fund?.contributions.find(item=>item.id===entity);
      if(!fund||!entry)throw new InputError('Agong contribution not found. Refresh and review the fund.');
      const amount=b.entity?.amount;
      if(amount!==null&&(!Number.isSafeInteger(amount)||amount<=0||amount>1e11))throw new InputError('Enter a valid contribution amount');
      before=entry;
      const revised=amount===null?null:{...entry,amount};
      const contributions=revised?fund.contributions.map(item=>item.id===entity?revised:item):fund.contributions.filter(item=>item.id!==entity);
      if(contributions.length||fund.movements?.length||data.expenses.some(expense=>expense.agong))data.agong={...fund,contributions};
      else delete data.agong;
      after=revised;
    }else if(b.action==='changeAgongBatch'){
      if(!a.owner)return response({error:'Only the trip owner can manage Agong contributions'},403);
      const fund=data.agong,batch=agongBatches(data).get(entity);
      if(!fund||!batch||batch.length<2)throw new InputError('Agong batch not found. Refresh and review the fund.');
      const amount=b.entity?.amount;
      if(amount!==null&&(!Number.isSafeInteger(amount)||amount<=0||amount>1e11))throw new InputError('Enter a valid contribution amount');
      const ids=new Set(batch.map(entry=>entry.id));
      const contributions=amount===null?fund.contributions.filter(entry=>!ids.has(entry.id)):fund.contributions.map(entry=>ids.has(entry.id)?{...entry,amount}:entry);
      before=batch;
      after=contributions.filter(entry=>ids.has(entry.id));
      if(contributions.length||fund.movements?.length||data.expenses.some(expense=>expense.agong))data.agong={...fund,contributions};
      else delete data.agong;
    }else if(b.action==='agongMovement'||b.action==='undoAgongMovement'){
      if(!a.owner)return response({error:'Only the trip owner can record Agong settlements'},403);
      const fund=data.agong;
      if(!fund)throw new InputError('Set up Agong first');
      const movements=fund.movements||[];
      if(b.action==='undoAgongMovement'){
        const prior=movements.find(entry=>entry.id===entity&&!entry.voided);
        if(!prior)throw new InputError('Agong settlement is missing or already reversed');
        const reversed={...prior,voided:true} as const;
        before=prior;
        after=reversed;
        data.agong={...fund,movements:movements.map(entry=>entry.id===entity?reversed:entry)};
      }else{
        const input=b.entity as AgongMovement;
        const summary=agongBalance(data)!;
        const member=summary.people.find(person=>person.person===input?.person);
        if(!member||!Number.isSafeInteger(input?.amount)||input.amount<=0||input.amount>1e11||(input.kind!=='refund'&&input.kind!=='topUp'))throw new InputError('Enter a valid Agong settlement');
        const due=input.kind==='refund'?Math.min(member.net,summary.balance):-member.net;
        if(input.amount>due)throw new InputError('Amount exceeds the current Agong settlement balance');
        const entry={id:input.id,person:input.person,amount:input.amount,date:input.date,kind:input.kind};
        data.agong={...fund,movements:[...movements,entry]};
        after=entry;
      }
    }else if(b.action==='categoryBudgets'){
      if(!a.owner)return response({error:'Only the owner can change budget targets'},403);
      const budget=b.entity;if(!budget||typeof budget.scope!=='string'||!budget.limits)throw new InputError('Check budget targets');
      before=data.categoryBudgets||[];if(typeof budget.limits!=='object'||Array.isArray(budget.limits)||!(budget.scope==='group'||/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/.test(budget.scope)))throw new InputError('Check budget period and categories');data.categoryBudgets=[...(data.categoryBudgets||[]).filter(x=>x.scope!==budget.scope),...(Object.keys(budget.limits).length?[budget]:[])];after=data.categoryBudgets;
    }else if (b.action === "settings") {
      if (!a.owner)
        return response({ error: "Only the owner can change settings" }, 403);
      before = {
        name: data.name,
        kind: data.kind,
        start: data.start,
        end: data.end,
        currency: data.currency,
        settlement: data.settlement,
        rates: data.rates,
        budget: data.budget,
      };
      if (data.expenses.length || data.payments.length) {
        if (b.entity.settlement !== data.settlement)
          throw new InputError("Settlement currency is locked after the first record");
      }
      Object.assign(data, {
        name: b.entity.name,
        kind: b.entity.kind,
        start: b.entity.start,
        end: b.entity.end,
        currency: b.entity.currency,
        settlement: b.entity.settlement,
        rates: b.entity.rates,
        budget: b.entity.budget,
      });
      after = b.entity;
    } else {
      if (!allowed(a.permissions, b.action, actor, old))
        return response(
          { error: "You do not have permission for this action" },
          403,
        );
      if(b.action==='paymentBatch'){
        const payments=validateInput(()=>preparePaymentBatch(data,b.entity,actor));data.payments.push(...payments);after=payments;
      }else if(b.action==='undoPaymentBatch'){
        const batch=validateInput(()=>undoBatch(data,b.entity?.batchId));before=structuredClone(batch.payments);for(const p of batch.payments)p.deleted=true;after=structuredClone(batch.payments);
      }else if(b.action==='planAlternative'){
        const next=validateInput(()=>alternativePlan(data,b.entity?.sourceId,b.entity?.alternativeId,b.entity?.newId));before=data.activities.find(p=>p.id===b.entity.sourceId);data.activities=data.activities.map(p=>p.id===b.entity.sourceId?{...p,status:'Cancelled'}:p);data.activities.push(next);after=next;
      }else if(b.action==='expenseBatch'){
        const {ids,category,activity}=b.entity||{};
        if(!Array.isArray(ids)||!ids.length||ids.length>100||new Set(ids).size!==ids.length||ids.some((id:string)=>!data.expenses.some(x=>x.id===id&&!x.deleted)))throw new InputError('Select 1–100 current bills');
        if(category===undefined&&activity===undefined)throw new InputError('Choose a category or plan');
        if(category!==undefined&&!['Food','Transport','Activity','Shopping','Grocery','Accommodation','Other'].includes(category))throw new InputError('Invalid category');
        if(activity!==undefined&&(typeof activity!=='string'||activity&&!data.activities.some(a=>a.id===activity)))throw new InputError('Linked plan no longer exists');
        before=data.expenses.filter(x=>ids.includes(x.id));
        data.expenses=data.expenses.map(x=>ids.includes(x.id)?{...x,...(category!==undefined?{category}:{}),...(activity!==undefined?{activity}:{})}:x);after=data.expenses.filter(x=>ids.includes(x.id));
      }else if (b.action === "expense") {
        if((old?.agong||b.entity.agong)&&!a.owner&&!a.permissions.some(permission=>permission==='viewAll'||permission==='editAll'))
          return response({error:'Full workspace access is required to use Agong'},403);
        if(old&&!!old.agong!==!!b.entity.agong&&data.payments.some(p=>!p.deleted&&(!p.allocations||p.allocations.some(allocation=>allocation.expense===entity))))
          throw new InputError('Undo repayments linked to this expense before changing the payer to or from Agong');
        if(old?.supplierPayments&&JSON.stringify(old.supplierPayments)!==JSON.stringify(b.entity.supplierPayments)&&data.payments.some(p=>!p.deleted&&(!p.allocations||p.allocations.some(a=>a.expense===entity))))throw new InputError('Undo repayments linked to this bill before changing its supplier payments');
        if (old && (b.entity.paymentStatus || 'paid') !== 'paid' && (old.paymentStatus || 'paid') === 'paid' && data.payments.some(p => !p.deleted && (!p.allocations || p.allocations.some(a => a.expense === entity))))
          throw new InputError("Undo repayments linked to this expense before changing it to unpaid or prepaid");
        const expense: Expense = {
          ...b.entity,
          createdBy: old?.createdBy || actor,
          adjustmentLedger:old?.adjustmentLedger||old?.refunds?.length||old?.cancellation||b.entity.refunds?.length||b.entity.cancellation?true:undefined,
          deleted: originalAction==='restoreAudit'?!!b.entity.deleted:old?.deleted || false,
        };
        before = old || null;
        after = expense;
        data.expenses = old
          ? data.expenses.map((x) => (x.id === entity ? expense : x))
          : [...data.expenses, expense];
      } else if (
        b.action === "deleteExpense" ||
        b.action === "restoreExpense"
      ) {
        if (!old) throw new InputError("Expense not found");
        before = { ...old };
        old.deleted = b.action === "deleteExpense";
        after = { ...old };
      } else if (b.action === "payment") {
        if(b.entity?.batchId!==undefined||b.entity?.selectedExpenses!==undefined)throw new InputError('Use the selected-bill payment editor for batch repayments');
        const p = { ...b.entity, createdBy: actor, deleted: false };
        const outstanding =
          ledger(data).transfers.find((x) => x.from === p.from && x.to === p.to)
            ?.amount || 0;
        if (p.amount > outstanding)
          throw new InputError("Repayment exceeds the amount owed to this person");
        p.simplified=false;
        p.allocations = validateInput(()=>paymentAllocations(data, p.from, p.to, p.amount));
        data.payments.push(p);
        after = p;
      } else if (b.action === "undoPayment") {
        const p = data.payments.find((x) => x.id === entity);
        if (!p) throw new InputError("Payment not found");
        before = { ...p };
        p.deleted = true;
        after = { ...p };
      } else if (b.action === "planBasics") {
        before={destination:data.destination,start:data.start,end:data.end};
        const x=b.entity;
        if(typeof x.destination!=='string'||x.destination.length>200||!/^\d{4}-\d{2}-\d{2}$/.test(x.start)||!/^\d{4}-\d{2}-\d{2}$/.test(x.end)||x.end<x.start||Date.parse(x.end)-Date.parse(x.start)>366*86400000)throw new InputError('Choose valid trip dates (up to one year)');
        Object.assign(data,{destination:x.destination,start:x.start,end:x.end,...(x.timeZone!==undefined?{timeZone:x.timeZone}:{})});after=b.entity;
      } else if (b.action === "planChecklist") {
        if(!Array.isArray(b.entity.tasks))throw new InputError('Invalid checklist');
        before=data.checklist||[];data.checklist=b.entity.tasks;after=data.checklist;
      } else if (b.action === "planOrder") {
        const ids=b.entity.ids;
        if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some((id:string)=>!data.activities.some(a=>a.id===id)))throw new InputError('Invalid itinerary order');
        before=data.activities.map(a=>({id:a.id,order:a.order}));
        data.activities=data.activities.map(a=>ids.includes(a.id)?{...a,order:ids.indexOf(a.id)}:a);after=data.activities.map(a=>({id:a.id,order:a.order}));
      } else if (b.action === "activity") {
        before = data.activities.find((x) => x.id === entity) || null;
        data.activities = before
          ? data.activities.map((x) => (x.id === entity ? b.entity : x))
          : [...data.activities, b.entity];
        after = b.entity;
      } else if (b.action === "deleteActivity") {
        before = data.activities.find((x) => x.id === entity) || null;
        data.activities = data.activities.filter((x) => x.id !== entity).map(x=>{if(x.alternativeOf===entity){x={...x};delete x.alternativeOf;delete x.alternativeKey;}
          const next={...x};if(next.pairedFlight===entity)delete next.pairedFlight;
          if(next.travelFrom===entity){delete next.travelFrom;delete next.travelMinutes;delete next.bufferMinutes;delete next.travelMode}
          return next;
        });
      } else if (b.action === "person") {
        before = data.people.find((x) => x.id === entity) || null;
        data.people = before
          ? data.people.map((x) => (x.id === entity ? b.entity : x))
          : [...data.people, b.entity];
        after = b.entity;
      } else if (b.action === "deleteGroup") {
        before=data.groups.find(g=>g.id===entity)||null;
        if(!before)throw new InputError('Group not found');
        data.groups=data.groups.filter(g=>g.id!==entity);
      } else if (b.action === "group") {
        if (
          !b.entity.name ||
          !b.entity.people?.length ||
          b.entity.people.some(
            (p: string) => !data.people.some((x) => x.id === p),
          )
        )
          throw new InputError("Choose group name and people");
        before = data.groups.find((x) => x.id === entity) || null;
        data.groups = before
          ? data.groups.map((x) => (x.id === entity ? b.entity : x))
          : [...data.groups, b.entity];
        after = b.entity;
      }
    }
    validateInput(()=>validateEvent(data));
    data.audit.push({
      id: crypto.randomUUID(),
      actor,
      date: new Date().toISOString(),
      action: originalAction,
      ...(originalAction==='restoreAudit'?{restoredAction:b.action}:{}),
      entity,
      before,
      after,
    });
    // Keep the newest AUDIT_KEEP entries whole. Older entries keep id/actor/date/action/entity
    // (used for idempotency and history lists) and move their before/after copies to
    // trip_audit_archive in the same batch, so the space row stops growing with every edit.
    const archivedAudit = compactAudit(data);
    if (new TextEncoder().encode(JSON.stringify(data)).byteLength > 1900000)
      throw new InputError("Event is full. Export a backup and create a new event.");
    const changes: {kind:string;recordId:string;members:string}[] = [];
    if(['paymentBatch','undoPaymentBatch'].includes(b.action))for(const p of after as import('@/lib/ledger').Payment[])changes.push({kind:'payment',recordId:p.id,members:JSON.stringify([p.from,p.to])});
    if(b.action==='expenseBatch')for(const x of after as Expense[])changes.push({kind:'expense',recordId:x.id,members:JSON.stringify([...new Set([...(x.payLater?.feePeople||[]),...x.items.flatMap(i=>i.people),...x.payers.map(p=>p.person),...(x.supplierPayments||[]).map(p=>p.person),...(x.treat?[x.treat]:[]),...(x.voucherOwner?[x.voucherOwner]:[])])])});
    const expenseParticipants = (x?: Expense) => x ? [
      ...(x.payLater?.feePeople||[]),...x.items.flatMap(item => item.people), ...x.payers.map(p => p.person), ...(x.supplierPayments||[]).map(p=>p.person),
      ...(x.treat ? [x.treat] : []), ...(x.voucherOwner ? [x.voucherOwner] : []),
    ] : [];
    if (['expense','deleteExpense','restoreExpense'].includes(b.action)) {
      const current = data.expenses.find(x => x.id === entity);
      changes.push({kind:'expense',recordId:entity,members:JSON.stringify([...new Set([...expenseParticipants(old),...expenseParticipants(current)])])});
    }
    if (['payment','undoPayment'].includes(b.action)) {
      const p = data.payments.find(x => x.id === entity);
      if (p) changes.push({kind:'payment',recordId:entity,members:JSON.stringify([p.from,p.to])});
    }
    if(b.action==='restoreCheckpoint'){
      const previous: Event = JSON.parse(row.data);
      const previousBills = new Map(previous.expenses.map(x => [x.id, x]));
      const previousPayments = new Map((previous.payments ?? []).map(x => [x.id, x]));
      for (const x of data.expenses) {
        const members = new Set([...expenseParticipants(x), ...expenseParticipants(previousBills.get(x.id))]);
        changes.push({kind:'expense',recordId:x.id,members:JSON.stringify([...members])});
      }
      for (const x of data.payments) {
        const prior = previousPayments.get(x.id);
        const members = new Set([x.from, x.to]);
        if (prior) {
          members.add(prior.from);
          members.add(prior.to);
        }
        changes.push({kind:'payment',recordId:x.id,members:JSON.stringify([...members])});
      }
    }
    if(new TextEncoder().encode(JSON.stringify(changes)).byteLength>1900000)throw new InputError('Recovery change history is too large. Download the backup and use the separate import workflow.');
    const now = new Date().toISOString(),mutation=crypto.randomUUID();
    const results = await db.batch([
      db.prepare('UPDATE trips SET data=?,revision=revision+1,mutation_id=? WHERE id=? AND revision=?')
        .bind(JSON.stringify(data),mutation,row.id,b.revision),
      db.prepare("UPDATE payable_delivery SET revision=revision+1,next_attempt=0 WHERE id='payables' AND EXISTS(SELECT 1 FROM trips WHERE id=? AND revision=? AND mutation_id=?)").bind(row.id,b.revision+1,mutation),
      ...(recoverySnapshot?[db.prepare('INSERT OR IGNORE INTO trip_checkpoints(id,trip,revision,data,checksum,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM trips WHERE id=? AND revision=? AND mutation_id=?)').bind(recoverySnapshot.id,row.id,row.revision,row.data,recoverySnapshot.checksum,now,row.id,b.revision+1,mutation),db.prepare('DELETE FROM trip_checkpoints WHERE trip=? AND id NOT IN (SELECT id FROM trip_checkpoints WHERE trip=? ORDER BY revision DESC LIMIT 5) AND EXISTS(SELECT 1 FROM trips WHERE id=? AND revision=? AND mutation_id=?)').bind(row.id,row.id,row.id,b.revision+1,mutation)]:[]),
      db.prepare("INSERT INTO sync_changes(trip,kind,record_id,members,changed_at) SELECT ?,json_extract(value,'$.kind'),json_extract(value,'$.recordId'),json_extract(value,'$.members'),? FROM json_each(?) WHERE EXISTS (SELECT 1 FROM trips WHERE id=? AND revision=? AND mutation_id=?)").bind(row.id,now,JSON.stringify(changes),row.id,b.revision+1,mutation),
      ...(archivedAudit.length?[db.prepare("INSERT OR IGNORE INTO trip_audit_archive(trip,id,entry) SELECT ?,json_extract(value,'$.id'),value FROM json_each(?) WHERE EXISTS (SELECT 1 FROM trips WHERE id=? AND revision=? AND mutation_id=?)").bind(row.id,JSON.stringify(archivedAudit),row.id,b.revision+1,mutation)]:[]),
    ]);
    const result = results[0];
    if (!result.meta.changes&&adding&&(replay?.attempt||0)<3)return postTrip(r,context,{body:sent,attempt:(replay?.attempt||0)+1});
    if (!result.meta.changes)
      return response(
        {
          error:
            "Someone updated this event. Refresh and review before saving.",
        },
        409,
      );
    return response({ ok: true,revision:b.revision+1,...(b.action==='paymentBatch'?{count:(after as unknown[]).length}:{}) });
  } catch (e) {
    if(e instanceof InputError)return response({error:e.message},400);
    if(e instanceof SyntaxError)return response({error:'Check the submitted JSON'},400);
    if(e instanceof RequestTooLarge)return response({error:'Request too large'},413);
    throw e;
  }
}
/** Replaces archived placeholders with their full entries from trip_audit_archive. */
export async function withArchivedAudit(db: any, trip: string, entries: Event["audit"]) {
  if (!entries.some((x) => x.archived)) return entries;
  // Only recent history is ever displayed; don't load a long archive to show it.
  const wanted = entries.slice(-600).filter((x) => x.archived).map((x) => x.id);
  const rows: any = await db.prepare("SELECT id,entry FROM trip_audit_archive WHERE trip=? AND id IN (SELECT value FROM json_each(?))").bind(trip, JSON.stringify(wanted)).all();
  const full = new Map<string, any>((rows.results || []).map((r: any) => [r.id, JSON.parse(r.entry)]));
  return entries.map((x) => (x.archived && full.has(x.id) ? { ...full.get(x.id), archived: false } : x));
}
export const AUDIT_KEEP = 150;
/** Full before/after copies kept in the space row. A checklist edit can be 20 KB, so a count alone is not enough. */
export const AUDIT_BYTES = 200_000;
const AUDIT_MIN = 5;
/** Strips before/after from older audit entries (by count or size) and returns the full originals to archive. */
export function compactAudit(data: Event) {
  const moving = new Set<number>(), encoder = new TextEncoder();
  let kept = 0, bytes = 0, full = false;
  for (let index = data.audit.length - 1; index >= 0; index--) {
    const entry = data.audit[index];
    // Old Agong batches are reconstructed from these entries, and they are small: keep them whole.
    if (entry.archived || entry.action === 'agongContribution') continue;
    if (!full) {
      const size = encoder.encode(JSON.stringify(entry)).byteLength;
      if (kept < AUDIT_MIN || index >= data.audit.length - AUDIT_KEEP && bytes + size <= AUDIT_BYTES) { kept++; bytes += size; continue; }
      full = true;
    }
    moving.add(index);
  }
  if (!moving.size) return [] as Event["audit"];
  const moved: Event["audit"] = [];
  data.audit = data.audit.map((entry, index) => {
    if (!moving.has(index)) return entry;
    moved.push(entry);
    return { id: entry.id, actor: entry.actor, date: entry.date, action: entry.action, entity: entry.entity, ...(entry.restoredAction ? { restoredAction: entry.restoredAction } : {}), before: null, after: null, archived: true };
  });
  return moved;
}
export async function hashPin(pin: string, salt: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations: 100000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits))
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
}
