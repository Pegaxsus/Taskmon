// Fixed SVG paths and palette shared by UI and server validation. No external assets.
export const icons={
 plane:{name:'Avión comercial',path:'M12 2c-1 0-1.5 1-1.5 2.5V9L3 13v2l7.5-2v5L8 20v1l4-1 4 1v-1l-2.5-2v-5l7.5 2v-2l-7.5-4V4.5C13.5 3 13 2 12 2Z'},
 shield:{name:'Ciberseguridad',path:'M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6l-9-4Z m-4 10 3 3 5-6'},
 satellite:{name:'Satélite',path:'m13 3 8 8-4 4-8-8 4-4Z M9 7 5 3 1 7l4 4 M17 15l4 4-4 4-4-4 M11 13l-3 3 M3 14a7 7 0 0 1 7 7 M3 18a3 3 0 0 1 3 3'},
 board:{name:'Tablero',path:'M3 3h18v18H3z M9 3v18 M15 3v18'},
 folder:{name:'Carpeta',path:'M3 7V4h6l3 3h9v13H3z'},
 briefcase:{name:'Proyecto',path:'M3 7h18v14H3z M8 7V3h8v4 M3 12h18 M10 12v3h4v-3'},
 code:{name:'Código',path:'m8 6-6 6 6 6 M16 6l6 6-6 6 M14 3l-4 18'},
 star:{name:'Estrella',path:'m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z'},
 target:{name:'Objetivo',path:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20 M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10 M12 11v2'},
 calendar:{name:'Calendario',path:'M3 5h18v16H3z M7 2v6 M17 2v6 M3 10h18 M7 14h3 M14 14h3'},
 chart:{name:'Gráfico',path:'M3 3v18h18 M7 17v-5 M12 17V7 M17 17V4'},
 bolt:{name:'Rayo',path:'m13 2-9 12h7l-1 8 10-13h-7z'},
 home:{name:'Casa',path:'m2 11 10-9 10 9 M5 9v12h14V9 M9 21v-8h6v8'},
 globe:{name:'Mundo',path:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20 M2 12h20 M12 2c-6 6-6 14 0 20 M12 2c6 6 6 14 0 20'},
 person:{name:'Personal',path:'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M4 21v-3a8 6 0 0 1 16 0v3z'}
};
export const colors={blue:'Azul',sky:'Celeste',teal:'Turquesa',green:'Verde',amber:'Ámbar',orange:'Naranja',red:'Rojo',rose:'Rosa',violet:'Violeta',slate:'Gris'};
export function iconSvg(key){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${(icons[key]||icons.board).path}"/></svg>`;}
