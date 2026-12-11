import hashlib, json, os, pathlib, re, sys
from email import policy
from email.parser import BytesParser
from urllib.request import Request, urlopen

ACCOUNT='d1c24135f8b8eb634e49ae26346090ea'
WORKER='qabs-portal-ui-preview-20261204'
BASE=f'https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/workers/scripts/{WORKER}'
EXPECTED='41dacde9-349c-4146-9d2e-23fd7e5cabec'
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
    p=pathlib.Path('.preview-backend');p.mkdir(exist_ok=True)
    (p/'index.js').write_bytes(backend)
    (p/'sha256').write_text(hashlib.sha256(backend).hexdigest())
    cfg=json.loads(pathlib.Path('wrangler.preview.jsonc').read_text())
    if cfg['name']!=WORKER or cfg['account_id']!=ACCOUNT or cfg['d1_databases'][0]['database_id']!=DB or cfg['vars']['APP_ORIGIN']!=ORIGIN: raise RuntimeError('Preview config mismatch')
    cfg['main']='.preview-backend/index.js'
    pathlib.Path('.preview-ui-wrangler.json').write_text(json.dumps(cfg))
    print('Validated isolated preview bindings and preserved its currently deployed backend.')
elif sys.argv[1]=='verify':
    settings_check()
    if hashlib.sha256(code()).hexdigest()!=pathlib.Path('.preview-backend/sha256').read_text(): raise RuntimeError('Deployed backend differs from saved preview backend')
    html=pathlib.Path('dist/index.html').read_text()
    paths=re.findall(r'(?:src|href)=["\'](/assets/[^"\']+)["\']',html)
    if not paths: raise RuntimeError('Built asset references not found')
    with urlopen(ORIGIN+'/',timeout=30) as r: live=r.read().decode('utf-8')
    if not all(path in live for path in paths): raise RuntimeError('Live HTML is not the expected build')
    for path in paths:
        with urlopen(ORIGIN+path,timeout=30) as r:
            if r.status!=200: raise RuntimeError('Built preview asset unavailable')
    print('Verified unchanged backend, isolated bindings, live UI and assets.')
else: raise RuntimeError('Unsupported mode')
