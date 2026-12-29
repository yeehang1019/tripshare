import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';

const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',resolve:{alias:{'@':new URL('..',import.meta.url).pathname.replace(/^\/([A-Z]:)/,'$1')}}});
test.after(()=>vite.close());

test('screen dates follow the language and add the year only when it differs',async()=>{
  const {dayText}=await vite.ssrLoadModule('/lib/day-format.ts');
  const now=new Date('2026-12-27T00:00:00Z');
  assert.equal(dayText('2026-12-05',true,now),'12月5日');
  assert.equal(dayText('2027-01-02',true,now),'2027年1月2日');
  assert.equal(dayText('2026-12-05',false,now),'05/12/2026');
  assert.equal(dayText('',true,now),'');
});

test('text that people typed is never translated by the fallback',async()=>{
  const {translateText,protectText}=await vite.ssrLoadModule('/lib/dom-translate.ts');
  assert.equal(translateText('Home'),'首页');
  protectText([{data:{people:[{id:'1',name:'Home'}],expenses:[{merchant:'Paid',category:'Food'}]}}]);
  assert.equal(translateText('Home'),'Home');
  assert.equal(translateText('Paid'),'Paid');
  assert.equal(translateText('Food'),'餐饮','category is a built-in word, not typed text');
});

test('invite links survive a sign-in redirect and old fragment links still work',async()=>{
  const {inviteLink,inviteToken}=await vite.ssrLoadModule('/lib/invite-link.ts');
  const url=new URL(inviteLink('https://trip.test','a b'));
  assert.equal(url.searchParams.get('tab'),'home');
  assert.equal(url.hash,'');
  assert.equal(inviteToken(url.search,url.hash),'a b');
  assert.equal(inviteToken('','#invite=old'),'old');
  assert.equal(inviteToken('?tab=home',''),'');
});

test('the big + offers shared spaces the person may add to, the trip happening now first',async()=>{
  const {addTargets}=await vite.ssrLoadModule('/lib/add-targets.ts');
  const space=(id,extra,data={})=>({id,data:{name:id,kind:'daily',currency:'MYR',people:[],expenses:[],payments:[],activities:[],...data},...extra});
  const records=[space('house',{owner:true}),space('readonly',{owner:false,permissions:[]}),space('trip',{owner:false,permissions:['addExpense']},{kind:'trip',start:'2026-12-27',end:'2026-12-30'})];
  const targets=addTargets(records,'2026-12-27');
  assert.equal(targets.current,'trip');
  assert.deepEqual(targets.rows.map(r=>r.id),['trip','house']);
});

test('an expired sign-in is told apart from having no network',async()=>{
  const {loginExpired}=await vite.ssrLoadModule('/lib/login-check.ts');
  assert.equal(await loginExpired(async()=>({type:'opaqueredirect',status:0})),true);
  assert.equal(await loginExpired(async()=>({type:'basic',status:401})),true);
  assert.equal(await loginExpired(async()=>({type:'basic',status:200})),false);
  assert.equal(await loginExpired(async()=>{throw new TypeError('offline')}),false);
});

test('my share of shared bills counts on the bill date, for full and restricted members alike',async()=>{
  const {sharedRows,sharedEntries}=await vite.ssrLoadModule('/lib/shared-spend.ts');
  const {normalize,blankExpense}=await vite.ssrLoadModule('/lib/ledger.ts');
  const people=[{id:'a',name:'A',active:true},{id:'b',name:'B',active:true}];
  const event=normalize({schema:2,kind:'daily',name:'x',settlement:'MYR',currency:'MYR',rates:{},people,expenses:[],payments:[],activities:[]});
  const bill=blankExpense(event,'a');
  Object.assign(bill,{date:'2026-12-03',category:'Transport',merchant:'taxi',payers:[{person:'a',amount:1000}]});
  bill.items[0]={...bill.items[0],name:'taxi',amount:1000,people:['a','b']};
  event.expenses=[bill,{...bill,id:'gone',deleted:true}];
  assert.deepEqual(sharedRows([{person:'b',data:event}]),[{kind:'expense',amount:500,currency:'MYR',category:'交通',date:'2026-12-03',shared:true}]);
  assert.deepEqual(sharedEntries([{id:'s1',person:'b',data:event}]).map(x=>[x.spaceId,x.amount,x.date,x.kind]),[['s1',500,'2026-12-03','expense']],'the list shows the same share, linked to its space');
  assert.deepEqual(sharedEntries([{id:'s1',person:'',data:event}]),[]);
  assert.deepEqual(sharedRows([{person:'',data:event}]),[],'no confirmed identity, nothing counted');
  assert.equal(sharedRows([{person:'b',data:event,personal:{expenses:[{date:'2026-12-04',category:'Food',consumed:250},{date:'2026-12-05',category:'Food',consumed:0}]}}]).length,1);
});
