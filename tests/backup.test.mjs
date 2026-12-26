import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';
import {backupDatabase} from '../lib/backup.ts';
test('Daily backup stores every table except login sessions and prunes copies older than 30 days',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec("CREATE TABLE trips(id TEXT,data TEXT);CREATE TABLE sessions(token TEXT);INSERT INTO trips VALUES('t','{}');INSERT INTO sessions VALUES('secret')");
 const db={prepare:q=>({q,async all(){return {results:sql.prepare(q).all()}}}),async batch(list){return list.map(s=>({results:sql.prepare(s.q).all()}))}};
 const stored=new Map([['daily/2026-10-01.json','old'],['daily/2026-12-20.json','recent']]);
 const bucket={async put(k,v){stored.set(k,v)},async list(){return {objects:[...stored.keys()].map(key=>({key}))}},async delete(keys){for(const k of keys)stored.delete(k)}};
 const result=await backupDatabase(db,bucket,new Date('2026-12-26T19:00:00Z'));
 assert.deepEqual(result,{key:'daily/2026-12-26.json',tables:1,removed:1});
 assert.deepEqual([...stored.keys()].sort(),['daily/2026-12-20.json','daily/2026-12-26.json']);
 const saved=JSON.parse(stored.get(result.key));assert.equal(saved.tables.trips.rows[0].id,'t');assert.equal(saved.tables.sessions,undefined);assert.doesNotMatch(stored.get(result.key),/secret/);sql.close();
});
