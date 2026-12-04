export function createWorkspaceView({getElement=id=>document.getElementById(id),onChange=()=>{}}={}) {
 let mode='tasks';
 function show(next) {
  if(!['tasks','activity'].includes(next))throw Error('Unknown workspace view');
  mode=next;
  getElement('board-view').hidden=mode!=='tasks';
  getElement('activity-view').hidden=mode!=='activity';
  getElement('team-view').hidden=true;
  for(const view of ['tasks','activity']) {
   const button=getElement(view+'-view-tab');
   button.classList.toggle('selected',view===mode);
   button.setAttribute('aria-pressed',String(view===mode));
  }
  onChange(mode);
 }
 function showTeam() {
  for(const id of ['board-view','activity-view'])getElement(id).hidden=true;
  getElement('team-view').hidden=false;
  for(const view of ['tasks','activity']) {const button=getElement(view+'-view-tab');button.classList.remove('selected');button.setAttribute('aria-pressed','false');}
  onChange('team');
 }
 return {show,showTeam,get mode(){return mode;}};
}
