import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

test('standalone routing uses the configured origin and rejects alternate API hosts',async()=>{
 const env={TASKMON_ORIGIN:'https://tasks.example.org',ASSETS:{fetch:()=>new Response('Taskmon')}};
 const root=await worker.fetch(new Request('https://tasks.example.org/'),env);
 assert.equal(root.status,302);
 assert.equal(root.headers.get('Location'),'https://tasks.example.org/taskmon/');
 const page=await worker.fetch(new Request('https://tasks.example.org/taskmon/'),env);
 assert.equal(await page.text(),'Taskmon');
 assert.match(page.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
 const alias=await worker.fetch(new Request('https://preview.example.org/taskmon/'),env);
 assert.equal(alias.status,302);
 assert.equal(alias.headers.get('Location'),'https://tasks.example.org/taskmon/');
 for(const path of ['/taskmon/api/me','/taskmon/app.js']){
  const denied=await worker.fetch(new Request('https://preview.example.org'+path),env);
  assert.equal(denied.status,404);
 }
 assert.equal((await worker.fetch(new Request('https://tasks.example.org/another-app/'),env)).status,404);
});

test('local development requires the explicit local flag and production requires an origin',async()=>{
 const assets={fetch:()=>new Response('local')};
 assert.equal((await worker.fetch(new Request('http://localhost:8787/taskmon/'),{ASSETS:assets})).status,503);
 const local=await worker.fetch(new Request('http://127.0.0.1:8787/taskmon/'),{ASSETS:assets,TASKMON_LOCAL:'true'});
 assert.equal(await local.text(),'local');
 assert.equal((await worker.fetch(new Request('https://tasks.example.org/taskmon/'),{ASSETS:assets,TASKMON_LOCAL:'true'})).status,503);
 assert.equal((await worker.fetch(new Request('https://tasks.example.org/taskmon/'),{ASSETS:assets,TASKMON_ORIGIN:'https://tasks.example.org/path'})).status,503);
});
