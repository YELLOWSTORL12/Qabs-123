import{JS,CSS}from'./console-ui-packed.mjs';
// Correct the two malformed catalog object boundaries in the packed UI.
// Fail closed if the packed source changes; re-evaluate these fixes when rebuilding it.
const repairs=[
  ['checks_en:["Define matching fields","Define discrepancy handling","Approve invoice format"],{root:"banking"','checks_en:["Define matching fields","Define discrepancy handling","Approve invoice format"]},{root:"banking"'],
  ['"Never request card details or passwords inside Qabs"]}},{root:"integrations"','"Never request card details or passwords inside Qabs"]},{root:"integrations"'],
];
let corrected=JS;
for(const [before,after] of repairs){if(corrected.split(before).length!==2)throw Error('console_catalog_patch_mismatch');corrected=corrected.replace(before,after)}
// Keep the server-authorized navigation loader available to all final route wrappers.
const end='if(currentUser)routeFromHash()})();';
const expose='window.qabsEnsureConsoleNavigation=async()=>{if(currentUser&&(r!==currentUser.id||!n.querySelector("[data-section]"))&&!n.querySelector("[data-console-retry]"))return L()};'+end;
const fail='n.replaceChildren();w(o,r,()=>L());';
const recover='n.replaceChildren();const retry=e("div",undefined,"console-navigation-retry");retry.dataset.consoleRetry="1";w(retry,r,()=>L());n.append(retry);w(o,r,()=>L());';
if(!corrected.includes(end)||!corrected.includes(fail))throw Error('console_navigation_patch_mismatch');
const fixed=corrected.replace(end,expose).replace(fail,recover);
export function integrateConsole(ui){return{...ui,JS:ui.JS+'\n'+fixed,CSS:ui.CSS+'\n'+CSS}}
