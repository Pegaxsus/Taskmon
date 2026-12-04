import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';

test('a fresh installation contains schema only and requires operator-created accounts',()=>{
 const database=new DatabaseSync(':memory:');
 try {
  const directory=new URL('../migrations/',import.meta.url);
  for(const name of readdirSync(directory).filter(name=>name.endsWith('.sql')).sort()){
   database.exec(readFileSync(new URL(name,directory),'utf8'));
  }
  const tables=database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
  assert.ok(tables.some(table=>table.name==='users'));
  assert.ok(tables.some(table=>table.name==='tasks'));
  for(const {name} of tables){
   const quoted=name.replaceAll('"','""');
   assert.equal(database.prepare('SELECT count(*) AS total FROM "'+quoted+'"').get().total,0,name+' must be empty');
  }
 }finally{database.close();}
});
