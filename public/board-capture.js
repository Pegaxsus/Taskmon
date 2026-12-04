import './html2canvas.js';

export async function downloadBoard(area,name){
 const {width,height}=area.getBoundingClientRect();
 const padding=24,paddedWidth=width+padding*2,paddedHeight=height+padding*2;
 const backgroundColor=getComputedStyle(document.documentElement).backgroundColor;
 // Keep very tall boards within browser canvas limits without changing their proportions.
 const scale=Math.min(window.devicePixelRatio,Math.sqrt(16000000/(paddedWidth*paddedHeight)),16384/Math.max(paddedWidth,paddedHeight));
 const canvas=await globalThis.html2canvas(area,{
  logging:false,
  scale,
  backgroundColor
 });
 const margin=Math.max(1,Math.round(padding*scale));
 const framed=document.createElement('canvas');
 framed.width=canvas.width+margin*2;
 framed.height=canvas.height+margin*2;
 const context=framed.getContext('2d');
 context.fillStyle=backgroundColor;
 context.fillRect(0,0,framed.width,framed.height);
 context.drawImage(canvas,margin,margin);
 const image=await new Promise(resolve=>framed.toBlob(resolve,'image/png'));
 if(!image)throw Error('Canvas PNG encoding failed');
 const url=URL.createObjectURL(image),link=document.createElement('a');
 link.href=url;
 link.download=(name.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'-').trim()||'Taskmon')+'.png';
 document.body.append(link);
 link.click();
 link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
