import {t} from './i18n.js';
import {normalizeRich,richPlain,renderRich,formatRange} from './rich-text.js';
export function createRichEditor(){
 const editor=document.getElementById('description-editor'),toolbar=document.getElementById('description-toolbar');let selection=[0,0],readOnly=false;
 function value(){
  const runs=[];
  function walk(node,flags={}){if(node.nodeType===3){runs.push({text:node.textContent,...flags});return;}const tag=node.nodeName;const key={B:'bold',STRONG:'bold',I:'italic',EM:'italic',U:'underline',S:'strike',STRIKE:'strike',DEL:'strike'}[tag];if(key)flags={...flags,[key]:true};if(tag==='BR'){runs.push({text:'\n',...flags});return;}for(const child of node.childNodes)walk(child,flags);}
  walk(editor);return normalizeRich(runs);
 }
 function remember(){const s=getSelection();if(!s.rangeCount||!editor.contains(s.anchorNode)||!editor.contains(s.focusNode))return;const r=s.getRangeAt(0),a=r.cloneRange(),b=r.cloneRange();a.selectNodeContents(editor);a.setEnd(r.startContainer,r.startOffset);b.selectNodeContents(editor);b.setEnd(r.endContainer,r.endOffset);selection=[a.toString().length,b.toString().length];}
 function restore(start,end){const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);let node,offset=0,first,last;while((node=walker.nextNode())){const limit=offset+node.length;if(!first&&start<=limit)first=[node,start-offset];if(end<=limit){last=[node,end-offset];break;}offset=limit;}if(first&&last){const r=document.createRange();r.setStart(...first);r.setEnd(...last);getSelection().removeAllRanges();getSelection().addRange(r);}}
 function insert(text){if(readOnly)return;editor.focus();const s=getSelection();if(!s.rangeCount||!editor.contains(s.anchorNode))return;const r=s.getRangeAt(0);r.deleteContents();const node=document.createTextNode(text);r.insertNode(node);r.setStartAfter(node);r.collapse(true);s.removeAllRanges();s.addRange(r);remember();}
 document.addEventListener('selectionchange',remember);
 toolbar.addEventListener('pointerdown',e=>e.preventDefault());
 toolbar.addEventListener('click',e=>{const b=e.target.closest('[data-format]');if(!b||readOnly)return;try{remember();const runs=value(),total=richPlain(runs).length,[a,z]=selection;editor.innerHTML=renderRich(formatRange(runs,a,z,b.dataset.format));editor.focus();restore(a===z?0:a,a===z?total:z);}catch(error){document.getElementById('description-error').textContent=t(error.message);}});
 editor.addEventListener('paste',e=>{e.preventDefault();insert(e.clipboardData.getData('text/plain'));});
 editor.addEventListener('beforeinput',e=>{if(['insertParagraph','insertLineBreak'].includes(e.inputType)){e.preventDefault();insert('\n');}});
 return {reset(runs,locked){readOnly=locked;editor.contentEditable=String(!locked);editor.setAttribute('aria-readonly',String(locked));toolbar.hidden=locked;editor.parentElement.querySelector('small').hidden=locked;editor.innerHTML=renderRich(runs);selection=[0,0];document.getElementById('description-error').textContent='';},value};
}
