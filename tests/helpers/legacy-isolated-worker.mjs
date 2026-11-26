// Only legacy unit fixtures use the shared DB. This helper is not a Worker entrypoint.
import {dispatchRequest} from '../../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import {assertLegacyUnitRuntime} from '../../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';
export default {async fetch(request,env){try{assertLegacyUnitRuntime(env)}catch(error){return new Response(JSON.stringify({status:'blocked',error:error.message}),{status:500,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}})}return dispatchRequest(request,env)}};
