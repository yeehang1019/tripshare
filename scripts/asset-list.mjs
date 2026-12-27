// The service worker saves these files so the app can open offline.
import {existsSync,readdirSync,writeFileSync} from 'node:fs';
const root='dist/client';
const files=['assets','fonts'].filter(dir=>existsSync(`${root}/${dir}`)).flatMap(dir=>readdirSync(`${root}/${dir}`,{recursive:true,withFileTypes:true}).filter(entry=>entry.isFile()).map(entry=>'/'+`${entry.parentPath}/${entry.name}`.replaceAll('\\','/').split(`${root}/`)[1]));
writeFileSync(`${root}/asset-list.json`,JSON.stringify(files));
