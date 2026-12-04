export function createMobileNavigation({media=matchMedia('(max-width: 700px)'),doc=document,getElement=id=>doc.getElementById(id)}={}) {
 const sidebar=getElement('taskmon-sidebar'),main=getElement('taskmon-main'),tab=getElement('mobile-menu-tab'),closeButton=getElement('mobile-menu-close');
 let open=true,selected=false;
 function render() {
  const mobile=media.matches,shown=mobile&&open;
  doc.body.classList.toggle('mobile-menu-open',shown);
  sidebar.inert=mobile&&!open;
  main.inert=shown;
  if(shown)main.setAttribute('aria-hidden','true');else main.removeAttribute('aria-hidden');
  tab.hidden=!mobile||open;
  tab.setAttribute('aria-expanded',String(shown));
  closeButton.hidden=!mobile||!selected;
 }
 function show(){open=true;render();if(media.matches){const first=sidebar.querySelector('[data-board]')||closeButton;first.focus();}}
 function close(){if(!selected)return;open=false;render();if(media.matches)tab.focus();}
 function select(){selected=true;close();}
 function reset(){selected=false;open=true;render();}
 tab.addEventListener('click',show);closeButton.addEventListener('click',close);
 doc.addEventListener('keydown',event=>{if(event.key==='Escape'&&media.matches&&open&&selected&&!doc.querySelector('dialog[open]'))close();});
 media.addEventListener('change',()=>{open=true;render();});
 render();
 return {show,close,select,reset,get isOpen(){return media.matches&&open;}};
}
