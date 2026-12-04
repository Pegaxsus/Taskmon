const encoder = new TextEncoder();
const hex = buffer => Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2,'0')).join('');
const unhex = value => Uint8Array.from(value.match(/../g) || [], v => parseInt(v,16));
export const token = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const digest = async value => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
export async function passwordHash(password, salt = token()) {
 const key = await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
 const hash = await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unhex(salt),iterations:100000},key,256);
 return `pbkdf2:100000:${salt}:${hex(hash)}`;
}
export async function passwordMatches(password, stored) {
 const actual = await passwordHash(password, stored.split(':')[2]);
 return constantEqual(actual,stored);
}
export function constantEqual(a,b) {
 if(a.length !== b.length) return false;
 let diff=0; for(let i=0;i<a.length;i++) diff |= a.charCodeAt(i)^b.charCodeAt(i);
 return diff === 0;
}
export function validPassword(value) { return typeof value === 'string' && value.length >= 12 && value.length <= 256; }
export const publicUser = u => ({id:u.id,email:u.email,name:u.name,role:u.role,active:u.active,must_change_password:u.must_change_password});
