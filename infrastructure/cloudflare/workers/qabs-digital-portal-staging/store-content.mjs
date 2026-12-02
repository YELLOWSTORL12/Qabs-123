import{defaultTheme,validateTheme}from'./theme-schema.mjs';
import {getTemplates} from './templates-packed.mjs';

const UI_TEMPLATE_IDS = new Set(['tpl_luxury_royal','tpl_aqua_modern','tpl_minimal_fashion','tpl_tech_dark','tpl_specialty_cafe']);
function defaultUiTemplateId(key) {
  return ({
    'qabs-fashion': 'tpl_minimal_fashion',
    'qabs-furniture': 'tpl_luxury_royal',
    'digital-store': 'tpl_tech_dark',
    'booking-store': 'tpl_specialty_cafe',
    'qabs-sports': 'tpl_tech_dark'
  })[key] || 'tpl_aqua_modern';
}
const LEGACY_TEMPLATE_KEYS = new Set([
  'classic-store', 'digital-store', 'booking-store', 'classified-market',
  'qabs-fashion', 'qabs-furniture', 'qabs-sports'
]);

export function resolveStoreTemplate(templates, key, name) {
  const existing = templates.catalog.find(template => template.key === key);
  if (existing) return existing;
  if (!LEGACY_TEMPLATE_KEYS.has(key)) return null;
  const layout = ({ 'digital-store': 'tech', 'qabs-furniture': 'luxury', 'qabs-fashion': 'soft', 'booking-store': 'market', 'classified-market': 'market', 'qabs-sports': 'tech', 'classic-store': 'soft' })[key] || 'classic';
  return {
    key,
    layout,
    default: {
      nameAr: name,
      nameEn: name,
      taglineAr: '',
      taglineEn: '',
      accent: '#C69A42',
      aboutAr: '',
      aboutEn: '',
      contactEmail: '',
      shippingAr: '',
      shippingEn: '',
      returnsAr: '',
      returnsEn: '',
      products: [{
        id: 'p1',
        titleAr: 'منتج جديد',
        titleEn: 'New product',
        descriptionAr: '',
        descriptionEn: '',
        price: 0,
        stock: 0,
        category: 'collection-1',
        image: 0,
        enabled: true
      }],
      theme: defaultTheme({ layout })
    }
  };
}
export async function storeContent(req,env,path,h){const m=path.match(/^\/api\/store-content\/([a-f0-9-]{36})$/);if(!m)return null;const{user,fail,json,read,keys,rate}=h;if(!['GET','PUT'].includes(req.method))fail('method_not_allowed',405);const u=await user(req,env),r=await env.DB.prepare('SELECT id,template_key,name FROM store_drafts WHERE id=? AND owner_id=?').bind(m[1],u.id).first();if(!r)fail('store_draft_not_found',404);const t=resolveStoreTemplate(await getTemplates(),r.template_key,r.name);if(!t)fail('legacy_template_not_editable',409);if(req.method==='GET'){const c=await env.DB.prepare('SELECT config,revision FROM store_draft_content WHERE draft_id=? AND owner_id=?').bind(r.id,u.id).first();const config=c?JSON.parse(c.config):{...t.default,nameAr:r.name,nameEn:r.name};config.theme=config.theme||defaultTheme(t);config.slug=typeof config.slug==='string'?config.slug:'';config.templateId=typeof config.templateId==='string'?config.templateId:defaultUiTemplateId(r.template_key);return json({draftId:r.id,templateKey:r.template_key,config,revision:c?.revision||0,published:false,payments:false,shipping:false})}
 await rate(env,'store-content:'+u.id,50);const b=keys(await read(req,60000),['revision','config']);if(!Number.isSafeInteger(b.revision)||b.revision<0)fail('invalid_revision');const c=keys(b.config,['nameAr','nameEn','taglineAr','taglineEn','accent','aboutAr','aboutEn','contactEmail','shippingAr','shippingEn','returnsAr','returnsEn','products','theme','slug','templateId']);const text=(v,max,optional=false)=>{if(typeof v!=='string'||v.length>max||(!optional&&!v.trim())||/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))fail('invalid_store_content');return v.trim()};const n={};for(const k of ['nameAr','nameEn'])n[k]=text(c[k],120);for(const k of ['taglineAr','taglineEn'])n[k]=text(c[k],300);for(const k of ['aboutAr','aboutEn','shippingAr','shippingEn','returnsAr','returnsEn'])n[k]=text(c[k],2000,true);if(!/^#[a-fA-F0-9]{6}$/.test(c.accent||''))fail('invalid_color');n.accent=c.accent;n.contactEmail=text(c.contactEmail,254,true);if(n.contactEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(n.contactEmail))fail('invalid_email');n.slug=c.slug===undefined?'':text(c.slug,32,false);if(n.slug&&!/^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/.test(n.slug))fail('invalid_store_slug');n.templateId=c.templateId===undefined?defaultUiTemplateId(r.template_key):text(c.templateId,40,true);if(!UI_TEMPLATE_IDS.has(n.templateId))fail('invalid_template_id');if(!Array.isArray(c.products)||c.products.length<1||c.products.length>50)fail('invalid_product_count');n.products=c.products.map(v=>{keys(v,['id','titleAr','titleEn','descriptionAr','descriptionEn','price','stock','category','image','enabled']);if(!/^p[a-zA-Z0-9]{1,32}$/.test(v.id||'')||!Number.isSafeInteger(v.price)||v.price<0||v.price>100000000||!Number.isSafeInteger(v.stock)||v.stock<0||v.stock>100000||!Number.isSafeInteger(v.image)||v.image<0||v.image>5||typeof v.enabled!=='boolean'||!['collection-1','collection-2'].includes(v.category))fail('invalid_product');return {id:v.id,titleAr:text(v.titleAr,120),titleEn:text(v.titleEn,120),descriptionAr:text(v.descriptionAr,1500,true),descriptionEn:text(v.descriptionEn,1500,true),price:v.price,stock:v.stock,category:v.category,image:v.image,enabled:v.enabled}});if(new Set(n.products.map(p=>p.id)).size!==n.products.length)fail('duplicate_product_id');let priorTheme;if(c.theme===undefined){const prior=await env.DB.prepare('SELECT config FROM store_draft_content WHERE draft_id=? AND owner_id=?').bind(r.id,u.id).first();if(prior)priorTheme=JSON.parse(prior.config).theme}n.theme=validateTheme(c.theme===undefined?(priorTheme??defaultTheme(t)):c.theme,t,fail,keys,text);const serialized=JSON.stringify(n),time=new Date().toISOString();if(b.revision===0){try{await env.DB.prepare('INSERT INTO store_draft_content(draft_id,owner_id,config,revision,updated_at) VALUES(?,?,?,1,?)').bind(r.id,u.id,serialized,time).run()}catch{fail('store_revision_conflict',409)}}else{const v=await env.DB.prepare('UPDATE store_draft_content SET config=?,revision=revision+1,updated_at=? WHERE draft_id=? AND owner_id=? AND revision=?').bind(serialized,time,r.id,u.id,b.revision).run();if(v.meta.changes!==1)fail('store_revision_conflict',409)}return json({saved:true,config:n,revision:b.revision+1,published:false,payments:false,shipping:false})}
