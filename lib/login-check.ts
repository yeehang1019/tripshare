// Cloudflare Access answers an expired session with a redirect to another site, which fetch reports
// only as a network failure. Ask without following redirects to tell the two apart.
export async function loginExpired(fetchFn:typeof fetch){
  try{const r=await fetchFn('/api/preferences',{redirect:'manual',cache:'no-store'});return r.type==='opaqueredirect'||r.status===401}
  catch{return false}
}
