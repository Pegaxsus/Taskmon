import qrcode from 'qrcode-generator';
import {body,json,requireValue,audit,HttpError} from './http.js';
import {constantEqual,digest,passwordMatches,token} from './security.js';

const encoder=new TextEncoder(), decoder=new TextDecoder();
const base32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const bytes=hex=>Uint8Array.from(hex.match(/../g)||[],v=>parseInt(v,16));
const hex=raw=>Array.from(new Uint8Array(raw),v=>v.toString(16).padStart(2,'0')).join('');
function base32Encode(raw){
 let acc=0,bits=0,result='';
 for(const b of raw){acc=(acc<<8)|b;bits+=8;while(bits>=5){bits-=5;result+=base32[(acc>>bits)&31];}}
 return bits?result+base32[(acc<<(5-bits))&31]:result;
}
export async function totp(secret,step,digits=6){
 const counter=new DataView(new ArrayBuffer(8));counter.setBigUint64(0,BigInt(step));
 const key=await crypto.subtle.importKey('raw',bytes(secret),{name:'HMAC',hash:'SHA-1'},false,['sign']);
 const mac=new Uint8Array(await crypto.subtle.sign('HMAC',key,counter));
 const offset=mac.at(-1)&15, number=new DataView(mac.buffer).getUint32(offset)&0x7fffffff;
 return String(number%10**digits).padStart(digits,'0');
}
async function matchingStep(secret,code,now=Date.now()){
 if(!/^\d{6}$/.test(code))return -1;
 const step=Math.floor(now/30000),steps=[step,step-1,step+1];
 const codes=await Promise.all(steps.map(s=>totp(secret,s)));
 return steps[codes.findIndex(c=>constantEqual(c,code))]??-1;
}
async function keyFor(env){
 requireValue(/^[\da-f]{64}$/i.test(env.TASKMON_MFA_KEY||''),'Verificación en dos pasos no disponible. Contacta con el administrador.',503);
 return crypto.subtle.importKey('raw',bytes(env.TASKMON_MFA_KEY),'AES-GCM',false,['encrypt','decrypt']);
}
async function seal(env,context,value){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(context)},await keyFor(env),encoder.encode(JSON.stringify(value)));
 return hex(iv)+hex(cipher);
}
async function unseal(env,context,box){
 const key=await keyFor(env);
 try{
  if(typeof box!=='string'||!/^([\da-f]{2}){29,512}$/.test(box))throw Error();
  return JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(box.slice(0,24)),additionalData:encoder.encode(context)},key,bytes(box.slice(24)))));
 }catch{throw new HttpError(400,'La configuración o el código ya no son válidos');}
}
const factorContext=id=>'taskmon:factor:'+id;
export const getFactor=(db,id)=>db.prepare('SELECT * FROM user_mfa WHERE user_id=?').bind(id).first();
const cleanCode=value=>typeof value==='string'&&value.length<=40?value.trim().toLowerCase().replaceAll('-',''):'';
async function limit(db,id,operation){
 const key=await digest('mfa:'+operation+':'+id),now=Date.now();
 const row=await db.prepare('INSERT INTO login_attempts(key,attempts,reset_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN reset_at<=? THEN 1 ELSE attempts+1 END,reset_at=CASE WHEN reset_at<=? THEN excluded.reset_at ELSE reset_at END RETURNING attempts').bind(key,now+300000,now,now).first();
 requireValue(row.attempts<=8,'Demasiados intentos de verificación. Espera cinco minutos.',429);
}
export async function verifyFactor(db,env,factor,value){
 await limit(db,factor.user_id,'verify');
 const code=cleanCode(value);let changed;
 if(/^[\da-f]{20}$/.test(code)){
  const hashes=JSON.parse(factor.recovery_hashes),hash=await digest(code);
  requireValue(hashes.some(h=>constantEqual(h,hash)),'Código de verificación incorrecto o ya utilizado',403);
  changed=await db.prepare('UPDATE user_mfa SET recovery_hashes=? WHERE user_id=? AND enrollment_id=? AND recovery_hashes=?').bind(JSON.stringify(hashes.filter(h=>h!==hash)),factor.user_id,factor.enrollment_id,factor.recovery_hashes).run();
 }else{
  const {secret}=await unseal(env,factorContext(factor.user_id),factor.secret_box);
  const step=await matchingStep(secret,code);
  requireValue(step>=0&&step>factor.last_step,'Código de verificación incorrecto o ya utilizado',403);
  changed=await db.prepare('UPDATE user_mfa SET last_step=? WHERE user_id=? AND enrollment_id=? AND last_step<?').bind(step,factor.user_id,factor.enrollment_id,step).run();
 }
 requireValue(changed.meta.changes>0,'Código de verificación incorrecto o ya utilizado',403);
}
export async function mfaApi(request,env,user,sessionHash,route,method){
 const db=env.DB,factor=await getFactor(db,user.id);
 if(route==='/mfa'&&method==='GET')return json({enabled:!!factor,available:!!factor||/^[\da-f]{64}$/i.test(env.TASKMON_MFA_KEY||'')});
 requireValue(method==='POST'&&['/mfa/setup','/mfa/enable','/mfa/disable'].includes(route),'Operación no disponible',405);
 const data=await body(request),context='taskmon:setup:'+user.id+':'+sessionHash;
 await limit(db,user.id,'settings');
 if(route==='/mfa/setup'){
  requireValue(!factor,'La verificación ya está activa',409);
  const secret=token().slice(0,40),ticket=await seal(env,context,{secret,expires:Date.now()+600000});
  const key=base32Encode(bytes(secret)),qr=qrcode(0,'M');
  qr.addData('otpauth://totp/Taskmon:'+encodeURIComponent(user.email)+'?secret='+key+'&issuer=Taskmon');qr.make();
  return json({ticket,key,qr:qr.createDataURL(4)});
 }
 requireValue(typeof data.password==='string'&&data.password.length<=256&&await passwordMatches(data.password,user.password_hash),'Contraseña actual incorrecta',403);
 if(route==='/mfa/enable'){
  requireValue(!factor,'La verificación ya está activa',409);
  const {secret,expires}=await unseal(env,context,data.ticket);
  requireValue(expires>Date.now(),'La configuración ha caducado. Genera otro código QR.',400);
  const step=await matchingStep(secret,cleanCode(data.code));requireValue(step>=0,'Código de verificación incorrecto',403);
  const codes=Array.from({length:10},()=>token().slice(0,20)),hashes=await Promise.all(codes.map(digest)),id=crypto.randomUUID();
  const secretBox=await seal(env,factorContext(user.id),{secret});
  const result=await db.batch([
   db.prepare('INSERT OR IGNORE INTO user_mfa(user_id,enrollment_id,secret_box,last_step,recovery_hashes) SELECT u.id,?,?,?,? FROM users u JOIN sessions s ON s.user_id=u.id WHERE u.id=? AND u.active=1 AND u.password_hash=? AND s.token_hash=? AND s.expires_at>?').bind(id,secretBox,step,JSON.stringify(hashes),user.id,user.password_hash,sessionHash,Date.now()),
   db.prepare('DELETE FROM sessions WHERE user_id=? AND EXISTS(SELECT 1 FROM user_mfa WHERE user_id=? AND enrollment_id=?)').bind(user.id,user.id,id)
  ]);
  requireValue(result[0].meta.changes>0,'La cuenta ha cambiado. Vuelve a iniciar sesión.',409);
  try{await audit(db,user.id,'mfa.enable',user.id);}catch{console.error('Taskmon MFA activation audit failed');}
  return json({codes:codes.map(c=>c.match(/.{5}/g).join('-'))});
 }
 requireValue(factor,'La verificación no está activa',409);
 await verifyFactor(db,env,factor,data.code);
 const result=await db.batch([
  db.prepare('DELETE FROM user_mfa WHERE user_id=? AND enrollment_id=? AND EXISTS(SELECT 1 FROM sessions WHERE user_id=? AND token_hash=? AND expires_at>?)').bind(user.id,factor.enrollment_id,user.id,sessionHash,Date.now()),
  db.prepare('DELETE FROM sessions WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM user_mfa WHERE user_id=?)').bind(user.id,user.id)
 ]);
 requireValue(result[0].meta.changes>0,'La cuenta ha cambiado. Vuelve a iniciar sesión.',409);
 await audit(db,user.id,'mfa.disable',user.id);
 return json({ok:true});
}
