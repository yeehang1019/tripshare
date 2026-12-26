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
import {snapshotSpace} from '../lib/backup.ts';
import {restoreStatements} from '../lib/restore.mjs';
test('A deleted space is copied first and its backup restores only that space',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec("CREATE TABLE trips(id TEXT PRIMARY KEY,data TEXT);CREATE TABLE grants(id TEXT PRIMARY KEY,trip TEXT);CREATE TABLE members(id TEXT,trip TEXT);CREATE TABLE shares(token TEXT,trip TEXT);CREATE TABLE trip_audit_archive(trip TEXT,id TEXT)");
 sql.prepare('INSERT INTO trips VALUES(?,?)').run('a',JSON.stringify({name:"O'Brien trip"}));sql.prepare('INSERT INTO trips VALUES(?,?)').run('b','{"name":"Other"}');sql.exec("INSERT INTO grants VALUES('g','a')");
 const db={prepare:q=>({bind:(...a)=>({q,a})}),async batch(list){return list.map(s=>({results:sql.prepare(s.q).all(...s.a)}))}};
 let saved;await snapshotSpace(db,{async put(k,v){saved=JSON.parse(v)}},'a');
 assert.equal(saved.tables.trips.rows.length,1);
 sql.exec("DELETE FROM trips WHERE id='a';DELETE FROM grants");
 for(const statement of restoreStatements(saved,"O'Brien trip"))sql.exec(statement);
 assert.deepEqual(sql.prepare('SELECT id FROM trips ORDER BY id').all().map(r=>r.id),['a','b']);
 assert.equal(sql.prepare('SELECT trip FROM grants').get().trip,'a');
 assert.throws(()=>restoreStatements(saved,'Missing'),/No space/);sql.close();
});
