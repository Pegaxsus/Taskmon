import {t,locale,registerInterface,applyLanguage,accountLanguage,saveAccountLanguage} from './i18n.js';
import {createMobileNavigation} from './mobile-navigation.js';
import {createWorkspaceView} from './workspace-view.js';
import {createTaskSaver} from './task-save.js';
import {localDay,dueToday} from './task-due.js';
import {createRichEditor} from './rich-editor.js';
import {richPlain,renderRich} from './rich-text.js';
import {createCollaboration} from './collaboration.js';
import {iconSvg} from './board-icons.js';
import {applyTheme} from './theme.js';
import {installLiveFeatures} from './live-features.js';
import {createSubtaskEditor} from './task-subtask-editor.js';
import {orderTasks,applyTaskOrder,taskDropIndex} from './task-order.js';
const $=id=>document.getElementById(id);
registerInterface();
const state={user:null,users:[],boards:[],tasks:[],columns:[],members:[],board:null,editing:null,assignee:"",busy:false,scope:'board',view:'kanban'};
let loadedTaskBoard=null;
const priorities={high:'Alta prioridad',medium:'Prioridad media',low:'Baja prioridad'};
const roles={admin:'Administrador de usuarios',member:'Usuario'};
const boardRoles={admin:'Administrador',editor:'Editor',reader:'Lector'};
const currentBoard=()=>state.boards.find(b=>b.id===state.board);
const editable=()=>state.scope==='board'&&!!currentBoard()&&currentBoard().member_role!=='reader'&&!!state.user;
const managesBoard=()=>state.scope==='board'&&currentBoard()?.member_role==='admin';
let toastTimer;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const subtaskEditor=createSubtaskEditor(esc);
const richEditor=createRichEditor();
const subtasksHtml=items=>Array.isArray(items)&&items.length?`<div class="card-subtasks"><ul>${items.slice(0,3).map(item=>`<li class="${item.done?'subtask-done':''}">${esc(item.text)}</li>`).join('')}</ul><small>${items.filter(s=>s.done).length}/${items.length} ${t("completadas")}${items.length>3?` · +${items.length-3} ${t(items.length===4?'subtarea':'subtareas')}`:''}</small></div>`:'';
const initials=name=>(name||'?').split(/\s+/).map(s=>s[0]).slice(0,2).join('').toUpperCase();
const today=localDay;
const late=t=>t.due_date&&t.due_date<today()&&!t.is_done;
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,5000);}
async function api(path,options={}){
 const response=await fetch(`/taskmon/api${path}`,{...options,headers:{'Content-Type':'application/json',...options.headers},credentials:'same-origin'});
 const data=await response.json();if(!response.ok){if(response.status===401&&path!=='/login'&&state.user)showLogin();throw Object.assign(new Error(t(data.error||'No se pudo completar la operación')),{status:response.status});}return data;
}
const send=(path,method,data)=>api(path,{method,body:JSON.stringify(data)});
const collaboration=createCollaboration({state,api,send,esc,toast});
const mobileNavigation=createMobileNavigation();
const mobileTaskView=matchMedia('(max-width: 700px)');
const effectiveTaskView=()=>mobileTaskView.matches||state.scope==='mine'?'list':state.view;
const expandedPanels=new Set();
const sortedTaskOrders=new Map();
const taskPanelKey=status=>`board:${state.board}:${status}`;
const workspaceView=createWorkspaceView({onChange:mode=>collaboration.setActivityVisible(mode==='activity')});
function showLogin(){loadedTaskBoard=null;clearLoginChallenge();showLoginFactor(false);$('login-form').reset();mobileNavigation.reset();workspaceView.show('tasks');collaboration.setBoard(null);applyTheme('dark');state.user=null;state.scope='board';state.columns=[];state.members=[];state.assignee="";expandedPanels.clear();sortedTaskOrders.clear();$('search').value="";$('task-sort').value="";state.tasks=[];state.boards=[];state.users=[];state.board=null;renderBoards();renderTasks();$('team-list').replaceChildren();$('users-nav').hidden=true;closeAccountOptions();$('account').disabled=true;$('last-sync').textContent='—';$('last-sync').removeAttribute('datetime');$('account-name').textContent=t('Sin sesión');$('account-avatar').textContent='?';document.querySelectorAll('dialog[open]').forEach(d=>d.close());if(!$('login-dialog').open)$('login-dialog').showModal();}
function applyUser(){const u=state.user;applyLanguage(accountLanguage(u.id));$('mfa-settings').hidden=false;$('account-name').textContent=u.name;$('account-avatar').textContent=initials(u.name);$('account').disabled=false;$('users-nav').hidden=u.role!=='admin';$('new-board').hidden=false;}
function rememberWorkspace(){
 if(!state.user)return;
 try{localStorage.setItem('taskmon.workspace.'+state.user.id,JSON.stringify({board:state.board,scope:state.scope,view:state.view,mode:$('team-view').hidden?workspaceView.mode:'team'}));}catch{}
}
function restoreWorkspace(){
 let saved={};try{saved=JSON.parse(localStorage.getItem('taskmon.workspace.'+state.user.id))||{};}catch{}
 state.board=typeof saved.board==='string'?saved.board:null;
 state.scope=saved.scope==='mine'?'mine':'board';
 state.view=saved.view==='list'?'list':'kanban';
 return saved.mode;
}
async function load(background=false,initial=false){
 const [users,boards,prefs]=await Promise.all([api('/users'),api('/boards'),api('/preferences')]);state.users=users.users;state.boards=boards.boards;applyTheme(prefs.theme,state.user?.id);
 const restoredMode=initial?restoreWorkspace():null;
 if(!state.boards.some(b=>b.id===state.board&&!b.hidden))state.board=state.boards.find(b=>!b.hidden)?.id||null;
 if(initial)showBoard(restoredMode==='activity'&&state.scope==='board'?'activity':'tasks',false);
 renderBoards();await loadTasks(background);
 if(initial&&restoredMode==='team'&&state.user?.role==='admin')$('users-nav').click();
 else if(initial&&(state.board||state.scope==='mine'))mobileNavigation.select();
 rememberWorkspace();
}
function renderBoards(){
 collaboration.setBoard(state.scope==='board'&&$('team-view').hidden?state.board:null);
 const shown=state.boards.filter(b=>!b.hidden),hidden=state.boards.filter(b=>b.hidden);
 $('board-count').textContent=shown.length;
 $('board-list').innerHTML=shown.map(b=>`<div class="board-list-row"><button data-board="${esc(b.id)}" draggable="true" aria-label="${esc(b.name)}. ${t("Arrastra para ordenar; Alt y flechas para mover.")}" class="${state.scope==='board'&&state.board===b.id?'current':''}"><span class="board-icon" data-color="${esc(b.color||'blue')}">${iconSvg(b.icon)}</span><span class="board-name">${esc(b.name)}</span><span class="board-grip" aria-hidden="true">⠿</span></button><button class="hide-board" data-hide-board="${esc(b.id)}" title="${t("Ocultar tablero")}" aria-label="${esc(t('Ocultar {name}',{name:b.name}))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m3 3 18 18 M10.5 10.5a2 2 0 0 0 3 3 M9 5.5A12 12 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-4 4 M6 6A20 20 0 0 0 2 12s4 7 10 7a12 12 0 0 0 5-1"/></svg></button></div>`).join('');
 $('hidden-boards').hidden=!hidden.length;$('hidden-boards').textContent=t('Tableros ocultos')+' ('+hidden.length+')';
 $('hidden-board-list').innerHTML=hidden.map(b=>`<div class="hidden-board-row"><span class="board-icon" data-color="${esc(b.color||'blue')}">${iconSvg(b.icon)}</span><span>${esc(b.name)}</span><button class="filter-button" data-restore-board="${esc(b.id)}">${t("Mostrar")}</button></div>`).join('')||`<p class="muted">${t("No hay tableros ocultos.")}</p>`;
 const board=state.boards.find(b=>b.id===state.board);
 $('board-title').textContent=board?.name||t('Tableros');
 $('activity-title').textContent=board?t('Actividad ·')+' '+board.name:t('Actividad del tablero');
 $('board-appearance').hidden=!board||state.scope==='mine';
 $('board-appearance').disabled=!editable();
 $('board-appearance').innerHTML=board?`<span class="board-icon" data-color="${esc(board.color||'blue')}">${iconSvg(board.icon)}</span>`:'';
 if(state.scope==='mine'){$('board-title').textContent=t('Mis tareas');}
 $('board-settings').hidden=!managesBoard();
 $('capture-board').hidden=!board||state.scope!=='board'||loadedTaskBoard!==board.id;
 $('kanban-tab').hidden=state.scope==='mine';$('list-tab').hidden=state.scope==='mine';$('assignee-filter').hidden=state.scope==='mine';
}
async function loadTasks(preserveFilters=false){
 const selected=state.board,scope=state.scope;
 if(scope!=='board'||!selected)loadedTaskBoard=null;
 if(state.scope==='mine'){const {tasks}=await api('/tasks?mine=1');if(state.scope!==scope||state.board!==selected)return;state.tasks=tasks;state.columns=[];state.members=[];view();}
 else if(state.board){const [tasks,columns,members]=await Promise.all([api(`/tasks?board=${encodeURIComponent(selected)}`),api(`/boards/${selected}/columns`),api(`/boards/${selected}/members`)]);if(state.board!==selected||state.scope!==scope)return;state.tasks=tasks.tasks;state.columns=columns.columns;state.members=members.members;loadedTaskBoard=selected;view();}
 else {state.tasks=[];state.columns=[];state.members=[];view();}
 renderBoards();renderTasks();collaboration.setBoard(state.scope==='board'&&$('team-view').hidden?state.board:null);collaboration.refreshActivity();
}
function renderAssigneeFilter(){
 const ids=new Set(state.tasks.flatMap(t=>t.assignee_ids||[]));
 const users=state.scope==='board'?state.users.filter(u=>ids.has(u.id)&&u.role!=='admin'&&!u.is_admin&&!/^(admin|administrador)$/i.test(u.name.trim())):[];
 if(!users.some(u=>u.id===state.assignee))state.assignee='';
 const filter=$('assignee-filter'),options=`<option value="">${t("Asignadas a")}</option>`+users.map(u=>`<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('');
 if(filter.innerHTML!==options)filter.innerHTML=options;
 filter.value=state.assignee;
}
function panelCards(items,key,empty){
 const shown=expandedPanels.has(key)?items:items.slice(0,6);
 return '<div class="cards">'+(shown.map(card).join('')||empty)+'</div>'+(shown.length<items.length?`<button type="button" class="filter-button panel-more" data-show-panel="${esc(key)}">${t("Mostrar más ({count})",{count:items.length-shown.length})}</button>`:'');
}
function renderTasks(){
 renderAssigneeFilter();
 const tasks=state.tasks,query=$('search').value.toLowerCase(),criterion=$('task-sort').value;
 const matches=task=>(`${task.title} ${task.description} ${(task.subtasks||[]).map(s=>s.text).join(" ")}`).toLowerCase().includes(query)&&(!state.assignee||(task.assignee_ids||[]).includes(state.assignee));
 const ordered=criterion||state.scope==='board'?orderTasks(tasks,criterion,state.users,locale()):tasks;
 const visible=ordered.filter(matches);
 $('stat-total').textContent=tasks.length;$('stat-doing').textContent=tasks.filter(t=>!t.is_done).length;$('stat-done').textContent=tasks.filter(t=>t.is_done).length;$('stat-late').textContent=tasks.filter(late).length;
 if(state.scope==='mine'){$('board').innerHTML=panelCards(visible,'mine',`<div class="empty-column">${t("No tienes tareas asignadas.")}</div>`);$('task-count').textContent=`${t("{visible} de {total} tareas",{visible:visible.length,total:tasks.length})}`;return;}
 if(!state.board){$('board').innerHTML=`<div class="empty-column">${t("No hay tableros visibles. Puedes mostrarlos desde «Tableros ocultos».")}</div>`;$('task-count').textContent=t('0 tareas');return;}
 $('board').innerHTML=state.columns.map(({key,name:label})=>{
  const panel=taskPanelKey(key),column=ordered.filter(task=>task.status===key);
  const items=applyTaskOrder(column,sortedTaskOrders.get(panel)).filter(matches);
  return `<section class="column" data-status="${esc(key)}" aria-label="${esc(label)}"><div class="column-heading"><span class="status-dot"></span>${esc(label)}<span class="column-count">${items.length}</span>${editable()?`<button data-add="${esc(key)}" class="column-heading-add" aria-label="${esc(t('Añadir tarea a {name}',{name:label}))}">${t("+ Añadir tarea")}</button>`:''}</div>${panelCards(items,panel,`<div class="empty-column">${t("Sin tareas")}</div>`)}</section>`;
 }).join('');$('task-count').textContent=`${t("{visible} de {total} tareas",{visible:visible.length,total:tasks.length})}`;
}
function card(task){
 const assignees=(task.assignee_ids||[]).map(id=>state.users.find(u=>u.id===id)).filter(Boolean),date=task.due_date?new Date(task.due_date+'T12:00:00').toLocaleDateString(locale(),{day:'numeric',month:'short'}):t('Sin fecha');
 return `<article class="task ${task.is_done?'completed':''} ${dueToday(task)?'due-today':''}" data-id="${esc(task.id)}" draggable="${editable()}" tabindex="0" role="button" aria-label="${esc(t('Abrir tarea: {name}',{name:task.title}))}">${task.is_done?`<div class="completed-heading"><h3>${esc(task.title)}</h3><span class="task-menu">⋯</span></div>`:`<div class="task-top"><span class="priority ${task.priority}">${t(priorities[task.priority])}</span><span class="task-menu">⋯</span></div><h3>${esc(task.title)}</h3>`}${state.scope==='mine'?`<p class="task-description">${esc(task.board_name)} · ${esc(task.column_name)}</p>`:task.description?`<p class="task-description">${renderRich(task.description_rich||[{text:task.description}])}</p>`:''}${subtasksHtml(task.subtasks)}<div class="task-bottom"><span class="task-date ${late(task)?'late':''} ${dueToday(task)?'due-today':''}" title="${t(dueToday(task)?'Vence hoy':'Fecha límite')}">◷ ${esc(date)}</span><span class="assignee-stack">${assignees.map(u=>`<span class="avatar" title="${esc(u.name)}">${esc(initials(u.name))}</span>`).join('')||`<span class="muted">${t("Sin responsable")}</span>`}</span>${task.comment_count?`<span class="comment-count" title="${t("Comentarios")}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 2-2Z"/></svg> ${task.comment_count}</span>`:''}</div></article>`;
}
async function openTask(id,status){
 try{
 state.editing=id?state.tasks.find(t=>t.id===id):null;
 let columns=state.columns,members=state.members;
 if(state.scope==='mine'){const boardId=state.editing.board_id;const [c,m]=await Promise.all([api(`/boards/${boardId}/columns`),api(`/boards/${boardId}/members`)]);columns=c.columns;members=m.members;}
 const task=state.editing||{title:'',description:'',status:status||columns.find(c=>c.key==='todo')?.key||columns[0]?.key,priority:'medium',assignee_id:'',due_date:''},form=$('task-form');
 form.elements.status.innerHTML=columns.map(c=>`<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('');
 const memberRole=state.scope==='mine'?state.editing.member_role:currentBoard()?.member_role,readOnly=memberRole==='reader';
 $('task-assignees').innerHTML=members.filter(u=>u.active||(task.assignee_ids||[]).includes(u.id)).map(u=>`<label><input type="checkbox" name="assignee" value="${esc(u.id)}" ${(task.assignee_ids||[]).includes(u.id)?'checked':''}>${esc(u.name)}</label>`).join('')||`<span class="muted">${t("Sin miembros disponibles")}</span>`;
 for(const key of ['title','status','priority','due_date'])form.elements[key].value=task[key]||'';
 form.querySelectorAll('input,select,textarea,button[type=submit]').forEach(el=>el.disabled=readOnly);
 richEditor.reset(task.description_rich||[{text:task.description}],readOnly);
 subtaskEditor.reset(task.subtasks||[],readOnly);
 form.dataset.readonly=String(readOnly);$('task-options').open=!id;updateTaskOptionsLabel();
 $('task-dialog-title').textContent=id?t('DETALLE DE LA TAREA'):t('NUEVA TAREA');$('delete-task').hidden=!id||readOnly;
 form.querySelector(':scope > .form-error').textContent='';taskSaver.begin(readOnly);$('task-dialog').showModal();collaboration.openTask(state.editing,memberRole);
 }catch(e){toast(e.message);}
}
function handleForm(id,callback){$(id).addEventListener('submit',async event=>{event.preventDefault();const form=event.target,button=form.querySelector('[type=submit]');button.disabled=true;form.querySelector('.form-error').textContent='';try{await callback(Object.fromEntries(new FormData(form)),form);}catch(e){form.querySelector('.form-error').textContent=e.message;}finally{button.disabled=false;}});}
function showLoginFactor(required){
 const field=$('login-form').elements.code;
 $('login-mfa-row').hidden=!required;field.disabled=!required;field.required=required;
 if(required)field.focus();else field.value='';
}
let challengeScript,challengeWidget,challengeToken='',challengeGeneration=0;
function clearLoginChallenge(){
 challengeGeneration++;challengeToken='';
 if(challengeWidget!==undefined)window.turnstile?.remove(challengeWidget);
 challengeWidget=undefined;$('login-challenge').hidden=true;$('login-challenge-status').textContent='';
}
function turnstileReady(){
 if(window.turnstile)return Promise.resolve(window.turnstile);
 return challengeScript??=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  const fail=()=>{script.remove();challengeScript=undefined;reject(Error(t('No se pudo cargar la comprobación. Vuelve a intentarlo.')));};
  const timeout=setTimeout(fail,10000);
  script.onload=()=>{clearTimeout(timeout);if(window.turnstile)resolve(window.turnstile);else fail();};
  script.onerror=()=>{clearTimeout(timeout);fail();};document.head.append(script);
 });
}
async function showLoginChallenge(sitekey){
 clearLoginChallenge();const generation=challengeGeneration,provider=await turnstileReady();
 if(generation!==challengeGeneration)return;
 $('login-challenge').hidden=false;
 const status=$('login-challenge-status');
 challengeWidget=provider.render($('login-turnstile'),{sitekey,language:document.documentElement.lang,action:'taskmon_login',size:matchMedia('(max-width: 420px)').matches?'compact':'flexible','response-field':false,
  callback:token=>{challengeToken=token;status.textContent=t('Comprobación completada. Pulsa Entrar para continuar.');},
  'expired-callback':()=>{challengeToken='';status.textContent=t('La comprobación ha caducado.');},
  'error-callback':()=>{challengeToken='';status.textContent=t('No se pudo completar la comprobación. Inténtalo de nuevo.');}
 });
}
$('login-form').elements.email.addEventListener('input',()=>{clearLoginChallenge();showLoginFactor(false);});
handleForm('login-form',async(data,form)=>{
 if(challengeWidget!==undefined&&!challengeToken)throw Error(t('Completa la comprobación de seguridad antes de continuar.'));
 const usedToken=challengeToken,widget=challengeWidget;
 let result;
 try{result=await send('/login','POST',{...data,turnstile_token:usedToken});}
 finally{if(usedToken&&!result?.user&&widget!==undefined&&challengeWidget===widget){challengeToken='';$('login-challenge-status').textContent='';window.turnstile.reset(challengeWidget);}}
 if(result.challenge_required){await showLoginChallenge(result.sitekey);return;}
 if(result.mfa_required){showLoginFactor(true);return;}
 clearLoginChallenge();state.user=result.user;form.reset();showLoginFactor(false);$('login-dialog').close();applyUser();
 if(state.user.must_change_password){$('password-dialog').showModal();return;}
 await load(false,true);
});
let mfaTicket=null;
$('mfa-settings').onclick=async()=>{
 closeAccountOptions(true);
 const button=$('mfa-settings');button.disabled=true;
 try{
  const {enabled,available}=await api('/mfa');
  if(!available)throw Error(t('La verificación en dos pasos no está disponible en este momento'));
  const setup=enabled?null:await send('/mfa/setup','POST',{});
  $('mfa-form').reset();$('mfa-form').querySelector('.form-error').textContent='';
  mfaTicket=setup?.ticket??null;
  $('mfa-enrollment').hidden=enabled;$('mfa-disable-note').hidden=!enabled;
  $('mfa-confirm').textContent=enabled?t('Desactivar'):t('Activar');
  if(setup){$('mfa-qr').src=setup.qr;$('mfa-manual-key').textContent=setup.key;}
  $('mfa-dialog').showModal();
 }catch(error){toast(error.message);}finally{button.disabled=false;}
};
$('mfa-dialog').addEventListener('close',()=>{mfaTicket=null;$('mfa-qr').removeAttribute('src');$('mfa-manual-key').textContent='';$('mfa-form').reset();});
handleForm('mfa-form',async data=>{
 const activating=!!mfaTicket;
 const result=await send(activating?'/mfa/enable':'/mfa/disable','POST',{...data,ticket:mfaTicket});
 showLogin();
 if(activating){$('mfa-codes').textContent=result.codes.join('\n');$('mfa-codes-dialog').showModal();}
 else toast(t('Verificación desactivada. Vuelve a iniciar sesión.'));
});
$('mfa-codes-dialog').addEventListener('cancel',event=>event.preventDefault());
$('mfa-codes-dialog').addEventListener('close',()=>{$('mfa-codes').textContent='';});
$('mfa-codes-done').onclick=()=>$('mfa-codes-dialog').close();
function collectTask(){
 const task=state.editing,form=$('task-form'),description_rich=richEditor.value();
 return {taskId:task?.id||null,title:form.elements.title.value,status:form.elements.status.value,priority:form.elements.priority.value,due_date:form.elements.due_date.value,description:richPlain(description_rich),description_rich,assignee_ids:[...$('task-assignees').querySelectorAll('input:checked')].map(el=>el.value),subtasks:subtaskEditor.value(),board_id:task?.board_id||state.board,position:task?.position??(Math.max(0,...state.tasks.map(t=>t.position))+1024),version:task?.version};
}
const taskSaver=createTaskSaver({
 collect:collectTask,
 validate:()=>$('task-form').reportValidity(),
 persist:({taskId,...data})=>send(taskId?`/tasks/${taskId}`:'/tasks',taskId?'PATCH':'POST',data),
 close:()=>$('task-dialog').close(),
 setBusy:saving=>{$('task-form').inert=saving;$('task-dialog').setAttribute('aria-busy',String(saving));},
 reportError:message=>{$('task-form').querySelector(':scope > .form-error').textContent=t(message);},
 afterSave:async value=>{toast(value.taskId?t('Tarea actualizada'):t('Tarea creada'));try{await loadTasks(true);}catch(error){toast(t('Tarea guardada. No se pudo actualizar el tablero:')+' '+error.message);}}
});
$('task-form').addEventListener('submit',event=>{event.preventDefault();taskSaver.save();});
function updateTaskOptionsLabel(){const open=$('task-options').open,readOnly=$('task-form').dataset.readonly==='true';$('task-options-summary').textContent=open?t('Estado, prioridad, responsables y fecha'):readOnly?t('Expandir detalles de la tarea'):t('Expandir para editar tarea');}
$('task-options').addEventListener('toggle',updateTaskOptionsLabel);
$('task-dialog').addEventListener('cancel',event=>{event.preventDefault();taskSaver.save();});
handleForm('board-form',async(data,form)=>{const board=await send('/boards','POST',data);state.board=board.id;state.scope='board';$('board-dialog').close();form.reset();await load();showBoard('tasks');mobileNavigation.select();toast(t('Tablero creado'));});
handleForm('user-form',async(data,form)=>{await send('/users','POST',data);$('user-dialog').close();form.reset();await load();renderTeam();toast(t('Usuario creado. Comparte sus credenciales de forma privada.'));});
handleForm('password-form',async(data,form)=>{await send('/password','POST',data);form.reset();showLogin();toast(t('Contraseña actualizada. Vuelve a entrar.'));});
let resettingUser=null;
handleForm('reset-form',async(data,form)=>{await send(`/users/${resettingUser}/password`,'POST',data);form.reset();$('reset-dialog').close();toast(t('Contraseña restablecida. Comparte la nueva contraseña de forma privada.'));});
function renderTeam(){
 $('team-list').innerHTML=state.users.map(u=>`<div class="team-row" data-user="${esc(u.id)}"><span class="avatar">${esc(initials(u.name))}</span><div class="team-person"><b>${esc(u.name)}${u.id===state.user.id?' '+t('(tú)'):''}</b><small>${esc(u.email)} · ${t(u.active?'Activo':'Desactivado')}</small></div><select aria-label="${esc(t('Rol de {name}',{name:u.name}))}" ${u.id===state.user.id?'disabled':''}>${Object.entries(roles).map(([role,label])=>`<option value="${role}" ${role===u.role?'selected':''}>${t(label)}</option>`).join('')}</select><button data-reset ${u.id===state.user.id?'disabled':' '}>${t("Restablecer clave")}</button><button data-access ${u.id===state.user.id?'disabled':''}>${u.active?t('Desactivar'):t('Activar cuenta')}</button></div>`).join('');
}
async function accessChange(row,active){const u=state.users.find(u=>u.id===row.dataset.user);try{await send(`/users/${u.id}`,'PATCH',{role:row.querySelector('select').value,active:active??u.active});await load();renderTeam();toast(t('Permisos actualizados'));}catch(e){toast(e.message);renderTeam();}}
$('team-list').addEventListener('change',e=>{if(e.target.matches('select'))accessChange(e.target.closest('[data-user]'));});
$('team-list').addEventListener('click',e=>{if(e.target.matches('[data-access]')){const row=e.target.closest('[data-user]');accessChange(row,1-state.users.find(u=>u.id===row.dataset.user).active);}else if(e.target.matches('[data-reset]')){resettingUser=e.target.closest('[data-user]').dataset.user;$('reset-person').textContent=state.users.find(u=>u.id===resettingUser).name;$('reset-form').reset();$('reset-form').querySelector('.form-error').textContent='';$('reset-dialog').showModal();}});
$('board-list').addEventListener('click',async e=>{const button=e.target.closest('[data-board]');if(!button)return;state.board=button.dataset.board;state.scope='board';showBoard();renderBoards();mobileNavigation.select();try{await loadTasks();}catch(e){toast(e.message);}});
function showBoard(mode=workspaceView.mode,persist=true){workspaceView.show(mode);$('board-nav').classList.add('active');$('users-nav').classList.remove('active');$('my-tasks-nav').classList.toggle('active',state.scope==='mine');$('board-nav').classList.toggle('active',state.scope==='board');if(persist)rememberWorkspace();}
$('activity-back').onclick=()=>{showBoard('tasks');renderBoards();mobileNavigation.select();$('board-title').setAttribute('tabindex','-1');$('board-title').focus();};
$('tasks-view-tab').onclick=()=>{showBoard('tasks');renderBoards();if(state.board||state.scope==='mine')mobileNavigation.select();};
$('activity-view-tab').onclick=async()=>{state.scope='board';showBoard('activity');renderBoards();if(state.board)mobileNavigation.select();try{await loadTasks(true);}catch(e){toast(e.message);}};
$('board-nav').onclick=async()=>{state.scope='board';showBoard();if(state.board)mobileNavigation.select();try{await loadTasks();}catch(e){toast(e.message);}};
$('my-tasks-nav').onclick=async()=>{state.scope='mine';showBoard('tasks');mobileNavigation.select();try{await loadTasks();}catch(e){toast(e.message);}};
$('users-nav').onclick=()=>{workspaceView.showTeam();collaboration.setBoard(null);$('board-nav').classList.remove('active');$('users-nav').classList.add('active');$('my-tasks-nav').classList.remove('active');renderTeam();mobileNavigation.select();rememberWorkspace();};
$('new-board').onclick=()=>{$('board-form').querySelector('.form-error').textContent='';$('board-dialog').showModal();};
$('add-user').onclick=()=>{$('user-form').querySelector('.form-error').textContent='';$('user-dialog').showModal();};
function closeAccountOptions(restoreFocus=false){
 $('account-options').hidden=true;$('account').setAttribute('aria-expanded','false');
 if(restoreFocus)$('account').focus();
}
$('account').onclick=()=>{
 if(!state.user)return;
 if(!$('account-options').hidden){closeAccountOptions();return;}
 $('account-options').hidden=false;$('account').setAttribute('aria-expanded','true');$('theme-toggle').focus();
};
document.addEventListener('click',event=>{
 if(!$('account-options').hidden&&!event.target.closest('#account,#account-options'))closeAccountOptions();
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!$('account-options').hidden){event.preventDefault();event.stopImmediatePropagation();closeAccountOptions(true);}
},true);
$('change-password').onclick=()=>{closeAccountOptions(true);$('password-dialog').showModal();};
$('interface-language').onclick=event=>{
 const button=event.target.closest('[data-language]');
 if(!state.user||!button||button.getAttribute('aria-pressed')==='true')return;
 const value=button.dataset.language;
 saveAccountLanguage(state.user.id,value);
 applyLanguage(value);
 renderBoards();
 renderTasks();
 if(!$('team-view').hidden)renderTeam();
 if(!$('activity-view').hidden){
  collaboration.setActivityVisible(true);
  collaboration.refreshActivity();
 }
};
$('logout').onclick=async()=>{closeAccountOptions(true);try{await send('/logout','POST',{});showLogin();}catch(e){toast(e.message);}};
$('capture-board').onclick=async event=>{
 const button=event.currentTarget,selected=currentBoard();
 if(!selected||button.hidden)return;
 button.disabled=true;
 try{
  const {downloadBoard}=await import('./board-capture.js');
  if(button.hidden||$('board-view').hidden||currentBoard()?.id!==selected.id)return;
  await downloadBoard($('board-capture-area'),selected.name);
 }catch(error){
  console.error('Taskmon PNG export failed',error);
  toast(t('No se pudo generar la captura del tablero.'));
 }finally{button.disabled=false;}
};
$('search').addEventListener('input',renderTasks);
$('task-sort').addEventListener('change',()=>{sortedTaskOrders.clear();renderTasks();});
$('assignee-filter').onchange=event=>{state.assignee=event.target.value;renderTasks();};
function view(){const kind=effectiveTaskView(),list=kind==='list';$('board').classList.toggle('list-view',list);$('list-tab').classList.toggle('selected',list);$('kanban-tab').classList.toggle('selected',!list);renderTasks();}
for(const [id,kind] of [['list-tab','list'],['kanban-tab','kanban']])$(id).onclick=()=>{state.view=kind;view();rememberWorkspace();};
mobileTaskView.addEventListener('change',()=>view());
const board=$('board'),boardScroll=$('board-scroll');
let syncedBoardLeft=0,syncedBarLeft=0;
function syncScrollFromBoard(){
 syncedBoardLeft=board.scrollLeft;
 boardScroll.scrollLeft=syncedBoardLeft;
 syncedBarLeft=boardScroll.scrollLeft;
}
function updateBoardScroll(){
 const visible=!board.classList.contains('list-view')&&board.scrollWidth>board.clientWidth;
 boardScroll.hidden=!visible;
 if(!visible)return;
 boardScroll.firstElementChild.style.width=board.scrollWidth+'px';
 syncScrollFromBoard();
}
new ResizeObserver(updateBoardScroll).observe(board);
new MutationObserver(updateBoardScroll).observe(board,{childList:true,attributes:true,attributeFilter:['class']});
// Ignore the queued scroll events produced by mirroring either position.
board.addEventListener('scroll',()=>{
 if(!boardScroll.hidden&&board.scrollLeft!==syncedBoardLeft)syncScrollFromBoard();
});
boardScroll.addEventListener('scroll',()=>{
 if(boardScroll.hidden||boardScroll.scrollLeft===syncedBarLeft)return;
 syncedBarLeft=boardScroll.scrollLeft;
 board.scrollLeft=syncedBarLeft;
 syncedBoardLeft=board.scrollLeft;
});
let boardPan=null;
board.addEventListener('pointerdown',event=>{
 if(boardPan||boardScroll.hidden||event.pointerType!=='mouse'||event.button!==0)return;
 if(event.target.closest('.task,button,a,input,select,textarea'))return;
 event.preventDefault();
 board.setPointerCapture(event.pointerId);
 boardPan={id:event.pointerId,x:event.clientX,left:board.scrollLeft};
 board.setAttribute('data-panning','');
});
board.addEventListener('pointermove',event=>{
 if(boardPan?.id===event.pointerId)board.scrollLeft=boardPan.left+boardPan.x-event.clientX;
});
board.addEventListener('lostpointercapture',event=>{
 if(boardPan?.id!==event.pointerId)return;
 boardPan=null;
 board.removeAttribute('data-panning');
});
$('board').addEventListener('click',e=>{const more=e.target.closest('[data-show-panel]');if(more){expandedPanels.add(more.dataset.showPanel);const panel=more.closest('.column')?.dataset.status;renderTasks();const cards=panel?[...$('board').querySelectorAll('.column')].find(c=>c.dataset.status===panel)?.querySelectorAll('.task'):$('board').querySelectorAll('.task');cards?.[6]?.focus({preventScroll:true});return;}const add=e.target.closest('[data-add]'),task=e.target.closest('.task');if(add)openTask(null,add.dataset.add);else if(task)openTask(task.dataset.id);});
$('board').addEventListener('keydown',e=>{if(e.target.matches('.task')&&['Enter',' '].includes(e.key)){e.preventDefault();openTask(e.target.dataset.id);}});
let dragging=null;
$('board').addEventListener('dragstart',e=>{const card=e.target.closest('.task');if(!card||!editable()||state.busy){e.preventDefault();return;}dragging=card.dataset.id;e.dataTransfer.setData('text/plain',dragging);e.dataTransfer.effectAllowed='move';card.classList.add('dragging');});
$('board').addEventListener('dragover',e=>{if(!dragging)return;const column=e.target.closest('.column');if(column){e.preventDefault();document.querySelectorAll('.drag-over').forEach(el=>el.classList.remove('drag-over'));column.classList.add('drag-over');e.dataTransfer.dropEffect='move';}});
$('board').addEventListener('dragend',()=>{dragging=null;document.querySelectorAll('.drag-over,.dragging').forEach(el=>el.classList.remove('drag-over','dragging'));});
$('board').addEventListener('drop',async e=>{
 e.preventDefault();const column=e.target.closest('.column'),id=dragging;dragging=null;document.querySelectorAll('.drag-over,.dragging').forEach(el=>el.classList.remove('drag-over','dragging'));if(!column||!id||state.busy||loadedTaskBoard!==state.board)return;
 const task=state.tasks.find(t=>t.id===id),target=e.target.closest('.task'),targetId=target?.dataset.id;
 if(!task||targetId===id)return;
 const status=column.dataset.status,criterion=$('task-sort').value,panel=taskPanelKey(status);
 const rect=target?.getBoundingClientRect(),afterTarget=!!rect&&e.clientY>rect.top+rect.height/2;
 const destination=state.tasks.filter(t=>t.status===status&&t.id!==id);
 const ordered=orderTasks(destination,''),index=taskDropIndex(ordered,targetId,afterTarget);
 const before=ordered[index-1],after=ordered[index],position=before&&after?(before.position+after.position)/2:before?before.position+1024:after?after.position-1024:1024;
 state.busy=true;
 try{
  await send(`/tasks/${id}`,'PATCH',{...task,status,position});
  if(criterion&&criterion===$('task-sort').value&&state.board===task.board_id){
   const sorted=applyTaskOrder(orderTasks(destination,criterion,state.users,locale()),sortedTaskOrders.get(panel));
   const ids=sorted.map(item=>item.id),dropIndex=taskDropIndex(sorted,targetId,afterTarget);
   ids.splice(dropIndex,0,id);
   sortedTaskOrders.set(panel,ids);
   if(dropIndex>=6)expandedPanels.add(panel);
  }
  await loadTasks(true);
 }catch(e){toast(e.message);try{await loadTasks(true);}catch{}}finally{state.busy=false;}
});
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{const dialog=b.closest('dialog');if(dialog.id==='task-dialog')taskSaver.save();else dialog.close();});
document.querySelectorAll('dialog').forEach(dialog=>{
 let startedOutside=false;
 const outside=event=>{const rect=dialog.getBoundingClientRect();return event.target===dialog&&(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom);};
 dialog.addEventListener('pointerdown',event=>{startedOutside=outside(event);});
 dialog.addEventListener('click',event=>{
  const dismissible=!['login-dialog','mfa-codes-dialog'].includes(dialog.id)&&!(dialog.id==='password-dialog'&&state.user?.must_change_password);
  if(startedOutside&&outside(event)&&dismissible){if(dialog.id==='task-dialog')taskSaver.save();else dialog.close();}
  startedOutside=false;
 });
 dialog.addEventListener('close',()=>{startedOutside=false;});
});
$('login-dialog').addEventListener('cancel',e=>e.preventDefault());
$('password-dialog').addEventListener('cancel',e=>{if(state.user?.must_change_password)e.preventDefault();});
$('password-dialog').querySelector('[data-close]').onclick=()=>{if(!state.user?.must_change_password)$('password-dialog').close();};
$('delete-task').onclick=()=>$('confirm-dialog').showModal();
$('confirm-delete').onclick=async()=>{const task=state.editing;$('confirm-delete').disabled=true;try{await api(`/tasks/${task.id}?version=${task.version}`,{method:'DELETE'});$('confirm-dialog').close();$('task-dialog').close();await loadTasks(true);toast(t('Tarea eliminada'));}catch(e){toast(e.message);}finally{$('confirm-delete').disabled=false;}};
async function start(){view();try{state.user=(await api('/me')).user;applyUser();if(state.user.must_change_password){$('password-dialog').showModal();return;}await load(false,true);}catch(e){showLogin();if(e.status!==401)toast(e.message);}}
let pendingDeleteBoard=null;
$('delete-board').onclick=()=>{pendingDeleteBoard=currentBoard()?.id;if(!pendingDeleteBoard)return;$('delete-board-form').reset();$('delete-board-form').querySelector('.form-error').textContent='';$('delete-board-name').textContent=t('Tablero:')+' '+currentBoard().name;$('delete-board-dialog').showModal();};
$('delete-board-dialog').addEventListener('close',()=>{$('delete-board-form').reset();pendingDeleteBoard=null;});
handleForm('delete-board-form',async data=>{const id=pendingDeleteBoard;try{await send('/boards/'+id,'DELETE',data);}finally{$('delete-board-form').elements.password.value='';}state.board=null;state.editing=null;$('delete-board-dialog').close();$('settings-dialog').close();await load();toast(t('Tablero eliminado'));});
let draftColumns=[];
function renderColumnEditor(){
 $('column-editor').innerHTML=draftColumns.map((c,i)=>`<div class="column-editor-row" data-column-index="${i}"><input aria-label="${t("Nombre de columna {number}",{number:i+1})}" data-column-name value="${esc(c.name)}" required maxlength="60"><label class="inline-label"><input type="checkbox" data-column-done ${c.is_done?'checked':''}> ${t("Final")}</label><button type="button" data-column-action="up" aria-label="${t("Subir columna {number}",{number:i+1})}" ${i===0?'disabled':''}>↑</button><button type="button" data-column-action="down" aria-label="${t("Bajar columna {number}",{number:i+1})}" ${i===draftColumns.length-1?'disabled':''}>↓</button><button type="button" data-column-action="remove" aria-label="${t("Quitar columna {number}",{number:i+1})}" ${draftColumns.length===1?'disabled':''}>×</button></div>`).join('');
}
function renderBoardMembers(){
 const board=currentBoard();$('delete-board-section').hidden=board.type!=='shared';$('settings-note').textContent=board.type==='personal'?t('Privado: puedes configurar las columnas, pero no compartir este tablero.'):t('El propietario mantiene el control. Los cambios de permisos se aplican inmediatamente.');
 $('sharing-settings').hidden=board.type==='personal';
 $('board-members').innerHTML=state.members.map(m=>`<div class="board-member-row" data-member="${esc(m.id)}"><span>${esc(m.name)}${m.id===board.owner_id?' · '+t('Propietario'):''}</span><select aria-label="${esc(t('Permiso de {name}',{name:m.name}))}" ${m.id===board.owner_id||m.id===state.user.id?'disabled':''}>${Object.entries(boardRoles).map(([role,label])=>`<option value="${role}" ${m.role===role?'selected':''}>${t(label)}</option>`).join('')}</select>${board.type!=='general'?`<button data-remove-member class="danger" ${m.id===board.owner_id||m.id===state.user.id?'disabled':''}>${t("Retirar")}</button>`:''}</div>`).join('');
 $('member-candidate').innerHTML=state.users.filter(u=>u.active&&!state.members.some(m=>m.id===u.id)).map(u=>`<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('');
 $('member-form').hidden=!$('member-candidate').options.length;
}
$('board-settings').onclick=()=>{draftColumns=state.columns.map(c=>({...c}));renderColumnEditor();renderBoardMembers();$('columns-form').querySelector('.form-error').textContent='';$('member-form').querySelector('.form-error').textContent='';$('settings-dialog').showModal();};
$('column-editor').addEventListener('input',e=>{const row=e.target.closest('[data-column-index]');if(!row)return;const c=draftColumns[Number(row.dataset.columnIndex)];if(e.target.matches('[data-column-name]'))c.name=e.target.value;if(e.target.matches('[data-column-done]'))c.is_done=Number(e.target.checked);});
$('column-editor').addEventListener('click',e=>{const button=e.target.closest('[data-column-action]');if(!button)return;const i=Number(button.closest('[data-column-index]').dataset.columnIndex),action=button.dataset.columnAction;if(action==='remove')draftColumns.splice(i,1);else{const j=i+(action==='up'?-1:1);[draftColumns[i],draftColumns[j]]=[draftColumns[j],draftColumns[i]];}renderColumnEditor();});
$('add-column').onclick=()=>{if(draftColumns.length>=12){toast(t('Máximo 12 columnas'));return;}draftColumns.push({key:'c_'+crypto.randomUUID().replaceAll('-','').slice(0,20),name:t('Nueva columna'),is_done:0});renderColumnEditor();};
handleForm('columns-form',async()=>{await send(`/boards/${state.board}/columns`,'PUT',{columns:draftColumns});await loadTasks(true);toast(t('Columnas guardadas'));});
handleForm('member-form',async(data,form)=>{await send(`/boards/${state.board}/members`,'PUT',data);await load();renderBoardMembers();form.querySelector('.form-error').textContent='';toast(t('Acceso concedido'));});
async function changeMember(row,remove){try{await send(`/boards/${state.board}/members`,remove?'DELETE':'PUT',{user_id:row.dataset.member,role:row.querySelector('select').value});await load();renderBoardMembers();toast(t('Permisos actualizados'));}catch(e){toast(e.message);renderBoardMembers();}}
$('board-members').addEventListener('change',e=>{if(e.target.matches('select'))changeMember(e.target.closest('[data-member]'),false);});
$('board-members').addEventListener('click',e=>{if(e.target.matches('[data-remove-member]'))changeMember(e.target.closest('[data-member]'),true);});
installLiveFeatures({state,api,send,load,renderBoards,renderTeam,toast,editable,currentBoard,handleForm,esc,isTaskDragging:()=>!!dragging});
start();

let renderedDay=today();function updateDeadlineDay(){const day=today();if(day!==renderedDay){renderedDay=day;renderTasks();}}
setInterval(updateDeadlineDay,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateDeadlineDay();});window.addEventListener('focus',updateDeadlineDay);
