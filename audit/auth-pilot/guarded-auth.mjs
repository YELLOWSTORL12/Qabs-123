// LOCAL PROTOTYPE ONLY. Review and bind exclusively to a fresh isolated test DB before deployment.
// Not a production Worker. This deliberately exposes only a small email-code test surface.
import original from '../../infrastructure/cloudflare/workers/qabs-digital-portal-staging/worker.mjs';
const routes=new Map([['/health','GET'],['/api/config','GET'],['/api/me','GET'],['/api/settings','GET'],['/api/requests','GET'],['/api/auth/email/start','POST'],['/api/auth/email/verify','POST'],['/api/auth/mfa/verify','POST'],['/api/auth/logout','POST']]);
const error=(status,code)=>Response.json({error:code},{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function readLimited(req){
 if(!req.body)return '';
 const reader=req.body.getReader();const chunks=[];let length=0;
 for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>2048){await reader.cancel();throw new Error('too_large')}chunks.push(value)}
 let bytes=new Uint8Array(length),offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength}return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
export default {async fetch(req,env,ctx){
 let origin;try{const u=new URL(env.APP_ORIGIN);if(u.protocol!=='https:'||!u.hostname.endsWith('.workers.dev')||u.pathname!=='/'||u.search||u.hash||u.username||u.password)throw Error();origin=u.origin}catch{return error(503,'unsafe_pilot_configuration')}
 if(!env.EMAIL_LOGIN_TEST_RECIPIENT || !env.DB || !env.RESEND_API_KEY || !env.MAIL_FROM)return error(503,'unsafe_pilot_configuration');
 const url=new URL(req.url),method=routes.get(url.pathname);
 if(!method||method!==req.method||url.origin!==origin)return error(404,'not_found');
 if(method==='POST'&&req.headers.get('Origin')!==origin)return error(403,'origin_rejected');
 if(url.pathname==='/api/auth/email/start'){
  let body;try{body=JSON.parse(await readLimited(req.clone()))}catch{return error(400,'invalid_request')}
  if(typeof body?.email!=='string'||body.email.trim().toLowerCase()!==env.EMAIL_LOGIN_TEST_RECIPIENT.toLowerCase())return error(403,'email_login_pilot_only');
 }
 return original.fetch(req,{...env,APP_BASEPATH:'',EMAIL_LOGIN_ENABLED:'true',REGISTRATION_ENABLED:'true',PASSWORD_RECOVERY_ENABLED:'false',EMAIL_CHANGE_ENABLED:'false'},ctx);
}};
