// One app, two kinds of screen: the overview (Home, Spaces, Settle, Me) and a single space.
// The address decides which one is shown; moving between them never reloads the page.
const spaceKeys=['space','group','simple','activity','tab','view','new','invite'];
export const isSpaceAddress=(params:URLSearchParams)=>spaceKeys.some(key=>params.has(key));
/** Adds a history entry, numbered so a screen with unsaved input can undo a Back press. */
export function pushRoute(url:string|URL){history.pushState({tripshareIndex:(history.state?.tripshareIndex??0)+1},'',url)}
export const OPEN_EVENT='tripshare:open',LEAVE_EVENT='tripshare:leave';
/** Opens an in-app address from code. */
export function openRoute(url:string){dispatchEvent(new CustomEvent(OPEN_EVENT,{detail:url}))}
/** A space screen with unsaved input cancels this event; `proceed` is run if the person agrees to leave. */
export function mayLeaveSpace(proceed?:()=>void){return dispatchEvent(new CustomEvent(LEAVE_EVENT,{cancelable:true,detail:{proceed}}))}
