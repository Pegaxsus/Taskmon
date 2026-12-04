export const formats=['bold','italic','underline','strike'];
export function normalizeRich(value){
 if(!Array.isArray(value)||value.length>1000)throw new Error('Formato de descripción inválido');
 let length=0;const result=[];
 for(const item of value){
  if(!item||typeof item.text!=='string'||formats.some(key=>item[key]!==undefined&&typeof item[key]!=='boolean'))throw new Error('Formato de descripción inválido');
  length+=item.text.length;if(length>10000)throw new Error('La descripción admite hasta 10.000 caracteres');
  if(!item.text)continue;
  const run={text:item.text,...Object.fromEntries(formats.map(key=>[key,!!item[key]]))},last=result.at(-1);
  if(last&&formats.every(key=>last[key]===run[key]))last.text+=run.text;else result.push(run);
 }
 return result;
}
export const richPlain=value=>value.map(run=>run.text).join('');
const escape=value=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderRich(value){return normalizeRich(value).map(run=>{let html=escape(run.text);for(const [key,tag] of [['bold','strong'],['italic','em'],['underline','u'],['strike','s']])if(run[key])html=`<${tag}>${html}</${tag}>`;return html;}).join('');}
export function formatRange(value,start,end,format){
 if(!formats.includes(format))throw new Error('Formato inválido');
 const runs=normalizeRich(value),total=richPlain(runs).length;
 start=Math.max(0,Math.min(total,start));end=Math.max(start,Math.min(total,end));if(start===end){start=0;end=total;}
 let offset=0;const pieces=[];
 for(const run of runs){const a=offset,b=offset+run.text.length;offset=b;const cuts=[a,Math.max(a,Math.min(b,start)),Math.max(a,Math.min(b,end)),b];for(let i=0;i<3;i++)if(cuts[i+1]>cuts[i])pieces.push({...run,text:run.text.slice(cuts[i]-a,cuts[i+1]-a),selected:cuts[i]>=start&&cuts[i+1]<=end});}
 const enabled=!pieces.filter(p=>p.selected).every(p=>p[format]);
 return normalizeRich(pieces.map(({selected,...run})=>selected?{...run,[format]:enabled}:run));
}
