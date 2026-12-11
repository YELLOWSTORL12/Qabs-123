import hashlib, json, os, pathlib, re, sys
from email import policy
from email.parser import BytesParser
from urllib.request import Request, urlopen

ACCOUNT='d1c24135f8b8eb634e49ae26346090ea'
WORKER='qabs-portal-ui-preview-20261204'
BASE=f'https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/workers/scripts/{WORKER}'
EXPECTED='7e20b84e-001c-468e-8400-bcefb2801ba1'
DB='649ffabe-a0df-49d7-83f3-2406b9dced6e'
ORIGIN='https://qabs-portal-ui-preview-20261204.httpsstagingqabs1store.workers.dev'
TOKEN=os.environ['CLOUDFLARE_API_TOKEN']

def request(path):
    with urlopen(Request(path,headers={'Authorization':'Bearer '+TOKEN}),timeout=30) as r:
        return r.headers,r.read()

def getjson(path):
    _, data=request(path)
    payload=json.loads(data)
    if not payload.get('success'): raise RuntimeError('Cloudflare API rejected validation')
    return payload['result']

def code():
    headers,data=request(BASE+'/content/v2')
    content_type=headers.get('Content-Type','')
    if not content_type.startswith('multipart/form-data'): raise RuntimeError('Unexpected Worker script format')
    message=BytesParser(policy=policy.default).parsebytes(('MIME-Version: 1.0\r\nContent-Type: '+content_type+'\r\n\r\n').encode()+data)
    parts={p.get_param('name',header='content-disposition'):p.get_payload(decode=True) for p in message.iter_parts()}
    if set(parts)!={'index.js'}: raise RuntimeError('Unexpected Worker modules')
    if headers.get('cf-entrypoint','index.js')!='index.js': raise RuntimeError('Unexpected Worker entrypoint')
    return parts['index.js']

def settings_check():
    settings=getjson(BASE+'/settings')
    bindings={b['name']:b for b in settings['bindings']}
    if set(bindings)!={'ACCOUNT_SECURITY_KEY','APP_ENV','APP_ORIGIN','ASSETS','DB','MAIL_FROM','PREVIEW_EMAIL_VERIFICATION_BYPASS'}: raise RuntimeError('Unexpected binding set')
    if bindings['DB'].get('type')!='d1' or bindings['DB'].get('database_id')!=DB: raise RuntimeError('Not the isolated preview database')
    if bindings['ASSETS'].get('type')!='assets' or bindings['ACCOUNT_SECURITY_KEY'].get('type')!='secret_text': raise RuntimeError('Unexpected binding types')
    if bindings['APP_ENV'].get('text')!='preview' or bindings['APP_ORIGIN'].get('text')!=ORIGIN or bindings['PREVIEW_EMAIL_VERIFICATION_BYPASS'].get('text')!='true': raise RuntimeError('Not the expected preview environment')
    if settings.get('compatibility_date')!='2026-11-30' or settings.get('compatibility_flags')!=[]: raise RuntimeError('Unexpected compatibility settings')

