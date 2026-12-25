import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
const vite=await createServer({appType:'custom',configFile:false,root:fileURLToPath(new URL('..',import.meta.url)),server:{middlewareMode:true,hmr:false,watch:null}});after(()=>vite.close());
const {normalize,blankExpense,ledger}=await vite.ssrLoadModule('/lib/ledger.ts');
const {spaceBalances,balanceTotals,unconfirmedSpaces}=await vite.ssrLoadModule('/lib/space-balances.ts');
const space=(name,people,build,settlement)=>{const e=normalize({name,people,bills:[],payments:[]});if(settlement)e.settlement=settlement;build?.(e);return e};
const bill=(e,payer,amount,who)=>{const b=blankExpense(e,payer);b.merchant='Dinner';b.items[0].amount=amount;if(who)b.items[0].people=who;e.expenses.push(b);return b};
const rec=(id,data,person)=>({id,data,person});
test('Balances equal the canonical transfers for the confirmed member and keep currencies apart',()=>{
 const a=space('Trip',['YH','ET','YC'],e=>bill(e,'ET',30000)),b=space('Flat',['YH','ET'],e=>bill(e,'YH',5000),'SGD');
 const me=a.people[0].id,etMe=b.people[0].id;
 const rows=spaceBalances([rec('a',a,me),rec('b',b,etMe)]);
 const direct=ledger(a).transfers.filter(t=>t.from===me).reduce((n,t)=>n+t.amount,0);
 assert.equal(rows[0].pay,direct);assert.equal(rows[0].pay,10000);assert.equal(rows[0].receive,0);assert.deepEqual(rows[0].owe,[{name:'ET',amount:10000}]);
 assert.equal(rows[1].receive,2500);assert.equal(rows[1].pay,0);assert.deepEqual(rows[1].owed.map(x=>x.name),['ET']);
 assert.deepEqual(balanceTotals(rows),[{currency:a.settlement,pay:10000,receive:0},{currency:'SGD',pay:0,receive:2500}].sort((x,y)=>x.currency.localeCompare(y.currency)));
});
test('Spaces without a confirmed identity are reported, not counted as zero',()=>{
 const a=space('Trip',['YH','ET'],e=>bill(e,'ET',1000)),rows=spaceBalances([rec('a',a,''),rec('b',a,'not-a-member')]);
 assert.deepEqual(rows,[]);assert.equal(unconfirmedSpaces([rec('a',a,'')],rows).length,1);
});
test('Personal-only member records use their own transfers',()=>{
 const a=space('Trip',['YH','ET'],null),me=a.people[0].id,other=a.people[1].id;
 const rows=spaceBalances([{id:'p',data:a,person:me,personal:{transfers:[{from:me,to:other,amount:700},{from:other,to:me,amount:200}]}}]);
 assert.equal(rows[0].pay,700);assert.equal(rows[0].receive,200);
});
