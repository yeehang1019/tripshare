const fs=require('fs');const s=fs.readFileSync(process.argv[2],'utf8').replace(/\r\n/g,'\n');const out=[];
const re=/(?<![=\w)\]])>([^<>{}\n]*[A-Za-z]{3,}[^<>{}\n]*)(?=\{)|\}([^<>{}\n]*[A-Za-z]{3,}[^<>{}\n]*)(?=<|\{)/g;
for(const m of s.matchAll(re)){const t=(m[1]||m[2]).trim();if(t&&!/^[=?:&|()\[\]'"`,.;]*$/.test(t))out.push(s.slice(0,m.index).split('\n').length+': '+t)}
console.log(out.join('\n'));
