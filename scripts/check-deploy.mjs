import {readFileSync} from 'node:fs';
const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
const database=config.d1_databases?.find(binding=>binding.binding==='DB');
if(!database||!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(database.database_id)||database.database_id.startsWith('00000000')){
 throw Error('Configure your own D1 database in wrangler.jsonc. See docs/SETUP.md.');
}
const origin=new URL(config.vars?.TASKMON_ORIGIN);
if(origin.protocol!=='https:'||origin.origin!==config.vars.TASKMON_ORIGIN||origin.hostname.endsWith('.example.com')||config.vars?.TASKMON_LOCAL==='true'){
 throw Error('Set TASKMON_ORIGIN to your production HTTPS origin, without a path or trailing slash.');
}
console.log('Production configuration is ready. Ensure migrations and production secrets are configured before deploying.');
