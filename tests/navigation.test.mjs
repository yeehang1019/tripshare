import test,{after} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import {createServer} from 'vite';import {fileURLToPath} from 'node:url';
import {routes,readRoute,writeRoute,primaryTab,navLabel,orderDestinations} from '../lib/navigation.ts';
const owner=['Dashboard','Itinerary','Expenses','Settlement','Checklist','Simple itinerary','My spending','Tools','People & Access','Settings','More'],member=['My spending','More'];
test('Every destination round-trips without losing group/hash; denied and invalid routes safely fall back',()=>{
 for(const tab of owner){const url=writeRoute(new URL('https://trip.test/?space=money&group=g#invite=kept'),tab);assert.equal(readRoute(url.searchParams,owner),tab);assert.equal(url.searchParams.get('group'),'g');assert.equal(url.searchParams.get('space'),null);assert.equal(url.hash,'#invite=kept')}
 for(const denied of ['people','settings','tools','checklist','preview'])assert.equal(readRoute(new URLSearchParams('tab=more&view='+denied),member),'My spending');
 assert.equal(readRoute(new URLSearchParams('tab=not-valid'),owner),'Dashboard');assert.equal(primaryTab('Settings'),'More');assert.equal(primaryTab('Itinerary'),'Itinerary');
});
test('Legacy Trip and Money links still open the right page',()=>{
 const read=q=>readRoute(new URLSearchParams(q),owner);
 assert.equal(read('space=trip&tab=overview'),'Dashboard');assert.equal(read('space=money&tab=home'),'Dashboard');assert.equal(read('space=trip&tab=more'),'More');
 assert.equal(read('space=trip&tab=itinerary'),'Itinerary');assert.equal(read('space=trip&tab=more&view=checklist'),'Checklist');assert.equal(read('space=trip&simple=1'),'Simple itinerary');assert.equal(read('space=trip&activity=a1'),'Itinerary');
 assert.equal(read('space=money&tab=settle'),'Settlement');assert.equal(read('space=money&tab=more&view=tools'),'Tools');
 assert.equal(readRoute(new URLSearchParams('tab=overview'),['Simple itinerary']),'Simple itinerary');
});
test('Labels and ordering are shared by sidebar and bottom bar',()=>{assert.equal(navLabel('Dashboard'),'Overview');assert.equal(navLabel('Settlement'),'Settle up');assert.deepEqual(orderDestinations(['More','Expenses','Dashboard','Itinerary']),['Dashboard','Itinerary','Expenses','More']);assert.ok(Object.keys(routes).every(k=>owner.includes(k)))});
const root=fileURLToPath(new URL('..',import.meta.url)),vite=await createServer({appType:'custom',configFile:false,root,resolve:{alias:{'@':root}},server:{middlewareMode:true,hmr:false,watch:null}});after(()=>vite.close());
const nav=await vite.ssrLoadModule('/app/workspace-navigation.tsx');
test('Trips get five primary destinations, everyday groups four; pending dot and active More are accessible',()=>{
 const trip=renderToStaticMarkup(React.createElement(nav.BottomNav,{tab:'Settings',allowed:owner,onNavigate(){},pending:1}));assert.equal((trip.match(/<button/g)||[]).length,5);assert.match(trip,/aria-current="page"/);assert.match(trip,/1 payment to settle/);for(const l of ['Overview','Itinerary','Expenses','Settle up','More'])assert.match(trip,new RegExp('>'+l+'<'));
 const daily=renderToStaticMarkup(React.createElement(nav.BottomNav,{tab:'Dashboard',allowed:owner.filter(t=>!['Itinerary','Checklist','Simple itinerary'].includes(t)),onNavigate(){}}));assert.equal((daily.match(/<button/g)||[]).length,4);assert.doesNotMatch(daily,/Itinerary/);
 const more=renderToStaticMarkup(React.createElement(nav.MoreMenu,{allowed:member,onNavigate(){}}));assert.match(more,/My spending/);assert.doesNotMatch(more,/People &amp; Access|Settings|Money tools|Checklist|Preview member view/);
 const full=renderToStaticMarkup(React.createElement(nav.MoreMenu,{allowed:owner,onNavigate(){}}));for(const l of ['Checklist','Preview member view','My spending','Money tools','People &amp; Access','Settings'])assert.match(full,new RegExp(l));
});
test('Auth return allowlist retains new tab/view and old space/activity/simple links',()=>{const page=readFileSync(new URL('../app/page.tsx',import.meta.url),'utf8');for(const field of ['space','group','simple','activity','tab','view'])assert.match(page,new RegExp("'"+field+"'"));});
test('Loading navigation shows four disabled destinations before access resolves; member destinations stay scoped afterward',()=>{
 const loading=renderToStaticMarkup(React.createElement(nav.BottomNav,{tab:'Dashboard',allowed:['More'],loading:true,onNavigate(){}}));assert.equal((loading.match(/<button/g)||[]).length,4);assert.equal((loading.match(/disabled=""/g)||[]).length,4);
 const scoped=renderToStaticMarkup(React.createElement(nav.BottomNav,{tab:'My spending',allowed:member,onNavigate(){}}));assert.doesNotMatch(scoped,/>Expenses<|>Settle up<|>Itinerary</);
});
