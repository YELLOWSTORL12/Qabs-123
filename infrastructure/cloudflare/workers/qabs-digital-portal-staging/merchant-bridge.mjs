// The legacy merchant app authenticates with a separate qs_session cookie.
// Do not embed it in the customer portal: that would silently create a second login
// and bypass the unified customer identity boundary. Commerce modules remain disabled
// until same-session, tenant-scoped APIs are implemented and verified.
export function integrateMerchant(ui){
 const html=ui.HTML
  .replace(/<a\\b(?=[^>]*href="\\/studio\\/merchant#\\/merchant\\/home")[^>]*>[\\s\\S]*?<\\/a>/g,'')
  .replace(/<a\\b(?=[^>]*href="\\/studio\\/merchant#\\/merchant\\/settings\\/general")[^>]*>[\\s\\S]*?<\\/a>/g,'')
  .replace(/<div class="card merchant-entry">[\\s\\S]*?<\\/div>/g,'');
 return {...ui,HTML:html};
}
