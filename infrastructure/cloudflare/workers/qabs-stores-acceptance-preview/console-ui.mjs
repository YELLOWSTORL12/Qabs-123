import{JS,CSS}from'./console-ui-packed.mjs';export function integrateConsole(ui){return{...ui,JS:ui.JS+'\n'+JS,CSS:ui.CSS+'\n'+CSS}}
