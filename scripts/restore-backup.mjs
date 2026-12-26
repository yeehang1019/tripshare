// Preview or generate SQL that restores a backup. It never writes to a database itself.
// Usage: node scripts/restore-backup.mjs <backup.json> [--space "name or id"] [--out restore.sql]
import {readFileSync,writeFileSync} from 'node:fs';
import {restoreStatements} from '../lib/restore.mjs';
const args=process.argv.slice(2),flag=n=>{const i=args.indexOf(n);return i<0?undefined:args.splice(i,2)[1]};
const space=flag('--space'),out=flag('--out'),[file]=args;
if(!file){console.error('Usage: node scripts/restore-backup.mjs <backup.json> [--space "name or id"] [--out restore.sql]');process.exit(2)}
const snapshot=JSON.parse(readFileSync(file,'utf8')),statements=restoreStatements(snapshot,space);
console.log(`Backup from ${snapshot.createdAt}: ${statements.length} rows${space?` for ${space}`:''}. Rows with the same key are overwritten; newer rows are kept.`);
if(!out)console.log('Preview only. Add --out restore.sql to write the SQL.');
else{writeFileSync(out,statements.join('\n')+'\n');console.log(`Wrote ${out}. Review it, then run:\n  npx wrangler d1 execute tripshare --remote --config deploy/wrangler.jsonc --file ${out}`)}
