// One navigation model for every space. A space (group) is a trip or an everyday money group; the
// same destinations and URLs apply to both. Trips simply allow more destinations (Itinerary,
// Checklist, Preview member view). Old `space=trip|money`, `tab=overview` and `simple=1` links are
// still read so bookmarks and installed shortcuts keep working.
export const routes:Record<string,{tab:string;view?:string}>={
  Dashboard:{tab:'home'},Itinerary:{tab:'itinerary'},Expenses:{tab:'expenses'},Settlement:{tab:'settle'},More:{tab:'more'},
  'My spending':{tab:'more',view:'spending'},'People & Access':{tab:'more',view:'people'},Settings:{tab:'more',view:'settings'},
  Tools:{tab:'more',view:'tools'},Checklist:{tab:'more',view:'checklist'},'Simple itinerary':{tab:'more',view:'preview'},
};
export const navLabel=(tab:string)=>tab==='Dashboard'?'Overview':tab==='Settlement'?'Settle up':tab==='Tools'?'Money tools':tab==='Simple itinerary'?'Preview member view':tab;
export const primaryTab=(tab:string)=>['Dashboard','Itinerary','Expenses','Settlement'].includes(tab)?tab:'More';
export function readRoute(params:URLSearchParams,allowed:string[]){
  const tab=params.get('tab')==='overview'?'home':params.get('tab');
  const legacy=params.get('simple')==='1'?'Simple itinerary':params.get('activity')&&!tab?'Itinerary':undefined;
  const match=legacy||Object.entries(routes).find(([,r])=>r.tab===tab&&(r.view||'')===(params.get('view')||''))?.[0];
  if(match&&allowed.includes(match))return match;
  return ['Dashboard','My spending','Simple itinerary'].find(t=>allowed.includes(t))||allowed[0]||'Dashboard';
}
export function writeRoute(url:URL,tab:string){
  const r=routes[tab]||routes.Dashboard;url.searchParams.delete('space');url.searchParams.set('tab',r.tab);
  if(r.view)url.searchParams.set('view',r.view);else url.searchParams.delete('view');return url;
}
// Order used by the bottom bar, desktop sidebar and permission checks.
export const destinationOrder=['Dashboard','Itinerary','Expenses','Settlement','Checklist','Simple itinerary','My spending','Tools','People & Access','Settings','More'];
export function orderDestinations(ids:string[]){return destinationOrder.filter(t=>ids.includes(t))}
