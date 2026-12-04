import {mkdir,cp} from 'node:fs/promises';
const output=new URL('../.deploy-assets/taskmon/',import.meta.url);
await mkdir(output,{recursive:true});
await cp(new URL('../public/',import.meta.url),output,{recursive:true});
await cp(new URL('../node_modules/html2canvas/dist/html2canvas.min.js',import.meta.url),new URL('html2canvas.js',output));
await cp(new URL('../node_modules/html2canvas/LICENSE',import.meta.url),new URL('html2canvas.LICENSE',output));
console.log('Prepared Taskmon public assets at /taskmon/.');
