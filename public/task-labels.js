export function normalizeLabels(value){
 if(!Array.isArray(value)||value.length>20)throw new Error('Máximo 20 subetiquetas por tarea');
 const labels=[],seen=new Set();
 for(const entry of value){
  if(typeof entry!=='string'||!entry.trim()||entry.trim().length>40)throw new Error('Cada subetiqueta debe tener entre 1 y 40 caracteres');
  const text=entry.trim(),key=text.toLocaleLowerCase('es');if(!seen.has(key)){labels.push(text);seen.add(key);}
 }
 return labels;
}
