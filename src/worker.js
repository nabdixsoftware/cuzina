import SEED from './seed.js';
const J=(d,s=200,h={})=>new Response(JSON.stringify(d),{status:s,headers:{'content-type':'application/json;charset=utf-8','cache-control':'no-store',...h}});
const enc=new TextEncoder(),hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const COLS={categories:['name_en','name_ar','note_en','note_ar','icon','small','show_desc','visible'],items:['cat_id','name_en','name_ar','desc_en','desc_ar','price','price2','old_price','image','available','tags']};
const SET=['phone','instagram','whatsapp','tag_en','tag_ar','head_en','head_ar','club_en','club_ar','address_en','address_ar','hours_en','hours_ar','map_url','order_url'];
const SCHEMA=[`CREATE TABLE IF NOT EXISTS categories(id INTEGER PRIMARY KEY AUTOINCREMENT,name_en TEXT NOT NULL,name_ar TEXT NOT NULL,note_en TEXT DEFAULT '',note_ar TEXT DEFAULT '',icon INTEGER DEFAULT 0,small INTEGER DEFAULT 0,show_desc INTEGER DEFAULT 1,visible INTEGER DEFAULT 1,sort INTEGER DEFAULT 0)`,
`CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY AUTOINCREMENT,cat_id INTEGER NOT NULL,name_en TEXT NOT NULL,name_ar TEXT NOT NULL,desc_en TEXT DEFAULT '',desc_ar TEXT DEFAULT '',price REAL NOT NULL,price2 REAL,old_price REAL,image TEXT,available INTEGER DEFAULT 1,sort INTEGER DEFAULT 0,tags TEXT DEFAULT '')`,
`CREATE INDEX IF NOT EXISTS i_cat ON items(cat_id,sort)`,`CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY,v TEXT)`,`CREATE TABLE IF NOT EXISTS attempts(ip TEXT PRIMARY KEY,n INTEGER,t INTEGER)`,`CREATE TABLE IF NOT EXISTS images(k TEXT PRIMARY KEY,type TEXT,data TEXT NOT NULL)`];
let ready;
const init=env=>ready||=(async()=>{const D=env.DB;await D.batch(SCHEMA.map(s=>D.prepare(s)));
 for(const a of['ALTER TABLE items ADD COLUMN old_price REAL',"ALTER TABLE items ADD COLUMN tags TEXT DEFAULT ''"])await D.prepare(a).run().catch(()=>{});
 if(await D.prepare('SELECT COUNT(*) c FROM categories').first('c'))return;
 await D.batch(Object.entries(SEED.settings).map(([k,v])=>D.prepare('INSERT OR IGNORE INTO settings(k,v) VALUES(?,?)').bind(k,v)));
 let n=0;for(const c of SEED.cats){const r=await D.prepare('INSERT INTO categories(name_en,name_ar,note_en,note_ar,icon,small,show_desc,sort) VALUES(?,?,?,?,?,?,?,?)').bind(c.name_en,c.name_ar,c.note_en,c.note_ar,c.icon,c.small,c.show_desc,n++).run();
  const id=r.meta.last_row_id;await D.batch(c.items.map((i,j)=>D.prepare('INSERT INTO items(cat_id,name_en,name_ar,desc_en,desc_ar,price,price2,sort) VALUES(?,?,?,?,?,?,?,?)').bind(id,i.name_en,i.name_ar,i.desc_en,i.desc_ar,i.price,i.price2,j)))}})().catch(e=>{ready=null;throw e});
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const sign=async(env,m,pwh)=>{const k=await crypto.subtle.importKey('raw',enc.encode('cz:'+env.ADMIN_PASSWORD+':'+(pwh||'')),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,enc.encode(m)))};
const eq=(a,b)=>{if(a.length!=b.length)return false;let r=0;for(let i=0;i<a.length;i++)r|=a.charCodeAt(i)^b.charCodeAt(i);return!r};
const pwh=D=>D.prepare("SELECT v FROM settings WHERE k='pw_hash'").first('v');
const pwOk=async(env,h,pw)=>h?eq(await sha(h.split(':')[0]+pw),h.split(':')[1]):eq(await sha('p'+pw),await sha('p'+env.ADMIN_PASSWORD));
const cookie=async(env,h)=>{const e=Date.now()+6048e5;return`cz=${e}.${await sign(env,''+e,h)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=604800`};
const authed=async(req,env,h)=>{const m=/(?:^|; )cz=(\d+)\.([0-9a-f]+)/.exec(req.headers.get('cookie')||'');return!!(m&&+m[1]>Date.now()&&eq(m[2],await sign(env,m[1],h)))};
async function menu(env,all){const D=env.DB,cs=(await D.prepare(`SELECT * FROM categories ${all?'':'WHERE visible=1'} ORDER BY sort,id`).all()).results,
 it=(await D.prepare(`SELECT * FROM items ${all?'':'WHERE available=1'} ORDER BY sort,id`).all()).results,st={};
 (await D.prepare("SELECT k,v FROM settings WHERE k!='pw_hash'").all()).results.forEach(r=>st[r.k]=r.v);
 return{settings:st,categories:cs.map(c=>({...c,items:it.filter(i=>i.cat_id==c.id)}))}}
