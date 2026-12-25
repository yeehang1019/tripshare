import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url)),vite=await createServer({appType:'custom',configFile:false,root,server:{middlewareMode:true,hmr:false,watch:null}});after(()=>vite.close());
const A=await vite.ssrLoadModule('/lib/access-identity.ts');
const env={ACCESS_TEAM_DOMAIN:'team.cloudflareaccess.com',ACCESS_AUD:'aud-123'};
const enc=o=>Buffer.from(typeof o==='string'?o:JSON.stringify(o)).toString('base64url');
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const other=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...(await crypto.subtle.exportKey('jwk',pair.publicKey)),kid:'k1'};
let fetches=0;const keys=async()=>{fetches++;return {keys:[jwk]}};
const now=1_800_000_000_000,sec=now/1000;
async function token(over={},{key=pair.privateKey,header={alg:'RS256',kid:'k1'}}={}){
 const body=enc({iss:'https://team.cloudflareaccess.com',aud:['aud-123'],exp:sec+600,nbf:sec-10,email:'Friend@Example.com',...over}),head=enc(header);
 const sig=Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,new TextEncoder().encode(head+'.'+body))).toString('base64url');return head+'.'+body+'.'+sig;
}
const verify=t=>A.verifyAccessJwt(t,env,now,keys);
test('A correctly signed, unexpired token for this application yields the lower-cased email',async()=>{assert.equal(await verify(await token()),'friend@example.com');assert.equal(await verify(await token({aud:'aud-123'})),'friend@example.com')});
test('Wrong audience, issuer, expiry, signature, algorithm or key id are all rejected',async()=>{
 for(const bad of [await token({aud:['other']}),await token({iss:'https://evil.cloudflareaccess.com'}),await token({exp:sec-1}),await token({nbf:sec+3600}),await token({email:'not-an-email'}),await token({email:undefined}),
  await token({},{key:other.privateKey}),await token({},{header:{alg:'none',kid:'k1'}}),await token({},{header:{alg:'HS256',kid:'k1'}}),await token({},{header:{alg:'RS256',kid:'unknown'}}),'a.b','','x.y.z'])assert.equal(await verify(bad),null);
 const t=await token(),[h,b,s]=t.split('.');assert.equal(await verify(h+'.'+enc({...JSON.parse(Buffer.from(b,'base64url')),email:'boss@example.com'})+'.'+s),null);
});
test('Keys are cached; an unknown key id triggers one refresh, an unreachable key service fails closed',async()=>{
 fetches=0;await verify(await token());await verify(await token());assert.ok(fetches<=1);
 const before=fetches;await verify(await token({},{header:{alg:'RS256',kid:'rotated'}}));assert.equal(fetches-before,1);
 assert.equal(await A.verifyAccessJwt(await token(),{...env,ACCESS_TEAM_DOMAIN:'other.cloudflareaccess.com'},now,async()=>{throw new Error('down')}),null);
});
const req=(headers={})=>new Request('https://app.test/api/trips',{headers});
test('With Access configured, client-supplied identity headers are discarded and replaced from the token',async()=>{
 const spoof={'oai-authenticated-user-id':'victim@example.com','oai-authenticated-user-email':'victim@example.com'};
 let r=await A.withAccessIdentity(req(spoof),env,now,keys);assert.equal(r.headers.get('oai-authenticated-user-email'),null);assert.equal(r.headers.get('oai-authenticated-user-id'),null);
 r=await A.withAccessIdentity(req({...spoof,'cf-access-jwt-assertion':'garbage'}),env,now,keys);assert.equal(r.headers.get('oai-authenticated-user-email'),null);
 r=await A.withAccessIdentity(req({...spoof,'cf-access-jwt-assertion':await token()}),env,now,keys);assert.equal(r.headers.get('oai-authenticated-user-email'),'friend@example.com');assert.equal(r.headers.get('oai-authenticated-user-id'),'friend@example.com');
 assert.equal(r.url,'https://app.test/api/trips');
});
test('Without Access configuration (or with only half of it) the request is left exactly as before',async()=>{
 const original=req({'oai-authenticated-user-email':'a@b.co'});assert.equal(await A.withAccessIdentity(original,{},now,keys),original);assert.equal(await A.withAccessIdentity(original,{ACCESS_AUD:'x'},now,keys),original);
});
test('A POST body survives header rewriting',async()=>{
 const r=await A.withAccessIdentity(new Request('https://app.test/api/me',{method:'POST',body:'{"a":1}',headers:{'cf-access-jwt-assertion':await token()}}),env,now,keys);assert.equal(await r.text(),'{"a":1}');assert.equal(r.method,'POST');
});
test('REQUIRE_ACCESS without a complete Access configuration fails closed and never trusts identity headers',async()=>{
 const spoof=req({'oai-authenticated-user-email':'victim@example.com','oai-authenticated-user-id':'victim@example.com','cf-access-jwt-assertion':await token()});
 for(const e of [{REQUIRE_ACCESS:'1'},{REQUIRE_ACCESS:'1',ACCESS_AUD:'aud-123'}]){const r=await A.withAccessIdentity(spoof,e,now,keys);assert.equal(r.headers.get('oai-authenticated-user-email'),null)}
});