if sys.argv[1]=='prepare':
    deployments=getjson(BASE+'/deployments')['deployments']
    versions=deployments[0]['versions']
    if len(versions)!=1 or versions[0]['version_id']!=EXPECTED or versions[0]['percentage']!=100: raise RuntimeError('Preview changed; stop instead of overwriting')
    settings_check()
    backend=code()
    original=backend.decode('utf-8')
    before='    const nextStatus = valid.status || existing.status;\n    if (!admin(auth.row) && valid.status && !["draft", "submitted", "cancelled"].includes(valid.status)) return json2({ error: "service_status_forbidden" }, 403);\n    const updated = await env.DB.prepare("UPDATE service_requests SET service_key=?,status=?,payload_json=?,updated_at=? WHERE id=? RETURNING id,customer_user_id,service_key,status,payload_json,created_at,updated_at").bind(valid.serviceKey || existing.service_key, nextStatus, valid.payload === void 0 ? existing.payload_json : JSON.stringify(valid.payload), now3(), requestId).first();'
    after='    const nextStatus = valid.status || existing.status;\n    const isStoreSetup = existing.service_key === "store.setup" || valid.serviceKey === "store.setup";\n    if (!admin(auth.row) && valid.status && !["draft", "submitted", "cancelled"].includes(valid.status)) return json2({ error: "service_status_forbidden" }, 403);\n    if (isStoreSetup && !admin(auth.row)) {\n      if (valid.serviceKey !== void 0 && valid.serviceKey !== existing.service_key) return json2({ error: "service_key_locked" }, 403);\n      if (valid.payload !== void 0 && !["draft", "needs_information"].includes(existing.status)) return json2({ error: "service_request_locked" }, 409);\n      const allowed = { draft: ["draft", "submitted", "cancelled"], submitted: ["submitted", "cancelled"], needs_information: ["needs_information", "submitted", "cancelled"] };\n      if (!allowed[existing.status]?.includes(nextStatus)) return json2({ error: "service_transition_forbidden" }, 409);\n    }\n    const values = [valid.serviceKey || existing.service_key, nextStatus, valid.payload === void 0 ? existing.payload_json : JSON.stringify(valid.payload), now3(), requestId];\n    let updated;\n    if (isStoreSetup) {\n      updated = await env.DB.prepare("UPDATE service_requests SET service_key=?,status=?,payload_json=?,updated_at=? WHERE id=? AND customer_user_id=? AND service_key=? AND status=? AND payload_json=? AND updated_at=? RETURNING id,customer_user_id,service_key,status,payload_json,created_at,updated_at").bind(...values, existing.customer_user_id, existing.service_key, existing.status, existing.payload_json, existing.updated_at).first();\n      if (!updated) return json2({ error: "service_request_changed" }, 409);\n    } else {\n      updated = await env.DB.prepare("UPDATE service_requests SET service_key=?,status=?,payload_json=?,updated_at=? WHERE id=? RETURNING id,customer_user_id,service_key,status,payload_json,created_at,updated_at").bind(...values).first();\n    }'
    if original.count(before)!=1: raise RuntimeError('Deployed backend does not match expected patch location')
    intermediate=original.replace(before,after,1)
    old_validation='return { ok: true, serviceKey, payload: payload ?? {}, status };'
    new_validation='return { ok: true, serviceKey, payload: partial ? payload : payload ?? {}, status };'
    if intermediate.count(old_validation)!=1: raise RuntimeError('Deployed validator does not match expected patch location')
    patched=intermediate.replace(old_validation,new_validation,1).encode('utf-8')
    if len(patched) <= len(backend): raise RuntimeError('Unexpected patch')
    p=pathlib.Path('.preview-backend');p.mkdir(exist_ok=True)
    (p/'index.js').write_bytes(patched)
    (p/'sha256').write_text(hashlib.sha256(patched).hexdigest())
    (p/'original.sha256').write_text(hashlib.sha256(backend).hexdigest())
    cfg=json.loads(pathlib.Path('wrangler.preview.jsonc').read_text())
    if cfg['name']!=WORKER or cfg['account_id']!=ACCOUNT or cfg['d1_databases'][0]['database_id']!=DB or cfg['vars']['APP_ORIGIN']!=ORIGIN: raise RuntimeError('Preview config mismatch')
    cfg['main']='.preview-backend/index.js'
    pathlib.Path('.preview-ui-wrangler.json').write_text(json.dumps(cfg))
    print('Validated isolated preview bindings and applied the targeted store request protection.')
elif sys.argv[1]=='verify':
    settings_check()
    if hashlib.sha256(code()).hexdigest()!=pathlib.Path('.preview-backend/sha256').read_text(): raise RuntimeError('Deployed backend differs from tested patched backend')
    html=pathlib.Path('dist/index.html').read_text()
    paths=re.findall(r'(?:src|href)=["\'](/assets/[^"\']+)["\']',html)
    if not paths: raise RuntimeError('Built asset references not found')
    for path in paths:
        if not pathlib.Path('dist',path.lstrip('/')).is_file(): raise RuntimeError('Built preview asset unavailable')
    print('Verified tested patched backend, isolated bindings and built UI files; live browser smoke required.')
else: raise RuntimeError('Unsupported mode')
