const priorities={
 high:['high','medium','low'],
 medium:['medium','high','low'],
 low:['low','medium','high']
};
const byPosition=(a,b)=>a.position-b.position||a.id.localeCompare(b.id);
const compareMissingLast=(a,b,compare)=>a&&b?compare(a,b):Number(!a)-Number(!b);
const compareDate=(a,b)=>a.localeCompare(b);

export function orderTasks(tasks,criterion,users=[],locale){
 let compare=byPosition;
 if(Object.hasOwn(priorities,criterion)){
  const order=priorities[criterion];
  compare=(a,b)=>order.indexOf(a.priority)-order.indexOf(b.priority);
 }else if(criterion==='created'){
  compare=(a,b)=>compareMissingLast(a.created_at,b.created_at,(first,second)=>compareDate(second,first));
 }else if(criterion==='due'){
  compare=(a,b)=>compareMissingLast(a.due_date,b.due_date,compareDate);
 }else if(criterion==='assignee'){
  const collator=new Intl.Collator(locale,{sensitivity:'base'});
  const usersById=new Map(users.map(user=>[user.id,user.name]));
  const names=new Map(tasks.map(task=>{
   const assigned=(task.assignee_ids||[]).map(id=>usersById.get(id)).filter(Boolean);
   return [task.id,assigned.sort(collator.compare)[0]];
  }));
  compare=(a,b)=>compareMissingLast(names.get(a.id),names.get(b.id),collator.compare);
 }
 return tasks.slice().sort((a,b)=>compare(a,b)||byPosition(a,b));
}

// A manual move takes precedence in the sorted view. New tasks still use the selected criterion.
export function applyTaskOrder(tasks,ids){
 if(!ids)return tasks;
 const byId=new Map(tasks.map(task=>[task.id,task]));
 const manual=ids.map(id=>byId.get(id)).filter(Boolean);
 const moved=new Set(manual.map(task=>task.id));
 let index=0;
 return tasks.map(task=>moved.has(task.id)?manual[index++]:task);
}

export function taskDropIndex(tasks,targetId,afterTarget){
 const index=tasks.findIndex(task=>task.id===targetId);
 return index<0?tasks.length:index+Number(afterTarget);
}
