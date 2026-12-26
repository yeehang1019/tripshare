import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {createServer} from 'vite';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const vite=await createServer({configFile:false,appType:'custom',root,resolve:{alias:{'@':root}},server:{middlewareMode:true,hmr:false,watch:null}});
const {zhSpace}=await vite.ssrLoadModule('/lib/space-zh.ts'),{trFor}=await vite.ssrLoadModule('/lib/space-i18n.ts');
test.after(()=>vite.close());
const files=[...fs.readdirSync(root+'/app').filter(f=>f.endsWith('.tsx')).map(f=>'app/'+f),'lib/expense-presentation.ts'];
function usedKeys(){const need=new Map();
 for(const f of files){const s=fs.readFileSync(root+'/'+f,'utf8');
  for(const m of s.matchAll(/\btr(?:Now)?\(\s*(['"])((?:\\.|(?!\1).)*)\1/g))need.set(m[2].replace(/\\'/g,"'").replace(/\\"/g,'"'),f);
  for(const m of s.matchAll(/\btr(?:Now)?\(\s*[^'"`()]{0,80}\?\s*(['"])((?:\\.|(?!\1).)*)\1\s*:\s*(['"])((?:\\.|(?!\3).)*)\3/g)){need.set(m[2],f);need.set(m[4],f)}}
 return need}
test('Every literal passed to tr() has a Chinese translation',()=>{
 const missing=[...usedKeys()].filter(([k])=>!(k in zhSpace)).map(([k,f])=>f+': '+k);
 assert.deepEqual(missing,[]);
});
test('Chinese keeps the same placeholders as the English text',()=>{
 const holes=t=>[...t.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort().join(',');
 const bad=Object.entries(zhSpace).filter(([k,v])=>holes(k)!==holes(v));
 assert.deepEqual(bad,[]);
});
test('Translator fills variables and falls back to English for unknown text',()=>{
 const zh=trFor('zh'),en=trFor('en');
 assert.equal(zh('{name} receives',{name:'ET'}),'ET 收款');
 assert.equal(en('{name} receives',{name:'ET'}),'ET receives');
 assert.equal(zh('A sentence nobody translated'),'A sentence nobody translated');
});
