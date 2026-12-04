import {json,requireValue,body,boardAccess,audit} from './http.js';
export async function collaborationApi(request,db,user,url,route,method){
 const activity=route.match(/^\/boards\/([\w-]+)\/activity$/),comments=route.match(/^\/tasks\/([\w-]+)\/comments$/),comment=route.match(/^\/comments\/(\d+)(\/seen)?$/);
 if(activity){
  requireValue(method==='GET','Método no permitido',405);await boardAccess(db,user,activity[1]);
  const before=Number(url.searchParams.get('before')||Number.MAX_SAFE_INTEGER);requireValue(Number.isSafeInteger(before)&&before>0,'Cursor inválido');
  const rows=(await db.prepare('SELECT a.*,u.name AS actor_name FROM audit_log a LEFT JOIN users u ON u.id=a.actor_id WHERE a.board_id=? AND a.id<? ORDER BY a.id DESC LIMIT 51').bind(activity[1],before).all()).results;
  return json({activity:rows.slice(0,50).map(r=>({...r,details:JSON.parse(r.details)})),more:rows.length>50});
 }
 if(comments){
  const task=await db.prepare('SELECT * FROM tasks WHERE id=?').bind(comments[1]).first();requireValue(task,'Tarea no encontrada',404);await boardAccess(db,user,task.board_id);
  if(method==='GET'){
   const before=Number(url.searchParams.get('before')||Number.MAX_SAFE_INTEGER);requireValue(Number.isSafeInteger(before)&&before>0,'Cursor inválido');
   const rows=(await db.prepare('SELECT c.*,u.name AS author_name,s.name AS seen_name FROM task_comments c JOIN users u ON u.id=c.author_id LEFT JOIN users s ON s.id=c.seen_by WHERE c.task_id=? AND c.id<? ORDER BY c.id DESC LIMIT 51').bind(task.id,before).all()).results;
   return json({comments:rows.slice(0,50).reverse(),more:rows.length>50});
  }
  requireValue(method==='POST','Método no permitido',405);const data=await body(request);requireValue(typeof data.body==='string'&&data.body.trim().length>0&&data.body.length<=4000,'El comentario debe tener entre 1 y 4.000 caracteres');
  await db.prepare('INSERT INTO task_comments(task_id,author_id,body) VALUES(?,?,?)').bind(task.id,user.id,data.body.trim()).run();await audit(db,user.id,'comment.create',task.id,task.board_id,{title:task.title});return json({ok:true},201);
 }
 if(comment){
  const c=await db.prepare('SELECT c.*,t.board_id,t.title FROM task_comments c JOIN tasks t ON t.id=c.task_id WHERE c.id=?').bind(Number(comment[1])).first();requireValue(c,'Comentario no encontrado',404);const board=await boardAccess(db,user,c.board_id);
  let result,action;
  if(comment[2]){
   requireValue(method==='PUT','Método no permitido',405);const data=await body(request);requireValue(typeof data.seen==='boolean'&&Number.isInteger(data.version),'Datos inválidos');
   result=await db.prepare("UPDATE task_comments SET seen_by=?,seen_at=?,version=version+1 WHERE id=? AND version=?").bind(data.seen?user.id:null,data.seen?new Date().toISOString():null,c.id,data.version).run();action=data.seen?'comment.seen':'comment.unseen';
  }else{
   requireValue(method==='DELETE','Método no permitido',405);requireValue(c.author_id===user.id||board.member_role==='admin','Solo el autor o un administrador del tablero puede borrar el comentario',403);const version=Number(url.searchParams.get('version'));requireValue(Number.isInteger(version)&&version>0,'Falta la versión');
   result=await db.prepare('DELETE FROM task_comments WHERE id=? AND version=?').bind(c.id,version).run();action='comment.delete';
  }
  requireValue(result.meta.changes===1,'El comentario ha cambiado. Vuelve a intentarlo.',409);await audit(db,user.id,action,c.task_id,c.board_id,{title:c.title});return json({ok:true});
 }
 return null;
}
