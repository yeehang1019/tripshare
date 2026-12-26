// Turns a backup snapshot back into SQL. Nothing here touches a database.
const literal=v=>v===null||v===undefined?'NULL':typeof v==='number'?String(v):`'${String(v).replaceAll("'","''")}'`;
const quote=n=>`"${n.replaceAll('"','""')}"`;
const PER_SPACE=['trips','grants','members','shares','trip_audit_archive','trip_checkpoints','trip_private_preferences','payout_cards','member_invitations'];

/** Every table, or only the rows of one space when `space` (name or id) is given. */
export function restoreStatements(snapshot,space){
 let only=null;
 if(space){
  const hits=snapshot.tables.trips.rows.filter(r=>r.id===space||JSON.parse(r.data).name===space);
  if(hits.length!==1)throw Error(hits.length?`More than one space is named "${space}"; use its id`:`No space "${space}" in this backup`);
  only=hits[0].id;
 }
 const statements=[];
 for(const [table,{rows}] of Object.entries(snapshot.tables)){
  if(table==='d1_migrations'||only&&!PER_SPACE.includes(table))continue;
  for(const row of rows){
   if(only&&row[table==='trips'?'id':'trip']!==only)continue;
   const columns=Object.keys(row);
   statements.push(`INSERT OR REPLACE INTO ${quote(table)}(${columns.map(quote).join(',')}) VALUES(${columns.map(c=>literal(row[c])).join(',')});`);
  }
 }
 return statements;
}
