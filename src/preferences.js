import {json,requireValue,body,boardAccess} from './http.js';
import {digest} from './security.js';
export async function visibleBoards(db,user){
 return (await db.prepare("SELECT b.*,m.role AS member_role,COALESCE(o.hidden,0) AS hidden FROM boards b JOIN board_members m ON m.board_id=b.id LEFT JOIN user_board_order o ON o.board_id=b.id AND o.user_id=m.user_id WHERE m.user_id=? AND (b.type<>'personal' OR b.owner_id=?) ORDER BY o.position IS NULL,o.position,CASE b.type WHEN 'general' THEN 0 WHEN 'personal' THEN 1 ELSE 2 END,b.created_at,b.id").bind(user.id,user.id).all()).results;
}
export async function preferences(db,user){return await db.prepare('SELECT theme FROM user_preferences WHERE user_id=?').bind(user.id).first()||{theme:'dark'};}
export async function preferenceApi(request,db,user,url,route,method){
 if(route==='/preferences'){
  if(method==='GET')return json(await preferences(db,user));
  requireValue(method==='PUT','Método no permitido',405);const data=await body(request);
  requireValue(['dark','light'].includes(data.theme),'Tema inválido');
  await db.prepare('INSERT INTO user_preferences(user_id,theme) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET theme=excluded.theme').bind(user.id,data.theme).run();return json({theme:data.theme});
 }
 if(route==='/board-order'){
  requireValue(method==='PUT','Método no permitido',405);const data=await body(request),boards=await visibleBoards(db,user);
  requireValue(Array.isArray(data.board_ids)&&data.board_ids.length===boards.length&&new Set(data.board_ids).size===boards.length&&data.board_ids.every(id=>boards.some(b=>b.id===id)),'La lista de tableros cambió. Actualiza y vuelve a ordenar.',409);
  const statements=[db.prepare('DELETE FROM user_board_order WHERE user_id=?').bind(user.id)];
  data.board_ids.forEach((id,i)=>statements.push(db.prepare('INSERT INTO user_board_order(user_id,board_id,position,hidden) VALUES(?,?,?,?)').bind(user.id,id,i,boards.find(b=>b.id===id).hidden)));
  await db.batch(statements);return json({ok:true});
 }
 if(route==='/board-visibility'){
  requireValue(method==='PUT','Método no permitido',405);const data=await body(request);
  requireValue(typeof data.board_id==='string'&&typeof data.hidden==='boolean','Preferencia inválida');
  await boardAccess(db,user,data.board_id);
  // Materialize the full effective order so first-time hiding cannot move an unranked board.
  const boards=await visibleBoards(db,user),statements=[db.prepare('DELETE FROM user_board_order WHERE user_id=?').bind(user.id)];
  boards.forEach((b,i)=>statements.push(db.prepare('INSERT INTO user_board_order(user_id,board_id,position,hidden) VALUES(?,?,?,?)').bind(user.id,b.id,i,b.id===data.board_id?Number(data.hidden):b.hidden)));
  await db.batch(statements);
  return json({ok:true});
 }
 if(route==='/sync'){
  requireValue(method==='GET','Método no permitido',405);
  const boards=await visibleBoards(db,user),id=url.searchParams.get('board');
  // Only fingerprint data already visible to this account. Never expose a global activity counter.
  let tasks=[],columns=[],views=[],members=[],activity=[];
  const mine=url.searchParams.get('mine')==='1';
  if(id&&!mine){
   if(!boards.some(b=>b.id===id))return json({revision:await digest(JSON.stringify({boards,removed:id,preferences:await preferences(db,user)})),removed:true});
   await boardAccess(db,user,id);
   [tasks,columns,views,members]=await Promise.all([
    db.prepare('SELECT id,version,status,assignee_id FROM tasks WHERE board_id=? ORDER BY id').bind(id).all(),
    db.prepare('SELECT key,name,position,is_done FROM board_columns WHERE board_id=? ORDER BY position').bind(id).all(),
    db.prepare('SELECT kind,config FROM board_views WHERE board_id=? ORDER BY kind').bind(id).all(),
    db.prepare('SELECT user_id,role FROM board_members WHERE board_id=? ORDER BY user_id').bind(id).all()
   ]);tasks=tasks.results;columns=columns.results;views=views.results;members=members.results;
  }else if(mine){tasks=(await db.prepare("SELECT t.id,t.version,t.status,t.assignee_id,(SELECT count(*) FROM task_comments tc WHERE tc.task_id=t.id) AS comment_count,b.name,c.name AS column_name,c.is_done FROM tasks t JOIN boards b ON b.id=t.board_id JOIN board_members m ON m.board_id=b.id JOIN board_columns c ON c.board_id=b.id AND c.key=t.status WHERE m.user_id=? AND EXISTS(SELECT 1 FROM task_assignees ta WHERE ta.task_id=t.id AND ta.user_id=?) AND (b.type<>'personal' OR b.owner_id=?) ORDER BY t.id").bind(user.id,user.id,user.id).all()).results;}
  if(id&&!mine&&boards.some(b=>b.id===id))activity=(await db.prepare('SELECT MAX(id) AS latest FROM audit_log WHERE board_id=?').bind(id).all()).results;
  const users=user.role==='admin'?(await db.prepare('SELECT id,name,email,role,active FROM users ORDER BY id').all()).results:(await db.prepare('SELECT DISTINCT u.id,u.name,u.active,(u.role=\'admin\') AS is_admin FROM users u JOIN board_members b ON b.user_id=u.id JOIN board_members a ON a.board_id=b.board_id WHERE a.user_id=? ORDER BY u.id').bind(user.id).all()).results;
  const revision=await digest(JSON.stringify({boards,tasks,columns,views,members,activity,users,preferences:await preferences(db,user),role:user.role}));
  return json({revision,removed:false});
 }
 return null;
}