const clean=(k,v)=>['price','price2','old_price'].includes(k)?(v===''||v==null?null:+v):['icon','small','show_desc','visible','available','cat_id'].includes(k)?+v:(typeof v=='string'?v.trim():v);
async function home(req,env,u){const res=await env.ASSETS.fetch(req);if(!res.ok)return res;let h=(await res.text()).replaceAll('__ORIGIN__',u.origin);
 try{await init(env);const d=await menu(env,0),S=d.settings,safe=x=>JSON.stringify(x).replace(/</g,'\\u003c'),
  ld={'@context':'https://schema.org','@type':'Restaurant',name:'Cuzina',servesCuisine:['Chicken','Pasta','Burgers'],image:u.origin+'/og.jpg',url:u.origin+'/',telephone:S.phone,sameAs:['https://www.instagram.com/'+S.instagram],...(S.address_en?{address:S.address_en}:{}),
   hasMenu:{'@type':'Menu',hasMenuSection:d.categories.filter(c=>c.items.length).map(c=>({'@type':'MenuSection',name:c.name_en,hasMenuItem:c.items.map(i=>({'@type':'MenuItem',name:i.name_en,description:i.desc_en||undefined,offers:{'@type':'Offer',price:i.price,priceCurrency:'EGP'}}))}))}};
  h=h.replace('<!--BOOT-->',`<script type="application/ld+json">${safe(ld)}</script><script>window.__M=${safe(d)}</script>`)}catch(e){}
 return new Response(h,{headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-cache'}})}
export default{async fetch(req,env){const u=new URL(req.url),p=u.pathname,M=req.method;
 if(p.startsWith('/img/')){try{await init(env);const o=await env.DB.prepare('SELECT type,data FROM images WHERE k=?').bind(decodeURIComponent(p.slice(5))).first();if(!o)return new Response('Not found',{status:404});const bin=atob(o.data),by=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)by[i]=bin.charCodeAt(i);return new Response(by,{headers:{'content-type':o.type||'image/webp','cache-control':'public,max-age=31536000,immutable'}})}catch(e){return new Response('Error',{status:500})}}
 if(p=='/sitemap.xml')return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>'+u.origin+'/</loc>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n',{headers:{'content-type':'application/xml;charset=utf-8','cache-control':'public,max-age=3600'}});
 if(p=='/robots.txt')return new Response('User-agent: *\nDisallow: /admin\nDisallow: /api/admin/\n\nSitemap: '+u.origin+'/sitemap.xml\n',{headers:{'content-type':'text/plain;charset=utf-8','cache-control':'public,max-age=3600'}});
 if(p=='/'||p=='/index.html')return home(req,env,u);
 if(!p.startsWith('/api/'))return env.ASSETS.fetch(req);
 try{
  if(!env.DB)return J({error:'D1 binding missing'},500);
  if(!env.ADMIN_PASSWORD)return J({error:'ADMIN_PASSWORD secret is not set'},500);
  await init(env);const D=env.DB;
  if(p=='/api/menu'&&M=='GET')return J(await menu(env,0),200,{'cache-control':'public,max-age=15'});
  const h=await pwh(D);
  if(p=='/api/login'&&M=='POST'){const b=await req.json().catch(()=>({})),ip=req.headers.get('cf-connecting-ip')||'x',now=Date.now(),a=await D.prepare('SELECT n,t FROM attempts WHERE ip=?').bind(ip).first();
   if(a&&a.n>=5&&now-a.t<9e5)return J({error:'محاولات كتير، جرّب بعد 15 دقيقة'},429);
   if(!await pwOk(env,h,b.password||'')){await D.prepare('INSERT INTO attempts(ip,n,t) VALUES(?,1,?) ON CONFLICT(ip) DO UPDATE SET n=CASE WHEN ?-t<9e5 THEN n+1 ELSE 1 END,t=?').bind(ip,now,now,now).run();await new Promise(r=>setTimeout(r,600));return J({error:'كلمة السر غلط'},401)}
   await D.prepare('DELETE FROM attempts WHERE ip=?').bind(ip).run();return J({ok:1},200,{'set-cookie':await cookie(env,h)})}
  if(p=='/api/logout')return J({ok:1},200,{'set-cookie':'cz=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0'});
  if(!p.startsWith('/api/admin/'))return J({error:'not found'},404);
  if(!await authed(req,env,h))return J({error:'unauthorized'},401);
  const[,,,t,id]=p.split('/'),del=k=>k&&D.prepare('DELETE FROM images WHERE k=?').bind(k).run();
  if(t=='me')return J({ok:1});
  if(t=='menu')return J(await menu(env,1));
  if(t=='upload'&&M=='POST'){const f=(await req.formData()).get('file');if(!f||!/^image\//.test(f.type)||f.size>1e6)return J({error:'image up to 1MB only'},400);
   const key=crypto.randomUUID()+'.webp',by=new Uint8Array(await f.arrayBuffer());let bin='';for(let i=0;i<by.length;i+=8192)bin+=String.fromCharCode(...by.subarray(i,i+8192));
   await D.prepare('INSERT INTO images(k,type,data) VALUES(?,?,?)').bind(key,f.type,btoa(bin)).run();return J({key})}
  if(t=='image'&&M=='DELETE'){if(!await D.prepare('SELECT 1 x FROM items WHERE image=?').bind(id).first())await del(id);return J({ok:1})}
  const b=['POST','PUT'].includes(M)?await req.json().catch(()=>({})):{};
  if(t=='settings'&&M=='PUT'){await D.batch(SET.filter(k=>k in b).map(k=>D.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k,String(b[k]).trim())));return J({ok:1})}
  if(t=='password'&&M=='PUT'){if(!await pwOk(env,h,b.current||''))return J({error:'كلمة السر الحالية غلط'},400);if(String(b.next||'').length<8)return J({error:'كلمة السر الجديدة 8 حروف على الأقل'},400);
   const salt=crypto.randomUUID(),nh=salt+':'+await sha(salt+b.next);await D.prepare("INSERT INTO settings(k,v) VALUES('pw_hash',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(nh).run();return J({ok:1},200,{'set-cookie':await cookie(env,nh)})}
  if(t=='bulkprice'&&M=='POST'){const f=1+(+b.pct||0)/100,st=+b.step||1,r=v=>v==null?null:Math.max(0,Math.round(v*f/st)*st);if(!(f>0))return J({error:'bad percent'},400);
   const rows=(await D.prepare(`SELECT id,price,price2,old_price FROM items ${b.cat&&b.cat!='all'?'WHERE cat_id='+(+b.cat):''}`).all()).results;
   await D.batch(rows.map(i=>D.prepare('UPDATE items SET price=?,price2=?,old_price=? WHERE id=?').bind(r(i.price),r(i.price2),r(i.old_price),i.id)));return J({n:rows.length})}
  if(t=='reorder'&&M=='POST'&&COLS[b.table]){await D.batch(b.ids.map((i,n)=>D.prepare(`UPDATE ${b.table} SET sort=? WHERE id=?`).bind(n,+i)));return J({ok:1})}
  if(!COLS[t])return J({error:'not found'},404);
  const cols=COLS[t].filter(k=>k in b);
  if(M=='POST'){if(!b.name_en||!b.name_ar)return J({error:'name required'},400);const mx=await D.prepare(`SELECT COALESCE(MAX(sort),-1)+1 s FROM ${t}`).first('s');
   const r=await D.prepare(`INSERT INTO ${t}(${cols.join()},sort) VALUES(${cols.map(()=>'?').join()},?)`).bind(...cols.map(k=>clean(k,b[k])),mx).run();return J({id:r.meta.last_row_id})}
  if(M=='PUT'&&cols.length){if(t=='items'&&'image'in b){const o=await D.prepare('SELECT image FROM items WHERE id=?').bind(id).first('image');if(o&&o!=b.image)await del(o)}
   await D.prepare(`UPDATE ${t} SET ${cols.map(k=>k+'=?').join()} WHERE id=?`).bind(...cols.map(k=>clean(k,b[k])),id).run();return J({ok:1})}
  if(M=='DELETE'){const imgs=t=='items'?[await D.prepare('SELECT image FROM items WHERE id=?').bind(id).first('image')]:(await D.prepare('SELECT image FROM items WHERE cat_id=?').bind(id).all()).results.map(r=>r.image);
   await D.batch(t=='items'?[D.prepare('DELETE FROM items WHERE id=?').bind(id)]:[D.prepare('DELETE FROM items WHERE cat_id=?').bind(id),D.prepare('DELETE FROM categories WHERE id=?').bind(id)]);await Promise.all(imgs.map(del));return J({ok:1})}
  return J({error:'bad request'},400)
 }catch(e){return J({error:String(e.message||e)},500)}}};
