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
