import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTaskSaver} from '../public/task-save.js';
import {localDay,dueToday} from '../public/task-due.js';
import {orderTasks,applyTaskOrder,taskDropIndex} from '../public/task-order.js';

function setup(){let value={title:'Original',version:1},valid=true,closed=0,writes=0,error='',fail=false,release;const busy=[];
 const saver=createTaskSaver({collect:()=>({...value}),validate:()=>valid,close:()=>closed++,setBusy:v=>busy.push(v),reportError:e=>{error=e;},persist:async()=>{writes++;if(release)await release;if(fail)throw new Error('Conflicto de versión');},afterSave:async()=>{}});
 saver.begin();return {saver,busy,get closed(){return closed;},get writes(){return writes;},get error(){return error;},change:()=>{value.title='Cambio';},invalid:()=>{valid=false;},fail:()=>{fail=true;},pending:()=>{let done;release=new Promise(resolve=>{done=resolve;});return done;}};
}
test('closing an unchanged or read-only task never writes or changes its version',async()=>{
 const h=setup();assert.equal(await h.saver.save(),true);assert.equal(h.closed,1);assert.equal(h.writes,0);
 const locked=setup();locked.saver.begin(true);locked.change();await locked.saver.save();assert.equal(locked.closed,1);assert.equal(locked.writes,0);
});
test('exit saves a changed task once and only closes after the write succeeds',async()=>{
 const h=setup();h.change();const release=h.pending(),saving=h.saver.save();assert.equal(h.writes,1);assert.equal(h.closed,0);assert.equal(await h.saver.save(),false);release();assert.equal(await saving,true);assert.equal(h.closed,1);assert.deepEqual(h.busy,[true,false]);
});
test('invalid forms and failed or conflicting writes retain the open task and draft',async()=>{
 const invalid=setup();invalid.change();invalid.invalid();assert.equal(await invalid.saver.save(),false);assert.equal(invalid.closed,0);assert.equal(invalid.writes,0);
 const conflict=setup();conflict.change();conflict.fail();assert.equal(await conflict.saver.save(),false);assert.equal(conflict.closed,0);assert.equal(conflict.error,'Conflicto de versión');assert.deepEqual(conflict.busy,[true,false]);
});
test('deadline highlight follows the local calendar day and excludes completed tasks',()=>{
 const before=new Date(2026,9,27,23,59),after=new Date(2026,9,28,0,1),task={due_date:'2026-10-28',is_done:0};
 assert.equal(localDay(before),'2026-10-27');assert.equal(localDay(after),'2026-10-28');assert.equal(dueToday(task,localDay(before)),false);assert.equal(dueToday(task,localDay(after)),true);
 assert.equal(dueToday({...task,is_done:1},localDay(after)),false);assert.equal(dueToday({...task,due_date:null},localDay(after)),false);assert.equal(dueToday({...task,due_date:'2026-10-29'},localDay(after)),false);
});

test('sort criteria keep all tasks and use manual order to break ties',()=>{
 const tasks=[
  {id:'low',priority:'low',position:1,created_at:'2026-11-02',due_date:'2026-11-08',assignee_ids:['z','a']},
  {id:'high',priority:'high',position:2,created_at:'2026-11-01',due_date:null,assignee_ids:[]},
  {id:'medium',priority:'medium',position:3,created_at:'2026-11-03',due_date:'2026-11-06',assignee_ids:['b']},
  {id:'high2',priority:'high',position:4,created_at:'2026-11-03',due_date:null,assignee_ids:['z']}
 ];
 const users=[{id:'z',name:'Zoe'},{id:'b',name:'Bea'},{id:'a',name:'Álex'}];
 const ids=criterion=>orderTasks(tasks,criterion,users,'es-ES').map(task=>task.id);
 assert.deepEqual(ids('high'),['high','high2','medium','low']);
 assert.deepEqual(ids('medium'),['medium','high','high2','low']);
 assert.deepEqual(ids('low'),['low','medium','high','high2']);
 assert.deepEqual(ids('created'),['medium','high2','low','high']);
 assert.deepEqual(ids('due'),['medium','low','high','high2']);
 assert.deepEqual(ids('assignee'),['low','medium','high2','high']);
});

test('manual drops override the sorted view without losing new tasks',()=>{
 const sorted=['early','new','late','undated'].map(id=>({id}));
 const index=taskDropIndex(sorted.filter(task=>task.id!=='undated'),'early',false);
 assert.equal(index,0);
 assert.equal(taskDropIndex(sorted,'early',true),1);
 assert.equal(taskDropIndex(sorted,undefined,false),sorted.length);
 assert.deepEqual(applyTaskOrder(sorted,['undated','early','removed','late']).map(task=>task.id),['undated','new','early','late']);
});
