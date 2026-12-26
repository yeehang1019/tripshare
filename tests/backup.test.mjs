import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';
import {backupDatabase} from '../lib/backup.ts';
test('Daily backup stores every table except login sessions and expires each copy after 30 days',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec("CREATE TABLE trips(id TEXT,data TEXT);CREATE TABLE sessions(token TEXT);INSERT INTO trips VALUES('t','{}');INSERT INTO sessions VALUES('secret')");
 const db={prepare:q=>({q,async all(){return {results:sql.prepare(q).all()}}}),async batch(list){return list.map(s=>({results:sql.prepare(s.q).all()}))}};
 const stored=new Map(),options=[];
 const store={async put(k,v,o){stored.set(k,v);options.push(o)}};
 const result=await backupDatabase(db,store,new Date('2026-12-26T19:00:00Z'));
 assert.deepEqual(result,{key:'daily/2026-12-26.json',tables:1});
 assert.deepEqual(options,[{expirationTtl:30*86400}]);
 const saved=JSON.parse(stored.get(result.key));assert.equal(saved.tables.trips.rows[0].id,'t');assert.equal(saved.tables.sessions,undefined);assert.doesNotMatch(stored.get(result.key),/secret/);sql.close();
});
