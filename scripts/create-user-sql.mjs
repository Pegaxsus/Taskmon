import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {passwordHash,validPassword} from '../src/security.js';
let hidden=false;
const output=new Writable({write(chunk,encoding,callback){if(!hidden)process.stdout.write(chunk);callback();}});
const rl=createInterface({input:process.stdin,output,terminal:true});
async function secret(prompt){process.stdout.write(prompt);hidden=true;try{return await rl.question('');}finally{hidden=false;process.stdout.write('\n');}}
const quote=value=>`'${String(value).replaceAll("'","''")}'`;
try{
 console.log('Generate a private SQL user record with a salted password hash. No Cloudflare connection is made.');
 const name=(await rl.question('Name: ')).trim();
 const email=(await rl.question('Email: ')).trim().toLowerCase();
 const role=(await rl.question('Application role (admin/member): ')).trim();
 if(!name||name.length>100||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!['admin','member'].includes(role))throw new Error('Invalid name, email or role');
 const password=await secret('Password (at least 12 characters, hidden): ');
 if(!validPassword(password))throw new Error('Password must be between 12 and 256 characters');
 if(password!==await secret('Repeat password (hidden): '))throw new Error('Passwords do not match');
 const id=crypto.randomUUID(),hash=await passwordHash(password);
 const sql=`-- Generated locally. Keep this file private.\nINSERT INTO users(id,email,name,password_hash,role,must_change_password) VALUES(${[id,email,name,hash,role].map(quote).join(',')},${role==='admin'?0:1});\n`;
 const dir=new URL('../.taskmon-private/',import.meta.url);await mkdir(dir,{recursive:true});
 const file=new URL(`user-${id}.sql`,dir);await writeFile(file,sql,{mode:0o600});
 console.log(`Generated file: ${fileURLToPath(file)}`);
 console.log('Import this file into your local or production D1 database after applying migrations. A personal board and general-board access are created automatically.');
}catch(error){console.error(error.message);process.exitCode=1;}finally{rl.close();}
