import test from 'node:test';import assert from 'node:assert/strict';
import {createServer} from 'vite';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const vite=await createServer({configFile:false,appType:'custom',root,resolve:{alias:{'@':root}},server:{middlewareMode:true,hmr:false,watch:null}});
const {translateText}=await vite.ssrLoadModule('/lib/dom-translate.ts');
test.after(()=>vite.close());
test('DOM safety net translates exact matches and patterns, keeps spacing, leaves data alone',()=>{
  assert.equal(translateText('  Deactivate '),'  停用 ');
  assert.equal(translateText('Paid by ET'),'ET 付款');
  assert.equal(translateText('Budget remaining RM 7,053.50'),'预算剩余 RM 7,053.50');
  assert.equal(translateText('Chloe Lim Wei Ling'),'Chloe Lim Wei Ling');
  assert.equal(translateText('RM 235.50'),'RM 235.50');
  assert.equal(translateText('Sign in required'),'请先登录');
  assert.equal(translateText('Payment not found · Reference abc-1'),'找不到这笔还款 · 参考编号 abc-1');
});
