import {t} from './i18n.js';
import {localDay} from './task-due.js';
import {icons,colors,iconSvg} from './board-icons.js';
import {applyTheme} from './theme.js';

export function installLiveFeatures({state,api,send,load,renderBoards,renderTeam,toast,editable,currentBoard,handleForm,esc,isTaskDragging}){
 const $=id=>document.getElementById(id);
 let saving=false,boardDragging=null,revision=null,lastScope=null,polling=false,failures=0,pointerOrder=null;
 $('theme-toggle').onclick=async()=>{
  if(!state.user||saving)return;const old=document.documentElement.dataset.theme,next=old==='dark'?'light':'dark';saving=true;applyTheme(next);
  try{await send('/preferences','PUT',{theme:next});applyTheme(next,state.user.id);}catch(e){applyTheme(old);toast(e.message);}finally{saving=false;}
 };
 let selectedIcon='board',selectedColor='blue',appearanceBoard=null;
 function drawChoices(){
  $('icon-options').innerHTML=Object.entries(icons).map(([key,v])=>`<button type="button" class="icon-choice board-icon" data-icon="${key}" data-color="${selectedColor}" aria-label="${esc(t(v.name))}" aria-pressed="${selectedIcon===key}">${iconSvg(key)}</button>`).join('');
  $('color-options').innerHTML=Object.entries(colors).map(([key,name])=>`<button type="button" class="color-choice board-icon" data-color-choice="${key}" data-color="${key}" aria-label="${esc(t(name))}" aria-pressed="${selectedColor===key}"><span></span></button>`).join('');
 }
 $('board-appearance').onclick=()=>{if(!editable())return;const b=currentBoard();appearanceBoard=b.id;$('appearance-name').value=b.name;selectedIcon=b.icon||'board';selectedColor=b.color||'blue';drawChoices();$('appearance-form').querySelector('.form-error').textContent='';$('appearance-dialog').showModal();};
 $('icon-options').onclick=e=>{const b=e.target.closest('[data-icon]');if(b){selectedIcon=b.dataset.icon;drawChoices();}};
 $('color-options').onclick=e=>{const b=e.target.closest('[data-color-choice]');if(b){selectedColor=b.dataset.colorChoice;drawChoices();}};
 handleForm('appearance-form',async data=>{await send(`/boards/${appearanceBoard}/appearance`,'PUT',{name:data.name,icon:selectedIcon,color:selectedColor});$('appearance-dialog').close();await load(true);});
 async function setHidden(id,hidden){
  if(saving)return;saving=true;
  try{await send('/board-visibility','PUT',{board_id:id,hidden});await load(true);if(!state.boards.some(b=>b.hidden))$('hidden-boards-dialog').close();}
  catch(e){toast(e.message);}finally{saving=false;}
 }
 $('board-list').addEventListener('click',e=>{const button=e.target.closest('[data-hide-board]');if(button)setHidden(button.dataset.hideBoard,true);});
 $('hidden-boards').onclick=()=>$('hidden-boards-dialog').showModal();
 $('hidden-board-list').addEventListener('click',e=>{const button=e.target.closest('[data-restore-board]');if(button)setHidden(button.dataset.restoreBoard,false);});

 async function reorder(id,target,after=false){
  if(saving||id===target)return;const original=state.boards.slice(),moving=original.find(b=>b.id===id);if(!moving)return;
  const ordered=original.filter(b=>b.id!==id),index=ordered.findIndex(b=>b.id===target);if(index<0)return;
  ordered.splice(index+(after?1:0),0,moving);state.boards=ordered;renderBoards();saving=true;
  try{await send('/board-order','PUT',{board_ids:ordered.map(b=>b.id)});}
  catch(e){state.boards=original;renderBoards();toast(e.message);}finally{saving=false;}
 }
 $('board-list').addEventListener('dragstart',e=>{const b=e.target.closest('[data-board]');if(!b||saving||pointerOrder){e.preventDefault();return;}boardDragging=b.dataset.board;e.dataTransfer.setData('text/plain',boardDragging);e.dataTransfer.effectAllowed='move';b.classList.add('board-dragging');});
 $('board-list').addEventListener('dragover',e=>{if(!boardDragging)return;const b=e.target.closest('[data-board]');if(!b)return;e.preventDefault();$('board-list').querySelectorAll('.board-drop-target').forEach(n=>n.classList.remove('board-drop-target'));b.classList.add('board-drop-target');e.dataTransfer.dropEffect='move';});
 $('board-list').addEventListener('drop',e=>{e.preventDefault();const b=e.target.closest('[data-board]'),id=boardDragging;boardDragging=null;$('board-list').querySelectorAll('.board-drop-target,.board-dragging').forEach(n=>n.classList.remove('board-drop-target','board-dragging'));if(b&&id)reorder(id,b.dataset.board,e.clientY>b.getBoundingClientRect().top+b.getBoundingClientRect().height/2);});
 $('board-list').addEventListener('dragend',()=>{boardDragging=null;$('board-list').querySelectorAll('.board-drop-target,.board-dragging').forEach(n=>n.classList.remove('board-drop-target','board-dragging'));});
 // The grip also supports pointer dragging, including touch screens.
 $('board-list').addEventListener('pointerdown',e=>{const grip=e.target.closest('.board-grip');if(!grip||saving||e.button!==0)return;const button=grip.closest('[data-board]');pointerOrder={id:button.dataset.board,x:e.clientX,y:e.clientY,moved:false};grip.setPointerCapture(e.pointerId);e.preventDefault();});
 $('board-list').addEventListener('pointermove',e=>{if(!pointerOrder)return;if(Math.hypot(e.clientX-pointerOrder.x,e.clientY-pointerOrder.y)<6&&!pointerOrder.moved)return;pointerOrder.moved=true;boardDragging=pointerOrder.id;const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-board]');$('board-list').querySelectorAll('.board-drop-target').forEach(n=>n.classList.remove('board-drop-target'));if(target)target.classList.add('board-drop-target');});
 $('board-list').addEventListener('pointerup',e=>{if(!pointerOrder)return;const drag=pointerOrder,target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-board]');pointerOrder=null;boardDragging=null;$('board-list').querySelectorAll('.board-drop-target').forEach(n=>n.classList.remove('board-drop-target'));if(drag.moved&&target){const r=target.getBoundingClientRect();reorder(drag.id,target.dataset.board,e.clientY>r.top+r.height/2);}});
 $('board-list').addEventListener('pointercancel',()=>{pointerOrder=null;boardDragging=null;$('board-list').querySelectorAll('.board-drop-target').forEach(n=>n.classList.remove('board-drop-target'));});
 $('board-list').addEventListener('keydown',async e=>{if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;const b=e.target.closest('[data-board]');if(!b)return;e.preventDefault();const i=state.boards.findIndex(x=>x.id===b.dataset.board),next=i+(e.key==='ArrowUp'?-1:1);if(next<0||next>=state.boards.length)return;await reorder(b.dataset.board,state.boards[next].id,e.key==='ArrowDown');$('board-list').querySelector(`[data-board="${b.dataset.board}"]`)?.focus();});

 async function sync(){
  if(!state.user||state.user.must_change_password||document.hidden||polling||saving||state.busy||boardDragging||isTaskDragging())return;
  polling=true;const userId=state.user.id,scope=state.scope+':'+state.board;
  try{
   const params=state.scope==='mine'?'mine=1':state.board?`board=${encodeURIComponent(state.board)}`:'';
   const update=await api('/sync?'+params);
   if(state.user?.id!==userId||state.scope+':'+state.board!==scope)return;
   const checkedAt=new Date(),lastSync=$('last-sync');
   lastSync.dateTime=checkedAt.toISOString();
   lastSync.textContent=localDay(checkedAt).replaceAll('-','/')+' '+checkedAt.toTimeString().slice(0,8);
   if(update.revision!==revision||lastScope!==scope){
    if(document.querySelector('dialog[open]')){failures=0;return;}
    const scroll=$('board').scrollLeft,sidebar=$('board-list').scrollTop,focus=document.activeElement;
    // Leave filters and forms alone; refresh only when the data fingerprint changes.
    await load(true);
    if(state.user?.id!==userId)return;
    if(!$('team-view').hidden)renderTeam();
    $('board').scrollLeft=scroll;$('board-list').scrollTop=sidebar;
    if(focus?.isConnected&&focus!==document.body)focus.focus({preventScroll:true});
    revision=update.revision;lastScope=state.scope+':'+state.board;
   }
   failures=0;
  }catch(e){if(state.user?.id===userId)failures++;}
  finally{polling=false;}
 }
 function schedule(){setTimeout(async()=>{await sync();schedule();},Math.min(3000*2**Math.min(failures,4),30000));}
 schedule();
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});
 window.addEventListener('focus',sync);
 document.querySelectorAll('dialog').forEach(d=>d.addEventListener('close',()=>queueMicrotask(sync)));
}
