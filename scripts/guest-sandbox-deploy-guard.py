import hashlib, json, os, pathlib, re, sys
from email import policy
from email.parser import BytesParser
from urllib.request import Request, urlopen

ACCOUNT='d1c24135f8b8eb634e49ae26346090ea'
WORKER='qabs-portal-ui-preview-20261204'
BASE=f'https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/workers/scripts/{WORKER}'
EXPECTED='fd06ae4d-b2f1-4205-abe2-fef0a55dc227'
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
    anchor='  async fetch(request, env) {\n    const url = new URL(request.url);'
    if original.count(anchor)!=1 or '__qabsSandboxHandler' in original: raise RuntimeError('Unexpected live worker entrypoint')
    module=pathlib.Path('infrastructure/cloudflare/worker-template/src/guestPreviewWorkspace.mjs').read_text()
    if module.count('export function validGuestWorkspace')!=1 or module.count('export async function handleGuestPreview')!=1: raise RuntimeError('Unexpected guest sandbox module')
    module=module.replace('export function validGuestWorkspace','function validGuestWorkspace',1).replace('export async function handleGuestPreview','async function handleGuestPreview',1)
    prefix='const __qabsSandboxHandler = (() => {\n'+module+'\nreturn handleGuestPreview;\n})();\n'
    inject=anchor+'\n    const sandbox = await __qabsSandboxHandler(request, env);\n    if (sandbox) return sandbox;'
    patched=(prefix+original.replace(anchor,inject,1)).encode('utf-8')
    p=pathlib.Path('.preview-backend');p.mkdir(exist_ok=True)
    (p/'index.js').write_bytes(patched)
    (p/'sha256').write_text(hashlib.sha256(patched).hexdigest())
    cfg=json.loads(pathlib.Path('wrangler.preview.jsonc').read_text())
    if cfg['name']!=WORKER or cfg['account_id']!=ACCOUNT or cfg['d1_databases'][0]['database_id']!=DB or cfg['vars']['APP_ORIGIN']!=ORIGIN: raise RuntimeError('Preview config mismatch')
    cfg['main']='.preview-backend/index.js'
    pathlib.Path('.preview-ui-wrangler.json').write_text(json.dumps(cfg))
    print('Validated isolated preview bindings and wrapped its existing backend.')
elif sys.argv[1]=='init':
    deployments=getjson(BASE+'/deployments')['deployments']
    if len(deployments[0]['versions'])!=1 or deployments[0]['versions'][0]['version_id']!=EXPECTED or deployments[0]['versions'][0]['percentage']!=100: raise RuntimeError('Preview changed before schema initialization')
    settings_check()
    db_url=f'https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/d1/database/{DB}'
    db=getjson(db_url)
    if db.get('uuid')!=DB or db.get('name')!='qabs-portal-preview-isolated-20261204': raise RuntimeError('Unexpected D1 target')
    def sql(query):
        req=Request(db_url+'/query',data=json.dumps({'sql':query}).encode(),headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'application/json'},method='POST')
        with urlopen(req,timeout=30) as response: body=json.load(response)
        if not body.get('success') or any(not x.get('success') for x in body.get('result',[])): raise RuntimeError('D1 query failed')
        return body['result']
    existing=sql("SELECT name FROM sqlite_master WHERE type='table' AND name='qabs_guest_preview_workspaces'")
    if any(item.get('results') for item in existing): raise RuntimeError('Sandbox table already exists; inspect rather than overwrite')
    query=pathlib.Path('infrastructure/cloudflare/worker-template/migrations/preview-guest-workspaces.sql').read_text()
    if 'DROP ' in query.upper() or 'ALTER ' in query.upper(): raise RuntimeError('Unsafe schema migration')
    sql(query)
    columns=sql('PRAGMA table_info(qabs_guest_preview_workspaces)')[0]['results']
    if [c['name'] for c in columns]!=['token_hash','ip_hash','data_json','revision','expires_at','last_write_ms']: raise RuntimeError('Unexpected preview table schema')
    print('Initialized only the dedicated preview sandbox table and indexes.')
elif sys.argv[1]=='verify':
    settings_check()
    if hashlib.sha256(code()).hexdigest()!=pathlib.Path('.preview-backend/sha256').read_text(): raise RuntimeError('Deployed backend differs from tested sandbox backend')
    html=pathlib.Path('dist/index.html').read_text()
    paths=re.findall(r'(?:src|href)=["\'](/assets/[^"\']+)["\']',html)
    if not paths: raise RuntimeError('Built asset references not found')
    for path in paths:
        if not pathlib.Path('dist',path.lstrip('/')).is_file(): raise RuntimeError('Built preview asset unavailable')
    print('Verified tested sandbox backend, isolated bindings and built UI files; live browser smoke required.')
else: raise RuntimeError('Unsupported mode')
