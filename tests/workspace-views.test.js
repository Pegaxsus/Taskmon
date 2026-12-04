import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorkspaceView} from '../public/workspace-view.js';
import {createCollaboration} from '../public/collaboration.js';

function elements(){
 const nodes=new Map();
 const get=id=>{if(!nodes.has(id)){const classes=new Set();nodes.set(id,{hidden:false,attributes:{},innerHTML:'',textContent:'',classList:{toggle(name,on){on?classes.add(name):classes.delete(name);},remove(name){classes.delete(name);}},setAttribute(key,value){this.attributes[key]=value;},addEventListener(){},replaceChildren(){this.innerHTML='';this.textContent='';}});}return nodes.get(id);};
 return get;
}
test('tasks and activity are exclusive full views; team navigation restores the selected view',()=>{
 const get=elements(),events=[],view=createWorkspaceView({getElement:get,onChange:mode=>events.push(mode)});
 view.show('activity');assert.equal(get('board-view').hidden,true);assert.equal(get('activity-view').hidden,false);assert.equal(get('team-view').hidden,true);
 assert.equal(get('activity-view-tab').attributes['aria-pressed'],'true');assert.equal(get('tasks-view-tab').attributes['aria-pressed'],'false');
 view.showTeam();assert.equal(get('activity-view').hidden,true);assert.equal(get('team-view').hidden,false);assert.equal(view.mode,'activity');
 view.show(view.mode);assert.equal(get('activity-view').hidden,false);
 view.show('tasks');assert.equal(get('board-view').hidden,false);assert.equal(get('activity-view').hidden,true);assert.equal(get('team-view').hidden,true);
 assert.deepEqual(events,['activity','team','activity','tasks']);assert.throws(()=>view.show('invalid'));
});

test('activity is fetched only in its view and resets to the selected board',async t=>{
 const get=elements(),requests=[];
 t.mock.method(globalThis,'setInterval',()=>0);
 const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
 globalThis.document={getElementById:get,hidden:false};
 t.after(()=>{if(previous)Object.defineProperty(globalThis,'document',previous);else delete globalThis.document;});
 const collaboration=createCollaboration({state:{user:{id:'user'},scope:'board'},api:async path=>{requests.push(path);return {activity:[{actor_name:'Ana',action:'task.update',details:{title:path,fields:['title']},created_at:'2026-10-28T12:00:00Z'}],more:false};},send:async()=>{},esc:value=>String(value),toast:()=>{}});
 collaboration.setBoard('first');await collaboration.refreshActivity();assert.equal(requests.length,0);
 collaboration.setActivityVisible(true);await new Promise(setImmediate);assert.deepEqual(requests,['/boards/first/activity']);assert.match(get('activity-list').innerHTML,/Actualizó una tarea/);
 collaboration.setBoard('second');await new Promise(setImmediate);assert.equal(requests.at(-1),'/boards/second/activity');assert.doesNotMatch(get('activity-list').innerHTML,/first/);
 collaboration.setActivityVisible(false);const count=requests.length;await collaboration.refreshActivity();assert.equal(requests.length,count);
 collaboration.setBoard(null);assert.match(get('activity-list').textContent,/Selecciona un tablero/);assert.equal(get('activity-more').hidden,true);
});
