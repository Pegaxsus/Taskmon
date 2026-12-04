import {digest} from './security.js';
import {HttpError,json,requireValue} from './http.js';

const windowMs=15*60*1000;
const challengeAt=5;
const turnstileAction='taskmon_login';
const ipOf=request=>request.headers.get('CF-Connecting-IP')||'unknown';
const increment=(db,key,now)=>db.prepare(
 'INSERT INTO login_attempts(key,attempts,reset_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN reset_at<=? THEN 1 ELSE attempts+1 END,reset_at=CASE WHEN reset_at<=? THEN excluded.reset_at ELSE reset_at END RETURNING attempts'
).bind(key,now+windowMs,now,now).first();

export async function limitLoginIp(env,request){
 requireValue(env.TASKMON_LOGIN_LIMIT,'Inicio de sesión no disponible temporalmente',503);
 const {success}=await env.TASKMON_LOGIN_LIMIT.limit({key:'taskmon-login:'+ipOf(request)});
 requireValue(success,'Demasiadas solicitudes desde esta conexión. Espera un minuto y vuelve a intentarlo.',429);
}

export async function checkLoginChallenge(env,request,url,email,value,now){
 const key=await digest('login-failure:v2:'+email);
 const row=await env.DB.prepare('SELECT attempts FROM login_attempts WHERE key=? AND reset_at>?').bind(key,now).first();
 if((row?.attempts||0)<challengeAt)return {key};
 requireValue(env.TASKMON_TURNSTILE_SITE_KEY&&env.TASKMON_TURNSTILE_SECRET,'Verificación de acceso no disponible temporalmente',503);
 if(typeof value!=='string'||!value||value.length>2048)return {response:json({challenge_required:true,sitekey:env.TASKMON_TURNSTILE_SITE_KEY},202)};
 const data=new URLSearchParams({secret:env.TASKMON_TURNSTILE_SECRET,response:value});
 const ip=ipOf(request);if(ip!=='unknown')data.set('remoteip',ip);
 let result;
 try{
  const response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:data,signal:AbortSignal.timeout(6000)});
  if(!response.ok)throw Error();
  result=await response.json();
 }catch{throw new HttpError(503,'No se pudo comprobar el reto. Inténtalo de nuevo.');}
 requireValue(result.success===true&&result.hostname===url.hostname&&result.action===turnstileAction,'La comprobación antibots no es válida o ha caducado. Inténtalo de nuevo.',403);
 return {key};
}

export async function recordLoginFailure(db,key,now){await increment(db,key,now);}
export const clearAttempts=(db,key)=>db.prepare('DELETE FROM login_attempts WHERE key=?').bind(key);

export async function reservePasswordCheck(db,userId,now=Date.now()){
 const key=await digest('password-change:v1:'+userId),row=await increment(db,key,now);
 requireValue(row.attempts<=5,'Demasiados intentos de verificar la contraseña actual. Espera 15 minutos.',429);
 return key;
}
