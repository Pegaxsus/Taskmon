import {copyFile,writeFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {randomBytes} from 'node:crypto';
try {
 await copyFile(new URL('../wrangler.example.jsonc',import.meta.url),new URL('../wrangler.jsonc',import.meta.url),constants.COPYFILE_EXCL);
 console.log('Created wrangler.jsonc. Configure your own production origin and D1 database before deploying.');
}catch(error){if(error.code!=='EEXIST')throw error;console.log('Kept existing wrangler.jsonc.');}
try {
 await writeFile(new URL('../.dev.vars',import.meta.url),'TASKMON_MFA_KEY='+randomBytes(32).toString('hex')+'\n',{flag:'wx',mode:0o600});
 console.log('Created .dev.vars with a unique local MFA key. Keep this file private.');
}catch(error){if(error.code!=='EEXIST')throw error;console.log('Kept existing .dev.vars.');}
console.log('Next: npm run db:local, npm run setup:sql, then follow docs/SETUP.md.');
