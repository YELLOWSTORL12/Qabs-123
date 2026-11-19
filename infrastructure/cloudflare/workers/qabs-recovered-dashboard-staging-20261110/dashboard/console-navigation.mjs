// ØªÙÙØ¦Ø© ÙØ§Ø¦ÙØ© Ø§ÙÙÙØ­Ø© ÙØ³ØªÙÙØ© Ø¹Ù Ø§ÙØµÙØ­Ø© Ø§ÙØªÙ ÙÙØªØ­Øª ÙØ¨Ø§Ø´Ø±Ø©Ø Ø¨ÙØ§ ÙÙÙØ§ ØµÙØ­Ø§Øª Ø§ÙØ¥Ø¹Ø¯Ø§Ø¯Ø§Øª Ø§ÙÙØ¶Ø§ÙØ©.
export const CONSOLE_NAVIGATION_JS=String.raw`;(()=>{
let pending=null,owner=null;
async function ensure(){if(!currentUser||typeof window.qabsEnsureConsoleNavigation!=='function')return;const id=currentUser.id;if(pending&&owner===id)return pending;owner=id;const task=Promise.resolve().then(()=>window.qabsEnsureConsoleNavigation());pending=task;try{await task}finally{if(pending===task){pending=null;owner=null}}}
const previous=routeFromHash;routeFromHash=async function(...args){try{return await previous.apply(this,args)}finally{await ensure()}};
if(currentUser)queueMicrotask(ensure);
})();`;
