import {t} from './i18n.js';
import {normalizeSubtasks} from './task-subtasks.js';

const pencil='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m4 20 4-1 12-12-3-3L5 16l-1 4Z"/></svg>';
const grip='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="5" r="1.5"/><circle cx="15" cy="5" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="15" cy="19" r="1.5"/></svg>';

export function createSubtaskEditor(esc){
 const list=document.getElementById('task-subtask-list');
 const input=document.getElementById('task-subtask-input');
 const controls=document.getElementById('task-subtask-controls');
 const error=document.getElementById('task-subtask-error');
 const empty=document.getElementById('subtasks-empty');
 const reorder=document.getElementById('reorder-subtasks');
 const dialog=list.closest('dialog');
 let subtasks=[],readOnly=false,ordering=false,editing=null;
 let drag=null;

 function action(name,label,icon){
  const keys=name==='move'?' aria-keyshortcuts="ArrowUp ArrowDown"':'';
  return `<button type="button" class="subtask-action" data-subtask-action="${name}" aria-label="${esc(label)}" title="${esc(label)}"${keys}>${icon}</button>`;
 }
 function render(){
  clearDrag();
  if(subtasks.length<2)ordering=false;
  reorder.hidden=readOnly||subtasks.length<2;
  reorder.setAttribute('aria-pressed',String(ordering));
  empty.hidden=!!subtasks.length;
  list.innerHTML=subtasks.map(item=>{
   const editingTitle=editing?.id===item.id;
   const checkbox=`<input type="checkbox" data-subtask-check ${item.done?'checked':''} ${readOnly?'disabled':''}>`;
   const title=editingTitle
    ?`<div class="subtask-title">${checkbox}<input type="text" class="subtask-title-input" aria-label="${esc(t('Título de la subtarea'))}" maxlength="200" value="${esc(editing.text)}"></div>`
    :`<label class="subtask-title">${checkbox}<span class="${item.done?'subtask-done':''}">${esc(item.text)}</span></label>`;
   const handle=ordering?action('move',t('Arrastrar subtarea {name}',{name:item.text}),grip):'';
   const editButton=editingTitle?action('save',t('Guardar título de la subtarea'),'✓')
    :action('edit',t('Editar subtarea {name}',{name:item.text}),pencil);
   const buttons=readOnly?'':editButton+action('remove',t('Quitar subtarea {name}',{name:item.text}),'×');
   return `<li data-subtask-id="${esc(item.id)}"><div class="subtask-row">${handle}${title}${buttons}</div></li>`;
  }).join('');
 }
 function focusRow(id,selector){
  list.querySelector(`[data-subtask-id="${id}"] ${selector}`)?.focus();
 }
 function moveSubtask(id,targetId,after){
  const from=subtasks.findIndex(item=>item.id===id);
  const target=subtasks.findIndex(item=>item.id===targetId);
  if(from<0||target<0||from===target)return;
  const index=target+Number(after);
  const [item]=subtasks.splice(from,1);
  subtasks.splice(index-Number(from<index),0,item);
  render();
  focusRow(id,'[data-subtask-action="move"]');
 }
 function dropTarget(){
  const row=document.elementFromPoint(drag.x,drag.y)?.closest('[data-subtask-id]');
  if(!row||!list.contains(row)||row===drag.source)return null;
  const {top,height}=row.getBoundingClientRect();
  return {row,after:drag.y>top+height/2};
 }
 function clearDrag(){
  if(!drag)return;
  const {pointer,source,marker,frame}=drag;
  drag=null;
  cancelAnimationFrame(frame);
  source.classList.remove('subtask-dragging');
  marker?.removeAttribute('data-subtask-drop');
  if(list.hasPointerCapture(pointer))list.releasePointerCapture(pointer);
 }
 function updateDrag(){
  if(!drag)return;
  const {top,bottom,left,right}=dialog.getBoundingClientRect();
  if(drag.x>=left&&drag.x<=right&&drag.y>=top&&drag.y<=bottom){
   if(drag.y<top+36)dialog.scrollTop-=12;
   else if(drag.y>bottom-36)dialog.scrollTop+=12;
  }
  const target=dropTarget();
  if(drag.marker!==target?.row)drag.marker?.removeAttribute('data-subtask-drop');
  drag.marker=target?.row;
  drag.marker?.setAttribute('data-subtask-drop',target.after?'after':'before');
  drag.frame=requestAnimationFrame(updateDrag);
 }
 list.addEventListener('pointerdown',event=>{
  const handle=event.target.closest('[data-subtask-action="move"]');
  if(!handle||!ordering||readOnly||drag||event.button!==0)return;
  event.preventDefault();
  handle.focus({preventScroll:true});
  list.setPointerCapture(event.pointerId);
  const source=handle.closest('li');
  source.classList.add('subtask-dragging');
  drag={pointer:event.pointerId,source,x:event.clientX,y:event.clientY,frame:requestAnimationFrame(updateDrag)};
 });
 list.addEventListener('pointermove',event=>{
  if(drag?.pointer!==event.pointerId)return;
  drag.x=event.clientX;
  drag.y=event.clientY;
 });
 list.addEventListener('pointerup',event=>{
  if(drag?.pointer!==event.pointerId)return;
  drag.x=event.clientX;
  drag.y=event.clientY;
  const target=dropTarget(),id=drag.source.dataset.subtaskId;
  clearDrag();
  if(target)moveSubtask(id,target.row.dataset.subtaskId,target.after);
 });
 list.addEventListener('lostpointercapture',event=>{
  if(drag?.pointer===event.pointerId)clearDrag();
 });
 dialog.addEventListener('close',clearDrag);
 function finishTitle(){
  if(!editing)return;
  subtasks=normalizeSubtasks(subtasks.map(item=>item.id===editing.id?{...item,text:editing.text}:item));
  editing=null;
 }
 function add(){
  if(readOnly||!input.value.trim())return;
  subtasks=normalizeSubtasks([...subtasks,{id:crypto.randomUUID(),text:input.value,done:false}]);
  input.value='';
  render();
 }
 function attempt(callback){
  try{callback();error.textContent='';}catch(e){error.textContent=t(e.message);}
 }
 function addFromInput(){
  attempt(()=>{add();input.focus();});
 }
 document.getElementById('add-task-subtask').onclick=addFromInput;
 input.addEventListener('keydown',event=>{
  if(event.key==='Enter'){event.preventDefault();addFromInput();}
 });
 reorder.onclick=()=>{ordering=!ordering;render();};
 list.addEventListener('input',event=>{
  if(event.target.matches('.subtask-title-input')&&editing)editing.text=event.target.value;
 });
 list.addEventListener('change',event=>{
  if(readOnly||!event.target.matches('[data-subtask-check]'))return;
  const item=subtasks.find(subtask=>subtask.id===event.target.closest('li').dataset.subtaskId);
  item.done=event.target.checked;
  event.target.parentElement.querySelector('span')?.classList.toggle('subtask-done',item.done);
 });
 list.addEventListener('keydown',event=>{
  if(event.target.matches('[data-subtask-action="move"]')&&['ArrowUp','ArrowDown'].includes(event.key)){
   event.preventDefault();
   const row=event.target.closest('li'),down=event.key==='ArrowDown';
   const target=down?row.nextElementSibling:row.previousElementSibling;
   if(target)moveSubtask(row.dataset.subtaskId,target.dataset.subtaskId,down);
   return;
  }
  if(!event.target.matches('.subtask-title-input')||!['Enter','Escape'].includes(event.key))return;
  event.preventDefault();
  event.stopPropagation();
  const id=editing.id;
  attempt(()=>{
   if(event.key==='Enter')finishTitle();
   else editing=null;
   render();
   focusRow(id,'[data-subtask-action="edit"]');
  });
 });
 list.addEventListener('click',event=>{
  const button=event.target.closest('[data-subtask-action]');
  if(!button||readOnly||button.dataset.subtaskAction==='move')return;
  const id=button.closest('li').dataset.subtaskId;
  const index=subtasks.findIndex(item=>item.id===id),item=subtasks[index];
  const name=button.dataset.subtaskAction;
  attempt(()=>{
   if(name==='edit'){
    finishTitle();
    editing={id,text:item.text};
    render();
    const field=list.querySelector('.subtask-title-input');
    field.focus();
    field.select();
   }else if(name==='save'){
    finishTitle();
    render();
    focusRow(id,'[data-subtask-action="edit"]');
   }else if(name==='remove'){
    if(editing?.id===id)editing=null;
    subtasks.splice(index,1);
    render();
    const next=subtasks[Math.min(index,subtasks.length-1)];
    if(next)focusRow(next.id,'[data-subtask-action="remove"]');
    else input.focus();
   }
  });
 });
 return {
  reset(value=[],locked=false){
   subtasks=normalizeSubtasks(value);
   readOnly=locked;
   ordering=false;
   editing=null;
   controls.hidden=locked;
   input.value='';
   error.textContent='';
   render();
  },
  value(){
   if(editing){finishTitle();render();}
   add();
   return normalizeSubtasks(subtasks);
  }
 };
}
