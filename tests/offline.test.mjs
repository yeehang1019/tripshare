import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function worker(){
 const stores=new Map(),listeners={},posted=[];let network=async()=>new Response('ok');
 const open=async name=>{if(!stores.has(name))stores.set(name,new Map());const m=stores.get(name),key=k=>new URL(typeof k==='string'?k:k.url,'https://app.test').href;return {async put(k,v){m.set(key(k),v)},async match(k){return m.get(key(k))?.clone()},async keys(){return [...m.keys()].map(url=>({url}))},async delete(k){return m.delete(key(k))},async add(k){m.set(key(k),await network(k))},async addAll(list){for(const k of list)await this.add(k)}}};
 const caches={open,async delete(n){return stores.delete(n)},async keys(){return [...stores.keys()]},async match(k){for(const n of stores.keys()){const hit=await (await open(n)).match(k);if(hit)return hit}}};
 const self={location:{origin:'https://app.test'},addEventListener:(t,f)=>listeners[t]=f,skipWaiting(){},clients:{async get(){return {postMessage:m=>posted.push(m)}},async claim(){}}};
 vm.runInNewContext(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),{self,caches,fetch:(...a)=>network(...a),Response,Headers,URL,Date,Promise});
 const request=(path,extra={})=>({url:'https://app.test'+path,method:'GET',mode:'cors',redirect:'follow',...extra});
 const send=async(path,extra)=>{let reply;const waits=[];listeners.fetch({request:request(path,extra),clientId:'c',respondWith:p=>reply=p,waitUntil:p=>waits.push(p)});const r=reply&&await reply;await Promise.all(waits);return r};
 const message=async data=>{let done;listeners.message({data,waitUntil:p=>done=p});await done};
 return {send,message,posted,stores,set:f=>network=f};
}
const basic=(body,init)=>{const r=new Response(body,init);Object.defineProperty(r,'type',{value:'basic'});const clone=r.clone.bind(r);r.clone=()=>{const c=clone();Object.defineProperty(c,'type',{value:'basic'});return c};return r};
const down=async()=>{throw new TypeError('offline')};

test('Saved data and pages are used only when the network fails',async()=>{
 const w=worker();w.set(async()=>basic('one'));
 await w.send('/api/me');await w.send('/?section=settle',{mode:'navigate',redirect:'manual'});
 w.set(async()=>basic('two'));assert.equal(await (await w.send('/api/me')).text(),'two');
 w.set(async()=>basic('{}',{status:503}));assert.equal((await w.send('/api/me')).status,503);
 w.set(down);const saved=await w.send('/api/me');assert.equal(await saved.text(),'two');assert.ok(saved.headers.get('X-Offline-Copy'));assert.equal(w.posted.at(-1).type,'offline-copy');
 assert.equal(await (await w.send('/?section=me',{mode:'navigate',redirect:'manual'})).text(),'one');
 await assert.rejects(w.send('/?group=x',{mode:'navigate',redirect:'manual'}),/offline/);
 await assert.rejects(w.send('/api/workspace'),/offline/);
});

test('Writes, the sign-in check and the export are never served by the worker',async()=>{
 const w=worker();assert.equal(await w.send('/api/trips',{method:'POST'}),undefined);
 assert.equal(await w.send('/api/preferences',{redirect:'manual'}),undefined);
 assert.equal(await w.send('/api/export'),undefined);
});

test('A different account or signing out clears what was saved',async()=>{
 const w=worker();w.set(async()=>basic('[]'));
 await w.message({type:'prepare',account:'a',urls:[]});await w.send('/api/trips?group=private');
 await w.message({type:'prepare',account:'b',urls:[]});
 w.set(down);await assert.rejects(w.send('/api/trips?group=private'),/offline/);
 await w.send('/cdn-cgi/access/logout',{mode:'navigate'});await assert.rejects(w.send('/api/me'),/offline/);
});
