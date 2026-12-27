// Screen dates: "12月27日" in Chinese (year added when it is not this year), dd/mm/yyyy in English.
// Exports, printouts and share text keep their own fixed formats.
export function dayText(iso:string,zh:boolean,now=new Date()){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso||'');
  if(!m)return iso||'';
  return zh?`${+m[1]===now.getFullYear()?'':m[1]+'年'}${+m[2]}月${+m[3]}日`:`${m[3]}/${m[2]}/${m[1]}`;
}
