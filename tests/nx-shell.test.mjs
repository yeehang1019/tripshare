import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url)),vite=await createServer({appType:'custom',configFile:false,root,resolve:{alias:{'@':root}},server:{middlewareMode:true,hmr:false,watch:null}});after(()=>vite.close());
const {messages}=await vite.ssrLoadModule('/lib/i18n-messages.ts');
const {detectLang,translate}=await vite.ssrLoadModule('/lib/i18n.ts');
const pages=await vite.ssrLoadModule('/app/nx/pages.tsx');
const {LangProvider}=await vite.ssrLoadModule('/app/nx/i18n.tsx');
const wrap=el=>renderToStaticMarkup(React.createElement(LangProvider,null,el));

test('Chinese and English catalogues have exactly the same keys and placeholders',()=>{
 const zh=Object.keys(messages.zh).sort(),en=Object.keys(messages.en).sort();assert.deepEqual(en,zh);
 for(const k of zh){const ph=s=>(s.match(/\{\w+\}/g)||[]).sort().join();assert.equal(ph(messages.en[k]),ph(messages.zh[k]),k);assert.ok(messages.zh[k].trim()&&messages.en[k].trim(),k)}
});
test('Every static message key used by the new screens exists',()=>{
 const used=new Set();for(const f of readdirSync(new URL('../app/nx/',import.meta.url)).filter(f=>f.endsWith('.tsx'))){const src=readFileSync(new URL('../app/nx/'+f,import.meta.url),'utf8');for(const m of src.matchAll(/\bt\('([\w.]+)'/g))used.add(m[1]);for(const m of src.matchAll(/'((?:done|err)\.[\w]+)'/g))used.add(m[1])}
 for(const k of used)assert.ok(k in messages.zh,'missing '+k);
 // dynamic families
 for(const c of ['餐饮','购物','交通','居住','账单','娱乐','健康','工资','奖金','兼职','卖东西','其他'])assert.ok('cat.'+c in messages.zh,c);
 for(const k of ['expense','income','refund'])assert.ok('kind.'+k in messages.zh);for(const k of ['weekly','fortnightly','semimonthly','monthly','yearly'])assert.ok('freq.'+k in messages.zh);
});
test('Language detection: stored choice wins, then browser, then Chinese; unknown keys fall back safely',()=>{
 assert.equal(detectLang('en',['zh-CN']),'en');assert.equal(detectLang(null,['fr-FR','en-GB']),'zh');assert.equal(detectLang(null,['zh-TW']),'zh');assert.equal(detectLang('xx',[]),'zh');
 assert.equal(translate('en','home.vsUp',{n:5}),'5% more than the same days last month');assert.equal(translate('zh','spaces.people',{n:3}),'3 人');
});
const me=(over={})=>({today:'2026-12-26',transactions:[{id:'t1',owner:'a',title:'Lunch =cmd',amount:1250,currency:'MYR',kind:'expense',category:'餐饮',date:'2026-12-20',note:'',rule_id:null,occurrence:null,deleted:0,created_at:''},{id:'t2',owner:'a',title:'Salary',amount:500000,currency:'MYR',kind:'income',category:'工资',date:'2026-12-25',note:'',rule_id:'r1',occurrence:'2026-12-25',deleted:0,created_at:''}],truncated:false,rules:[{id:'r1',owner:'a',title:'Rent',amount:120000,currency:'MYR',kind:'expense',category:'居住',start:'2026-10-01',frequency:'monthly',month_days:'',revision:0,mode:'fixed',status:'active',processed_through:'2026-12-26',created_at:''}],budgets:[{owner:'a',month:'2026-12',currency:'MYR',category:'all',amount:1000}],occurrences:[],due:[{id:'r1:2026-12-01',owner:'a',rule_id:'r1',due:'2026-12-01',status:'due',title:'Rent',amount:120000,currency:'MYR',kind:'expense',category:'居住'}],...over});
const noop=()=>{};
test('Home shows owe/owed per currency, month spend, due items and recent entries',()=>{
 const spaces={records:[],balances:[{id:'s',name:'Trip',kind:'trip',currency:'MYR',me:'YH',pay:2500,receive:0,owe:[{name:'ET',amount:2500}],owed:[]},{id:'s2',name:'Flat',kind:'daily',currency:'SGD',me:'YH',pay:0,receive:900,owe:[],owed:[]}]};
 const html=wrap(React.createElement(pages.HomePage,{spaces:{...spaces,records:[]},me:me(),go:noop,onSettle:noop,onOpenDue:noop,onEdit:noop}));
 assert.match(html,/你欠别人/);assert.match(html,/RM 25\.00/);assert.match(html,/SGD 9\.00/);assert.match(html,/RM 12\.50/);assert.match(html,/Rent/);assert.match(html,/Lunch =cmd/);assert.doesNotMatch(html,/RM 34\.00/);
});
test('Home and Settle show loading skeletons instead of zeros before data arrives',()=>{
 const html=wrap(React.createElement(pages.HomePage,{spaces:null,me:null,go:noop,onSettle:noop,onOpenDue:noop,onEdit:noop}));assert.match(html,/nx-skel/);assert.doesNotMatch(html,/RM 0\.00/);
 assert.match(wrap(React.createElement(pages.SettlePage,{spaces:null})),/nx-skel/);
});
test('Settle lists counterparties per space and warns about unconfirmed identity',()=>{
 const rec=[{id:'s',person:'p',data:{people:[{id:'p'}]}},{id:'u',person:'',data:{people:[{id:'p'}]}}];
 const html=wrap(React.createElement(pages.SettlePage,{spaces:{records:rec,balances:[{id:'s',name:'Trip',kind:'trip',currency:'THB',me:'YH',pay:1000,receive:300,owe:[{name:'ET',amount:1000}],owed:[{name:'YC',amount:300}]}]}}));
 assert.match(html,/你付给 ET/);assert.match(html,/YC 付给你/);assert.match(html,/THB 10\.00/);assert.match(html,/1 个空间还没确认身份/);assert.match(html,/group=s&amp;tab=settle/);
});
test('Me overview: month totals, budget progress, accessible controls; records escape titles',()=>{
 const html=wrap(React.createElement(pages.MePage,{me:me(),initialTab:'overview',csvHref:'/api/me?format=csv',onEdit:noop,onOpenDue:noop,onRule:noop,onNewRule:noop,onBudget:noop,onSkip:noop,onRestore:noop,onRuleStatus:noop}));
 assert.match(html,/role="progressbar"/);assert.match(html,/aria-valuenow="100"/);assert.match(html,/nx-bar over/);assert.match(html,/role="tablist"/);assert.match(html,/RM 12\.50/);
 const hostile=wrap(React.createElement(pages.HomePage,{spaces:{records:[],balances:[]},me:me({transactions:[{...me().transactions[0],title:'<img src=x onerror=alert(1)>'}]}),go:noop,onSettle:noop,onOpenDue:noop,onEdit:noop}));
 assert.doesNotMatch(hostile,/<img src=x/);assert.match(hostile,/&lt;img/);
});
test('The bare address opens the new shell; any space or legacy link still opens the space',async()=>{
 const {isSpaceAddress}=await vite.ssrLoadModule('/lib/app-route.ts');
 const inSpace=query=>isSpaceAddress(new URLSearchParams(query));
 assert.equal(inSpace(''),false);assert.equal(inSpace('section=settle'),false);
 for(const k of ['space','group','simple','activity','tab','view','new','invite'])assert.equal(inSpace(k+'=x'),true,k);
 assert.match(readFileSync(new URL('../app/app-root.tsx',import.meta.url),'utf8'),/GlobalApp/);
});

test('Home trip card picks the current trip, then the next, then the last one', async () => {
  const { featuredTrip } = await vite.ssrLoadModule('/lib/space-balances.ts');
  const trip = (id, start, end) => ({ id, person: 'p', data: { kind: 'trip', start, end } });
  const all = [trip('old', '2026-01-01', '2026-01-03'), trip('next', '2027-02-01', '2027-02-05'), trip('now', '2026-12-26', '2026-12-30')];
  assert.deepEqual([featuredTrip(all, '2026-12-27').record.id, featuredTrip(all, '2026-12-27').days], ['now', 2]);
  assert.equal(featuredTrip(all.slice(0, 2), '2026-12-27').record.id, 'next');
  assert.equal(featuredTrip(all.slice(0, 1), '2026-12-27').state, 'past');
  assert.equal(featuredTrip([], '2026-12-27'), null);
});
