export function normalizeSubtasks(value){
 if(!Array.isArray(value)||value.length>50)throw new Error('Se admiten hasta 50 subtareas');
 const ids=new Set();return value.map(item=>{
  if(!item||typeof item.id!=='string'||!/^[\w-]{1,64}$/.test(item.id)||ids.has(item.id)||typeof item.text!=='string'||!item.text.trim()||item.text.length>200||typeof item.done!=='boolean')throw new Error('Subtarea inválida: escribe entre 1 y 200 caracteres');
  ids.add(item.id);return {id:item.id,text:item.text.trim(),done:item.done};
 });
}
