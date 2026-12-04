import {normalizeSubtasks} from '../public/task-subtasks.js';
import {json,HttpError,requireValue,string,body,boardAccess,audit} from './http.js';
import {digest,passwordMatches} from './security.js';
import {visibleBoards} from './preferences.js';
import {icons,colors} from '../public/board-icons.js';
import {normalizeLabels} from '../public/task-labels.js';
import {normalizeRich,richPlain} from '../public/rich-text.js';
import {collaborationApi} from './collaboration.js';
const taskWithLabels=t=>{const rich=JSON.parse(t.description_rich||'[]');return {...t,labels:JSON.parse(t.labels||'[]'),subtasks:JSON.parse(t.subtasks||'[]'),assignee_ids:JSON.parse(t.assignee_ids||'[]'),description_rich:richPlain(rich)===t.description?rich:[{text:t.description}]};};
function describeTaskChanges(before,after,columns,members){
 const changes=[],equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const add=(field,oldValue,newValue,label=value=>value)=>{if(!equal(oldValue,newValue))changes.push({field,before:label(oldValue),after:label(newValue)});};
 const priority={low:'Baja',medium:'Media',high:'Alta'};
 add('title',before.title,after.title);
 add('status',before.status,after.status,key=>columns.find(c=>c.key===key)?.name||key);
 add('priority',before.priority,after.priority,key=>priority[key]||key);
 add('due_date',before.due_date,after.due_date,value=>value||'Sin fecha');
 add('assignee_ids',[...before.assignee_ids].sort(),[...after.assignee_ids].sort(),ids=>ids.map(id=>members.find(m=>m.id===id)?.name||'Usuario anterior').join(', ')||'Sin responsable');
 add('labels',before.labels,after.labels,values=>values.join(', ')||'Sin etiquetas');
 if(before.description!==after.description)changes.push({field:'description',note:!after.description?'Se vació':!before.description?'Se añadió':'Se editó el texto'});
 else if(!equal(normalizeRich(before.description_rich),after.description_rich))changes.push({field:'description_rich',note:'Se cambió el formato'});
 if(before.position!==after.position&&before.status===after.status)changes.push({field:'position',note:'Se movió dentro de la columna'});
 const oldSubtasks=new Map(before.subtasks.map(item=>[item.id,item]));
 const newSubtasks=new Map(after.subtasks.map(item=>[item.id,item]));
 const subtaskChanges=[];
 for(const item of after.subtasks){
  const old=oldSubtasks.get(item.id);
  if(!old)subtaskChanges.push('Añadida: '+item.text);
  else if(old.text!==item.text||old.done!==item.done)subtaskChanges.push((old.done!==item.done?(item.done?'Completada':'Reabierta'):'Renombrada')+': '+(old.text!==item.text?old.text+' → ':'')+item.text);
 }
 for(const item of before.subtasks)if(!newSubtasks.has(item.id))subtaskChanges.push('Quitada: '+item.text);
 if(subtaskChanges.length)changes.push({field:'subtasks',note:subtaskChanges.slice(0,10).join(' · ')+(subtaskChanges.length>10?' · y '+(subtaskChanges.length-10)+' más':'')});
 else if(!equal(before.subtasks.map(t=>t.id),after.subtasks.map(t=>t.id)))changes.push({field:'subtasks',note:'Se cambió el orden'});
 return changes;
}
export async function boardApi(request,db,user,url,route,method){
 const collaboration=await collaborationApi(request,db,user,url,route,method);if(collaboration)return collaboration;
 const deleteBoard=route.match(/^\/boards\/([\w-]+)$/);
 if(deleteBoard&&method==='DELETE'){
  const board=await boardAccess(db,user,deleteBoard[1],true,true);
  requireValue(board.type==='shared','El tablero general y los personales no se pueden eliminar',403);
  const data=await body(request);requireValue(typeof data.password==='string'&&data.password.length>0&&data.password.length<=256,'Introduce tu contraseña');
  const key=await digest(`board-delete:${user.id}`),now=Date.now();
  await db.prepare('INSERT INTO login_attempts(key,attempts,reset_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN reset_at<? THEN 1 ELSE attempts+1 END,reset_at=CASE WHEN reset_at<? THEN excluded.reset_at ELSE reset_at END').bind(key,now+900000,now,now).run();
  const attempt=await db.prepare('SELECT attempts FROM login_attempts WHERE key=?').bind(key).first();
  requireValue(attempt.attempts<=5,'Demasiados intentos. Espera 15 minutos.',429);
  requireValue(await passwordMatches(data.password,user.password_hash),'Contraseña incorrecta',403);
  const results=await db.batch([
   db.prepare("DELETE FROM boards WHERE id=? AND type='shared' AND EXISTS(SELECT 1 FROM board_members WHERE board_id=? AND user_id=? AND role='admin')").bind(board.id,board.id,user.id),
   db.prepare("INSERT INTO audit_log(actor_id,action,target_id) VALUES(?,'board.delete',?)").bind(user.id,board.id),
   db.prepare('DELETE FROM login_attempts WHERE key=?').bind(key)
  ]);
  requireValue(results[0].meta.changes>0,'El tablero cambió o ya no está disponible',409);return json({ok:true});
 }
 if(route==='/boards'&&method==='GET')return json({boards:await visibleBoards(db,user)});
 const appearanceRoute=route.match(/^\/boards\/([\w-]+)\/appearance$/);
 if(appearanceRoute){
  requireValue(method==='PUT','Método no permitido',405);const board=await boardAccess(db,user,appearanceRoute[1],true),data=await body(request);
  requireValue(Object.hasOwn(icons,data.icon)&&Object.hasOwn(colors,data.color),'Icono o color inválido');
  const hasName=Object.hasOwn(data,'name');
  if(hasName)requireValue(string(data.name,100),'Introduce un nombre de tablero de hasta 100 caracteres');
  const name=hasName?data.name.trim():board.name;
  if(hasName)await db.prepare('UPDATE boards SET name=?,icon=?,color=? WHERE id=?').bind(name,data.icon,data.color,board.id).run();
  else await db.prepare('UPDATE boards SET icon=?,color=? WHERE id=?').bind(data.icon,data.color,board.id).run();
  if(hasName&&name!==board.name)await audit(db,user.id,'board.name.change',board.id,board.id,{title:name,previous_name:board.name});
  const appearanceChanges=[];
  if(data.icon!==board.icon)appearanceChanges.push({field:'icon',before:icons[board.icon]?.name||board.icon,after:icons[data.icon].name});
  if(data.color!==board.color)appearanceChanges.push({field:'color',before:colors[board.color]||board.color,after:colors[data.color]});
  if(appearanceChanges.length)await audit(db,user.id,'board.appearance.change',board.id,board.id,{changes:appearanceChanges});return json({ok:true});
 }
 if(route==='/boards'&&method==='POST'){
  const data=await body(request);requireValue(string(data.name,100),'Nombre de tablero inválido');const id=crypto.randomUUID();
  await db.prepare("INSERT INTO boards(id,name,type,owner_id,created_by) VALUES(?,?,'shared',?,?)").bind(id,data.name.trim(),user.id,user.id).run();
  await audit(db,user.id,'board.create',id,id);return json({id},201);
 }
 const boardRoute=route.match(/^\/boards\/([\w-]+)\/(members|columns|views)$/);
 if(boardRoute){
  const id=boardRoute[1],kind=boardRoute[2];
  const board=await boardAccess(db,user,id,method!=='GET',method!=='GET');
  if(kind==='members'){
   if(method==='GET')return json({members:(await db.prepare('SELECT u.id,u.name,u.active,m.role FROM board_members m JOIN users u ON u.id=m.user_id WHERE m.board_id=? ORDER BY u.name').bind(id).all()).results});
   requireValue(board.type!=='personal','El tablero personal no se puede compartir',403);
   const data=await body(request);requireValue(string(data.user_id),'Usuario inválido');
   requireValue(data.user_id!==board.owner_id,'El propietario mantiene el control del tablero');
   if(method==='PUT'){
    requireValue(['admin','editor','reader'].includes(data.role),'Rol inválido');
    // Discovery is limited to colleagues already visible through another shared board.
    const candidate=await db.prepare('SELECT u.id FROM users u WHERE u.id=? AND u.active=1 AND (?=\'admin\' OR EXISTS(SELECT 1 FROM board_members a JOIN board_members b ON a.board_id=b.board_id WHERE a.user_id=? AND b.user_id=u.id))').bind(data.user_id,user.role,user.id).first();
    requireValue(candidate,'Usuario no disponible',404);
    await db.prepare('INSERT INTO board_members(board_id,user_id,role) VALUES(?,?,?) ON CONFLICT(board_id,user_id) DO UPDATE SET role=excluded.role').bind(id,data.user_id,data.role).run();
   }else if(method==='DELETE'){
    requireValue(board.type!=='general','El tablero general conserva acceso de lectura para todos');
    await db.batch([db.prepare("UPDATE tasks SET assignee_ids=(SELECT COALESCE(json_group_array(value),'[]') FROM json_each(tasks.assignee_ids) WHERE value<>?),assignee_id=(SELECT value FROM json_each(tasks.assignee_ids) WHERE value<>? LIMIT 1),version=version+1 WHERE board_id=? AND EXISTS(SELECT 1 FROM json_each(tasks.assignee_ids) WHERE value=?)").bind(data.user_id,data.user_id,id,data.user_id),db.prepare('DELETE FROM board_members WHERE board_id=? AND user_id=?').bind(id,data.user_id)]);
   }else throw new HttpError(405,'Método no permitido');
   await audit(db,user.id,'board.member.change',id,id,{user_id:data.user_id,role:method==='DELETE'?'removed':data.role});return json({ok:true});
  }
  if(kind==='columns'){
   if(method==='GET')return json({columns:(await db.prepare('SELECT * FROM board_columns WHERE board_id=? ORDER BY position').bind(id).all()).results});
   requireValue(method==='PUT','Método no permitido',405);const data=await body(request);
   requireValue(Array.isArray(data.columns)&&data.columns.length>=1&&data.columns.length<=12,'Se requieren de 1 a 12 columnas');
   const keys=new Set();for(const c of data.columns){requireValue(c&&typeof c.key==='string'&&/^[a-z][a-z0-9_-]{0,39}$/.test(c.key)&&string(c.name,60)&&[0,1].includes(c.is_done)&&!keys.has(c.key),'Columnas inválidas');keys.add(c.key);}
   const existing=(await db.prepare('SELECT key FROM board_columns WHERE board_id=?').bind(id).all()).results;
   const removed=existing.filter(c=>!keys.has(c.key));
   for(const c of removed)requireValue(!await db.prepare('SELECT id FROM tasks WHERE board_id=? AND status=? LIMIT 1').bind(id,c.key).first(),'Mueve las tareas antes de eliminar su columna',409);
   const stmts=[db.prepare('UPDATE board_columns SET position=position+1000 WHERE board_id=?').bind(id)];
   for(const c of removed)stmts.push(db.prepare('DELETE FROM board_columns WHERE board_id=? AND key=?').bind(id,c.key));
   data.columns.forEach((c,i)=>stmts.push(db.prepare('INSERT INTO board_columns(board_id,key,name,position,is_done) VALUES(?,?,?,?,?) ON CONFLICT(board_id,key) DO UPDATE SET name=excluded.name,position=excluded.position,is_done=excluded.is_done').bind(id,c.key,c.name.trim(),i,c.is_done)));
   await db.batch(stmts);await audit(db,user.id,'board.columns.change',id,id);return json({ok:true});
  }
  if(kind==='views'){
   if(method==='GET')return json({views:(await db.prepare('SELECT kind,config FROM board_views WHERE board_id=?').bind(id).all()).results.map(v=>({...v,config:JSON.parse(v.config)}))});
   requireValue(method==='PUT','Método no permitido',405);const data=await body(request);
   requireValue(['kanban','list'].includes(data.kind)&&data.config&&['','high','medium','low'].includes(data.config.priority)&&typeof data.config.mine==='boolean','Vista inválida');
   const assignee=data.config.assignee_id;
   requireValue(assignee===undefined||typeof assignee==='string','Responsable inválido');
   if(assignee)requireValue(await db.prepare("SELECT u.id FROM users u JOIN board_members m ON m.user_id=u.id WHERE m.board_id=? AND u.id=? AND u.role<>'admin' AND lower(trim(u.name)) NOT IN ('admin','administrador')").bind(id,assignee).first(),'Responsable inválido');
   const config=JSON.stringify({priority:data.config.priority,mine:data.config.mine,...(assignee!==undefined?{assignee_id:assignee}:{})});
   await db.prepare('UPDATE board_views SET config=? WHERE board_id=? AND kind=?').bind(config,id,data.kind).run();await audit(db,user.id,'board.view.change',id,id);return json({ok:true});
  }
 }
 if(route==='/tasks'&&method==='GET'){
  if(url.searchParams.get('mine')==='1')return json({tasks:(await db.prepare("SELECT t.*,(SELECT count(*) FROM task_comments tc WHERE tc.task_id=t.id) AS comment_count,b.name AS board_name,m.role AS member_role,c.name AS column_name,c.is_done FROM tasks t JOIN boards b ON b.id=t.board_id JOIN board_members m ON m.board_id=b.id JOIN board_columns c ON c.board_id=t.board_id AND c.key=t.status WHERE m.user_id=? AND EXISTS(SELECT 1 FROM task_assignees ta WHERE ta.task_id=t.id AND ta.user_id=?) AND (b.type<>'personal' OR b.owner_id=?) ORDER BY t.due_date IS NULL,t.due_date,t.position,t.id").bind(user.id,user.id,user.id).all()).results.map(taskWithLabels)});
  const id=url.searchParams.get('board');requireValue(string(id),'Falta el tablero');await boardAccess(db,user,id);
  return json({tasks:(await db.prepare('SELECT t.*,(SELECT count(*) FROM task_comments tc WHERE tc.task_id=t.id) AS comment_count,c.is_done,c.name AS column_name FROM tasks t JOIN board_columns c ON c.board_id=t.board_id AND c.key=t.status WHERE t.board_id=? ORDER BY t.position,t.id').bind(id).all()).results.map(taskWithLabels)});
 }
 const match=route.match(/^\/tasks\/([\w-]+)$/);
 if((route==='/tasks'&&method==='POST')||(match&&method==='PATCH')){
  const data=await body(request);
  // Look up the stored board; a caller cannot rehome another board's task using a forged board_id.
  const previous=match?await db.prepare('SELECT * FROM tasks WHERE id=?').bind(match[1]).first():null;
  if(match)requireValue(previous,'Tarea no encontrada',404);
  const board=await boardAccess(db,user,previous?.board_id||data.board_id||'',true);
  let subtasks;try{subtasks=normalizeSubtasks(data.subtasks===undefined?JSON.parse(previous?.subtasks||'[]'):data.subtasks);}catch(error){throw new HttpError(400,error.message);}
  let labels;try{labels=normalizeLabels(data.labels===undefined?JSON.parse(previous?.labels||'[]'):data.labels);}catch(error){throw new HttpError(400,error.message);}
  requireValue(!previous||!data.board_id||data.board_id===previous.board_id,'No puedes cambiar el tablero de la tarea');
  requireValue(string(data.title,200)&&typeof data.description==='string'&&data.description.length<=10000&&typeof data.status==='string'&&['low','medium','high'].includes(data.priority)&&Number.isFinite(data.position)&&Math.abs(data.position)<1e12,'Datos de tarea inválidos');
  const columns=(await db.prepare('SELECT key,name FROM board_columns WHERE board_id=?').bind(board.id).all()).results;
  requireValue(columns.some(c=>c.key===data.status),'Columna no válida para este tablero');
  requireValue(!data.due_date||(typeof data.due_date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(data.due_date)&&!isNaN(Date.parse(data.due_date))&&new Date(data.due_date).toISOString().slice(0,10)===data.due_date),'Fecha inválida');
  const assignees=data.assignee_ids===undefined?(previous&&data.assignee_id===previous.assignee_id?JSON.parse(previous.assignee_ids):data.assignee_id?[data.assignee_id]:[]):data.assignee_ids;
  requireValue(Array.isArray(assignees)&&assignees.length<=50&&new Set(assignees).size===assignees.length&&assignees.every(id=>typeof id==='string'),'Responsables inválidos');
  const members=(await db.prepare('SELECT u.id,u.name,u.active FROM users u JOIN board_members m ON m.user_id=u.id WHERE m.board_id=?').bind(board.id).all()).results;
  requireValue(assignees.every(id=>members.some(m=>m.id===id&&m.active)),'Los responsables deben pertenecer al tablero');
  let rich;try{rich=normalizeRich(data.description_rich===undefined?(previous&&previous.description===data.description?taskWithLabels(previous).description_rich:[{text:data.description}]):data.description_rich);}catch(e){throw new HttpError(400,e.message);}
  requireValue(richPlain(rich)===data.description,'La descripción y su formato no coinciden');
  if(previous){
   requireValue(Number.isInteger(data.version),'Falta la versión');
   // D1 includes assignment-trigger writes in changes; a stale version still changes zero rows.
   const result=await db.prepare("UPDATE tasks SET title=?,description=?,status=?,priority=?,assignee_id=?,due_date=?,position=?,labels=?,assignee_ids=?,description_rich=?,subtasks=?,version=version+1,updated_at=datetime('now') WHERE id=? AND version=?").bind(data.title.trim(),data.description,data.status,data.priority,assignees[0]||null,data.due_date||null,data.position,JSON.stringify(labels),JSON.stringify(assignees),JSON.stringify(rich),JSON.stringify(subtasks),previous.id,data.version).run();
   requireValue(result.meta.changes>0,'La tarea cambió o fue eliminada. Actualiza el tablero.',409);const changes=describeTaskChanges(taskWithLabels(previous),{...data,title:data.title.trim(),due_date:data.due_date||null,assignee_ids:assignees,subtasks,labels,description_rich:rich},columns,members);
   if(changes.length)await audit(db,user.id,'task.update',previous.id,board.id,{title:data.title.trim(),fields:changes.map(c=>c.field),changes});return json({ok:true});
  }
  const id=crypto.randomUUID();await db.prepare('INSERT INTO tasks(id,board_id,title,description,status,priority,assignee_id,due_date,position,created_by,labels,assignee_ids,description_rich,subtasks) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,board.id,data.title.trim(),data.description,data.status,data.priority,assignees[0]||null,data.due_date||null,data.position,user.id,JSON.stringify(labels),JSON.stringify(assignees),JSON.stringify(rich),JSON.stringify(subtasks)).run();await audit(db,user.id,'task.create',id,board.id,{title:data.title.trim()});return json({id},201);
 }
 if(match&&method==='DELETE'){
  const task=await db.prepare('SELECT board_id,title FROM tasks WHERE id=?').bind(match[1]).first();requireValue(task,'Tarea no encontrada',404);await boardAccess(db,user,task.board_id,true);
  const version=Number(url.searchParams.get('version'));requireValue(Number.isInteger(version)&&version>0,'Falta la versión');
  const result=await db.prepare('DELETE FROM tasks WHERE id=? AND version=?').bind(match[1],version).run();requireValue(result.meta.changes>0,'La tarea cambió o fue eliminada',409);await audit(db,user.id,'task.delete',match[1],task.board_id,{title:task.title});return json({ok:true});
 }
 throw new HttpError(404,'Ruta no encontrada');
}
