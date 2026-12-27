// The token travels in the query: a sign-in page in front of the app can drop everything after "#".
// Links already sent used "#invite=" and keep working.
export const inviteLink=(origin:string,token:string)=>origin+'/?tab=home&invite='+encodeURIComponent(token);
export function inviteToken(search:string,hash:string){
  return new URLSearchParams(search).get('invite')||new URLSearchParams(hash.replace(/^#/,'')).get('invite')||'';
}
