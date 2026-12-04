// Every intentional exit uses the same save path; failures keep the editor open.
export function createTaskSaver({collect,persist,validate,close,setBusy,reportError,afterSave}){
 let baseline='',readOnly=false,saving=false;
 return {
  begin(locked=false){readOnly=locked;baseline=JSON.stringify(collect());},
  async save(){
   if(saving)return false;
   try{
    const value=collect(),snapshot=JSON.stringify(value);
    if(readOnly||snapshot===baseline){close();return true;}
    if(!validate())return false;
    saving=true;setBusy(true);reportError('');await persist(value);
    baseline=snapshot;close();await afterSave(value);return true;
   }catch(error){reportError(error.message);return false;}
   finally{if(saving){saving=false;setBusy(false);}}
  }
 };
}
