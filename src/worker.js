import {limitLoginIp,checkLoginChallenge,recordLoginFailure,clearAttempts,reservePasswordCheck} from './login-protection.js';
import {getFactor,mfaApi,verifyFactor} from './mfa.js';
import {token,digest,passwordHash,passwordMatches,validPassword,publicUser,constantEqual} from './security.js';
const DAY=86400000;
import {json,HttpError,requireValue,string,body,audit} from './http.js';
import {boardApi} from './boards.js';
import {preferenceApi} from './preferences.js';
const cookie=(value,age,local)=>`taskmon_session=${value}; HttpOnly; SameSite=Strict; Path=/taskmon; Max-Age=${age}${local?'':'; Secure'}`;
export default {
 async fetch(request,env){
  const url=new URL(request.url), path=url.pathname;
  const local=env.TASKMON_LOCAL==='true'&&['localhost','127.0.0.1'].includes(url.hostname);
  const configuredOrigin=env.TASKMON_ORIGIN;
  let canonical;
  if(!local){
   try{canonical=new URL(configuredOrigin);if(canonical.protocol!=='https:'||canonical.origin!==configuredOrigin)throw Error();}
   catch{return new Response('Configure TASKMON_ORIGIN before serving Taskmon.',{status:503,headers:{'Cache-Control':'no-store'}});}
  }
  if(!local&&url.origin!==canonical.origin){
   if(['GET','HEAD'].includes(request.method)&&['/taskmon','/taskmon/','/taskmon/index.html'].includes(path)){
    return Response.redirect(canonical.origin+'/taskmon/',302);
   }
   return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
  }
  if(path==='/')return Response.redirect(url.origin+'/taskmon/',302);
  if(path!=='/taskmon'&&!path.startsWith('/taskmon/'))return new Response(null,{status:404});
  if(path==='/taskmon')return Response.redirect(`${url.origin}/taskmon/`,308);
  let response;
  try {
   if(!path.startsWith('/taskmon/api/')) response=await env.ASSETS.fetch(request);
   else response=await api(request,env,url,local);
  }catch(error){if(!(error instanceof HttpError)) console.error('Taskmon request failed',error);response=json({error:error instanceof HttpError?error.message:'Error interno del servidor'},error.status||500);}
  const result=new Response(response.body,response);
  result.headers.set('X-Content-Type-Options','nosniff');result.headers.set('Referrer-Policy','same-origin');
  result.headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  result.headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  if(url.protocol==='https:')result.headers.set('Strict-Transport-Security','max-age=31536000');
  return result;
 }
};
async function api(request,env,url,local){
 const db=env.DB; requireValue(db,'La base de datos D1 no está configurada',503);
 const route=url.pathname.slice('/taskmon/api'.length), method=request.method;
 requireValue(url.protocol==='https:'||local,'HTTPS obligatorio',400);
 if(!['GET','HEAD'].includes(method))requireValue(request.headers.get('Origin')===url.origin,'Origen no permitido',403);
 if(route==='/login'&&method==='POST'){
  await limitLoginIp(env,request);
  const data=await body(request);requireValue(string(data.email,254)&&typeof data.password==='string'&&data.password.length<=256,'Credenciales inválidas');
  const email=data.email.trim().toLowerCase(), now=Date.now();
  const challenge=await checkLoginChallenge(env,request,url,email,data.turnstile_token,now);
  if(challenge.response)return challenge.response;
  const user=await db.prepare('SELECT * FROM users WHERE email=?').bind(email).first();
  const stored=user?.password_hash||`pbkdf2:100000:${'00'.repeat(32)}:${'00'.repeat(32)}`;
  const valid=await passwordMatches(data.password,stored);
  if(!user||!user.active||!valid){await recordLoginFailure(db,challenge.key,now);throw new HttpError(401,'Correo o contraseña incorrectos');}
  const factor=await getFactor(db,user.id);
  if(factor){
   if(!data.code)return json({mfa_required:true},202);
   await verifyFactor(db,env,factor,data.code);
  }
  const secret=token();
  const inserted=await db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) SELECT ?,u.id,? FROM users u LEFT JOIN user_mfa f ON f.user_id=u.id WHERE u.id=? AND u.active=1 AND u.password_hash=? AND f.enrollment_id IS ?").bind(await digest(secret),now+7*DAY,user.id,user.password_hash,factor?.enrollment_id??null).run();
  requireValue(inserted.meta.changes>0,'La cuenta ha cambiado. Vuelve a iniciar sesión.',409);
  await clearAttempts(db,challenge.key).run();
  await db.prepare('DELETE FROM sessions WHERE expires_at<?').bind(now).run();
  await audit(db,user.id,'login',user.id);return json({user:{...publicUser(user),mfa_enabled:!!factor}},200,{'Set-Cookie':cookie(secret,604800,local)});
 }
 if(route==='/bootstrap'&&method==='POST'){
  requireValue(env.BOOTSTRAP_TOKEN,'Configuración inicial deshabilitada',403);
  requireValue(constantEqual(request.headers.get('Authorization')||'',`Bearer ${env.BOOTSTRAP_TOKEN}`),'Acceso denegado',403);
  const data=await body(request);requireValue(string(data.name,100)&&string(data.email,254)&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)&&validPassword(data.password),'Nombre, correo y contraseña de al menos 12 caracteres requeridos');
  const id=crypto.randomUUID(),hash=await passwordHash(data.password);
  const result=await db.prepare("INSERT INTO users(id,email,name,password_hash,role,must_change_password) SELECT ?,?,?,?,'admin',0 WHERE NOT EXISTS(SELECT 1 FROM users)").bind(id,data.email.trim().toLowerCase(),data.name.trim(),hash).run();
  requireValue(result.meta.changes>0,'La aplicación ya está inicializada',409);
  return json({ok:true},201);
 }
 const raw=(request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('taskmon_session='))?.slice(16);
 const sessionHash=raw?await digest(raw):'';
 const user=await db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1').bind(sessionHash,Date.now()).first();
 requireValue(user,'Inicia sesión para continuar',401);
 if(route==='/me'&&method==='GET')return json({user:{...publicUser(user),mfa_enabled:!!await getFactor(db,user.id)}});
 if(route==='/logout'&&method==='POST'){await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(sessionHash).run();return json({ok:true},200,{'Set-Cookie':cookie('',0,local)});}
 if(route==='/password'&&method==='POST'){
  const data=await body(request);requireValue(typeof data.current==='string'&&data.current.length<=256&&validPassword(data.password),'La contraseña debe tener entre 12 y 256 caracteres');
  const attemptKey=await reservePasswordCheck(db,user.id);
  requireValue(await passwordMatches(data.current,user.password_hash),'Contraseña actual incorrecta',403);
  await db.batch([db.prepare('UPDATE users SET password_hash=?,must_change_password=0 WHERE id=?').bind(await passwordHash(data.password),user.id),db.prepare('DELETE FROM sessions WHERE user_id=?').bind(user.id),clearAttempts(db,attemptKey)]);
  return json({ok:true},200,{'Set-Cookie':cookie('',0,local)});
 }
 requireValue(!user.must_change_password,'Debes cambiar tu contraseña temporal',403);
 if(route==='/mfa'||route.startsWith('/mfa/'))return mfaApi(request,env,user,sessionHash,route,method);
 if(['/preferences','/board-order','/board-visibility','/sync'].includes(route))return preferenceApi(request,db,user,url,route,method);
 if(route==='/users'&&method==='GET'){
  if(user.role==='admin')return json({users:(await db.prepare('SELECT id,email,name,role,active FROM users ORDER BY name').all()).results});
  return json({users:(await db.prepare("SELECT DISTINCT u.id,u.name,u.active,(u.role='admin') AS is_admin FROM users u WHERE u.id=? OR EXISTS(SELECT 1 FROM board_members a JOIN board_members b ON a.board_id=b.board_id WHERE a.user_id=? AND b.user_id=u.id) ORDER BY u.name").bind(user.id,user.id).all()).results});
 }
 if(route==='/users'&&method==='POST'){
  requireValue(user.role==='admin','Solo administradores',403);const data=await body(request);
  requireValue(string(data.name,100)&&string(data.email,254)&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)&&validPassword(data.password)&&['admin','member'].includes(data.role),'Datos de usuario inválidos');
  requireValue(!await db.prepare('SELECT id FROM users WHERE email=?').bind(data.email.trim()).first(),'Ese correo ya existe',409);
  const id=crypto.randomUUID();await db.prepare('INSERT INTO users(id,email,name,password_hash,role) VALUES(?,?,?,?,?)').bind(id,data.email.trim().toLowerCase(),data.name.trim(),await passwordHash(data.password),data.role).run();
  await audit(db,user.id,'user.create',id);return json({id},201);
 }
 const userMatch=route.match(/^\/users\/([\w-]+)$/);
 const resetMatch=route.match(/^\/users\/([\w-]+)\/password$/);
 if(resetMatch&&method==='POST'){
  requireValue(user.role==='admin','Solo administradores',403);const data=await body(request),id=resetMatch[1];
  requireValue(id!==user.id,'Usa el cambio de contraseña de tu cuenta');requireValue(validPassword(data.password),'La contraseña debe tener entre 12 y 256 caracteres');
  requireValue(await db.prepare('SELECT id FROM users WHERE id=?').bind(id).first(),'Usuario no encontrado',404);
  await db.batch([db.prepare('UPDATE users SET password_hash=?,must_change_password=1 WHERE id=?').bind(await passwordHash(data.password),id),db.prepare('DELETE FROM sessions WHERE user_id=?').bind(id)]);
  await audit(db,user.id,'user.password.reset',id);return json({ok:true});
 }
 if(userMatch&&method==='PATCH'){
  requireValue(user.role==='admin','Solo administradores',403);const data=await body(request),id=userMatch[1];
  requireValue(id!==user.id,'No puedes modificar tu propio acceso');requireValue(['admin','member'].includes(data.role)&&[0,1].includes(data.active),'Permisos inválidos');
  requireValue(await db.prepare('SELECT id FROM users WHERE id=?').bind(id).first(),'Usuario no encontrado',404);
  await db.batch([db.prepare('UPDATE users SET role=?,active=? WHERE id=?').bind(data.role,data.active,id),db.prepare('DELETE FROM sessions WHERE user_id=?').bind(id)]);await audit(db,user.id,'user.access',id);return json({ok:true});
 }
 return boardApi(request,db,user,url,route,method);
}
