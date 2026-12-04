import {normalizeLabels} from './task-labels.js';
export function createLabelEditor(esc){
 const list=document.getElementById('task-label-list'),input=document.getElementById('task-label-input'),controls=document.getElementById('task-label-controls'),error=document.getElementById('task-label-error');
 let labels=[],readOnly=false;
 function render(){list.innerHTML=labels.map((label,i)=>`<span class="task-label">${esc(label)}${readOnly?'':`<button type="button" data-remove-label="${i}" aria-label="Quitar subetiqueta ${esc(label)}">×</button>`}</span>`).join('')||'<span class="labels-empty">Sin subetiquetas</span>';}
 function add(){
  if(readOnly||!input.value.trim())return;
  labels=normalizeLabels([...labels,input.value]);input.value='';error.textContent='';render();
 }
 document.getElementById('add-task-label').onclick=()=>{try{add();input.focus();}catch(e){error.textContent=e.message;}};
 input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();try{add();}catch(errorValue){error.textContent=errorValue.message;}}});
 list.addEventListener('click',e=>{const button=e.target.closest('[data-remove-label]');if(!button||readOnly)return;labels.splice(Number(button.dataset.removeLabel),1);error.textContent='';render();});
 return {
  reset(value=[],locked=false){labels=normalizeLabels(value);readOnly=locked;controls.hidden=readOnly;input.value='';error.textContent='';render();},
  value(){add();return labels.slice();}
 };
}
