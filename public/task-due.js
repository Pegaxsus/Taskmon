export function localDay(date=new Date()){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
export const dueToday=(task,day=localDay())=>!!task.due_date&&task.due_date===day&&!task.is_done;
