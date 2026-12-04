export const json=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}});
export class HttpError extends Error {constructor(status,message){super(message);this.status=status;}}
export function requireValue(ok,message,status=400){if(!ok)throw new HttpError(status,message);}
export const string=(v,max=200)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
export async function body(request){
 requireValue((request.headers.get('content-type')||'').includes('application/json'),'Se requiere JSON',415);
 const raw=await request.text();requireValue(raw.length<200000,'Solicitud demasiado grande',413);
 try{const value=JSON.parse(raw);requireValue(value&&typeof value==='object'&&!Array.isArray(value),'Objeto JSON requerido');return value;}catch(error){if(error instanceof HttpError)throw error;throw new HttpError(400,'JSON inválido');}
}
export async function boardAccess(db,user,id,write=false,admin=false){
 const board=await db.prepare("SELECT b.*,m.role AS member_role FROM boards b JOIN board_members m ON m.board_id=b.id WHERE b.id=? AND m.user_id=? AND (b.type<>'personal' OR b.owner_id=?)").bind(id,user.id,user.id).first();
 requireValue(board,'Tablero no encontrado',404);
 requireValue(!write||board.member_role!=='reader','Tu acceso a este tablero es de solo lectura',403);
 requireValue(!admin||board.member_role==='admin','Solo administradores del tablero',403);return board;
}
export async function audit(db,user,action,target,boardId=null,details={}){await db.prepare('INSERT INTO audit_log(actor_id,action,target_id,board_id,details) VALUES(?,?,?,?,?)').bind(user,action,target,boardId,JSON.stringify(details)).run();}
