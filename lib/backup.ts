// Daily D1 → R2 snapshot. Read-only against the database.
const KEEP_DAYS=30;
const PREFIX='daily/';
// Login tokens are useless after a restore and should not be copied around.
const SKIPPED=new Set(['sessions']);

export async function backupDatabase(db:any,bucket:any,now=new Date()){
 const found=await db.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' ORDER BY name").all();
 const tables=(found.results as {name:string;sql:string}[]).filter(t=>!/^(sqlite_|_cf_)/.test(t.name)&&!SKIPPED.has(t.name));
 // One batch is one transaction, so every table is read from the same moment.
 const reads=await db.batch(tables.map(t=>db.prepare(`SELECT * FROM "${t.name.replaceAll('"','""')}"`)));
 const snapshot={createdAt:now.toISOString(),tables:Object.fromEntries(tables.map((t,i)=>[t.name,{sql:t.sql,rows:reads[i].results}]))};
 const key=`${PREFIX}${now.toISOString().slice(0,10)}.json`;
 await bucket.put(key,JSON.stringify(snapshot),{httpMetadata:{contentType:'application/json'}});
 // Old copies are removed only after today's one is safely stored.
 const cutoff=`${PREFIX}${new Date(now.getTime()-KEEP_DAYS*86400000).toISOString().slice(0,10)}.json`;
 const listed=await bucket.list({prefix:PREFIX});
 const expired=listed.objects.map((o:{key:string})=>o.key).filter((k:string)=>k<cutoff);
 if(expired.length)await bucket.delete(expired);
 return {key,tables:tables.length,removed:expired.length};
}
