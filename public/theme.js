export function applyTheme(theme='dark',userId){
 const value=theme==='light'?'light':'dark';document.documentElement.dataset.theme=value;
 const toggle=document.getElementById('theme-toggle');if(toggle)toggle.setAttribute('aria-checked',String(value==='dark'));
 if(userId)try{localStorage.setItem(`taskmon.theme.${userId}`,value);}catch{}
}
applyTheme('dark');
