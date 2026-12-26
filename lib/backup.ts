// Daily D1 → Workers KV snapshot. Read-only against the database.
const KEEP_DAYS=30;
const PREFIX='daily/';
// Login tokens are useless after a restore and should not be copied around.
const SKIPPED=new Set(['sessions']);

// A space delete is permanent in D1, so its rows are copied out first. Same shape as the daily snapshot.
export async function snapshotSpace(db:any,store:any,id:string,now=new Date()){
 const names=['trips','grants','members','shares','trip_audit_archive'];
 const reads=await db.batch(names.map(n=>db.prepare(`SELECT * FROM ${n} WHERE ${n==='trips'?'id':'trip'}=?`).bind(id)));
 const snapshot={createdAt:now.toISOString(),tables:Object.fromEntries(names.map((n,i)=>[n,{rows:reads[i].results}]))};
 const key=`deleted/${now.toISOString().slice(0,10)}-${id}.json`;
 await store.put(key,JSON.stringify(snapshot),{expirationTtl:KEEP_DAYS*86400});
 return key;
}

export async function backupDatabase(db:any,store:any,now=new Date()){
 const found=await db.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' ORDER BY name").all();
 const tables=(found.results as {name:string;sql:string}[]).filter(t=>!/^(sqlite_|_cf_)/.test(t.name)&&!SKIPPED.has(t.name));
 // One batch is one transaction, so every table is read from the same moment.
 const reads=await db.batch(tables.map(t=>db.prepare(`SELECT * FROM "${t.name.replaceAll('"','""')}"`)));
 const snapshot={createdAt:now.toISOString(),tables:Object.fromEntries(tables.map((t,i)=>[t.name,{sql:t.sql,rows:reads[i].results}]))};
 const key=`${PREFIX}${now.toISOString().slice(0,10)}.json`;
 // KV drops each copy by itself once it is older than the retention period.
 await store.put(key,JSON.stringify(snapshot),{expirationTtl:KEEP_DAYS*86400});
 return {key,tables:tables.length};
}
