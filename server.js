"use strict";
/* Backend DÔVV — Node.js ≥ 18, AUCUNE dépendance. API JSON + stockage dans un fichier (data/db.json).
   Sert aussi les deux sites en local s'ils sont trouvés (dossiers site-public et site-admin, ou dovv-site-public et dovv-site-admin à côté du backend, ou PUBLIC_DIR / ADMIN_DIR).
   Variables d'environnement : PORT, ADMIN_PIN, TOKEN_SECRET, ALLOWED_ORIGINS, DATA_FILE, SEED_DEMO (0 pour désactiver). */
const http=require("http"),fs=require("fs"),path=require("path"),crypto=require("crypto");
const PORT=+process.env.PORT||3000,ROOT=path.join(__dirname,"..");
let DATA=process.env.DATA_FILE||path.join(__dirname,"data","db.json");
try{fs.mkdirSync(path.dirname(DATA),{recursive:true});fs.accessSync(path.dirname(DATA),fs.constants.W_OK)}catch(e){const alt=path.join(require("os").tmpdir(),"dovv-db.json");
 console.warn(`⚠️  Impossible d'écrire dans ${DATA} (${e.code}). Repli sur ${alt} : les données seront PERDUES à chaque redémarrage. Sur Render : attachez un disque persistant (offre payante) ou retirez DATA_FILE.`);DATA=alt}
const PIN=String(process.env.ADMIN_PIN||"1234"),SECRET=process.env.TOKEN_SECRET||crypto.randomBytes(32).toString("hex");
const ORIGINS=(process.env.ALLOWED_ORIGINS||"*").split(",").map(s=>s.trim()),FEE=1500,FREE_FROM=50000,DAY=864e5;
const pick=(...c)=>c.find(d=>fs.existsSync(d))||c[0];
const PUB=process.env.PUBLIC_DIR||pick(path.join(ROOT,"site-public"),path.join(ROOT,"dovv-site-public")),ADM=process.env.ADMIN_DIR||pick(path.join(ROOT,"site-admin"),path.join(ROOT,"dovv-site-admin"));
if(PIN==="1234")console.warn("⚠️  ADMIN_PIN par défaut (1234) : définissez ADMIN_PIN avant toute mise en ligne.");
const seed=JSON.parse(fs.readFileSync(path.join(__dirname,"seed-catalog.json"),"utf8")),CATS=seed.cats;

/* ---------- Stockage ---------- */
function demoOrders(products){let s=42;const r=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 const O=[],now=Date.now();for(let d=29;d>=0;d--){const n=Math.floor(Math.pow(r(),1.4)*11);for(let k=0;k<n;k++){const L=[];
  for(let j=0,m=1+Math.floor(r()*3);j<m;j++){const p=products[Math.floor(r()*products.length)];L.push({id:p.id,n:p.n,q:1+Math.floor(r()*2),p:p.p})}
  const c=Math.floor(r()*28),st=r(),sub=L.reduce((a,l)=>a+l.p*l.q,0);O.push({ref:"DEMO-"+(100000+O.length),date:now-d*DAY-Math.floor(r()*36e6),name:"Client démo "+(c+1),phone:String(670000000+c),mode:"livraison",addr:"",lines:L,subtotal:sub,fee:0,total:sub,status:st<.6?"Livrée":st<.78?"En préparation":st<.9?"En livraison":"Annulée",demo:true})}}return O}
function fresh(){return{products:seed.products,orders:process.env.SEED_DEMO==="0"?[]:demoOrders(seed.products),applications:[],messages:[],expenses:[],
 jobs:[{id:"j1",t:"Conseiller(ère) client",c:"CDI",l:"Siège DÔVV",d:"Accueillir et accompagner les clients par téléphone, chat et WhatsApp.",r:"Sens du service, aisance à l’écrit et à l’oral."},
 {id:"j2",t:"Préparateur(trice) de commandes",c:"CDI",l:"Entrepôt",d:"Préparer les commandes et contrôler les produits avant expédition.",r:"Rigueur, esprit d’équipe."},
 {id:"j3",t:"Livreur / Livreuse",c:"CDD",l:"Zone de livraison",d:"Livrer les commandes à domicile dans les délais.",r:"Permis adapté, connaissance de la zone."},
 {id:"j4",t:"Responsable e-commerce",c:"CDI",l:"Siège DÔVV",d:"Piloter le catalogue en ligne, les promotions et les ventes.",r:"Expérience e-commerce, esprit d’analyse."}],
 settings:{whatsapp:"",email:"",tel:"",adresse:"Siège DÔVV — adresse à compléter",theme:"classique",themeMsg:"",themeFx:true},seq:1}}
let saveT;function flush(){try{fs.mkdirSync(path.dirname(DATA),{recursive:true});const t=DATA+".tmp";fs.writeFileSync(t,JSON.stringify(db));fs.renameSync(t,DATA)}catch(e){console.error("Erreur d'enregistrement des données :",e.message)}}
function save(){clearTimeout(saveT);saveT=setTimeout(flush,50)}
let db;try{db=JSON.parse(fs.readFileSync(DATA,"utf8"))}catch(e){db=fresh();save()}
for(const s of["SIGINT","SIGTERM"])process.on(s,()=>{clearTimeout(saveT);flush();process.exit(0)});

/* ---------- Utilitaires ---------- */
class HttpErr extends Error{constructor(s,m){super(m);this.s=s}}
const bad=m=>new HttpErr(400,m);
const str=(v,max,req=true,name="champ")=>{v=v==null?"":String(v).trim();if(req&&!v)throw bad("Champ obligatoire manquant : "+name);if(v.length>max)throw bad("Texte trop long : "+name);return v};
const num=(v,min,max,name)=>{v=Number(v);if(!Number.isFinite(v)||v<min||v>max)throw bad("Valeur invalide : "+name);return Math.round(v)};
const digits=s=>String(s||"").replace(/\D/g,"");
const sign=p=>{const b=Buffer.from(JSON.stringify(p)).toString("base64url");return b+"."+crypto.createHmac("sha256",SECRET).update(b).digest("base64url")};
function verify(t){try{const[b,s]=String(t).split("."),e=crypto.createHmac("sha256",SECRET).update(b).digest("base64url");
 if(s.length!==e.length||!crypto.timingSafeEqual(Buffer.from(s),Buffer.from(e)))return false;return JSON.parse(Buffer.from(b,"base64url")).exp>Date.now()}catch(e){return false}}
const hits=new Map();function limit(ip,key,max,win){const k=key+ip,n=Date.now(),h=(hits.get(k)||[]).filter(t=>n-t<win);if(h.length>=max)throw new HttpErr(429,"Trop de requêtes, réessayez plus tard.");h.push(n);hits.set(k,h)}
const nextId=()=>db.seq++;
const pub=p=>({id:p.id,n:p.n,cat:p.cat,sub:p.sub,brand:p.brand,p:p.p,old:p.old,u:p.u,tag:p.tag,pop:p.pop,kw:p.kw,specs:p.specs,rating:p.rating,stock:p.stock,img:p.img});
const catOk=(c,s)=>{const k=CATS.find(x=>x.id===c);if(!k)throw bad("Rayon inconnu");if(s&&!k.subs.includes(s))throw bad("Sous-rayon inconnu");return k};
function readBody(req){return new Promise((res,rej)=>{let n=0;const c=[];req.on("data",d=>{n+=d.length;if(n>2e6){rej(new HttpErr(413,"Requête trop volumineuse"));req.destroy()}else c.push(d)});req.on("end",()=>{try{res(c.length?JSON.parse(Buffer.concat(c)):{})}catch(e){rej(bad("JSON invalide"))}});req.on("error",rej)})}

/* ---------- Routes publiques ---------- */
const R=[];const route=(m,p,f,admin=false)=>R.push({m,re:new RegExp("^"+p.replace(/:(\w+)/g,"(?<$1>[^/]+)")+"$"),f,admin});
route("GET","/api/health",()=>({ok:true}));
route("GET","/api/products",()=>db.products.filter(p=>!p.hidden).map(pub));
route("GET","/api/settings",()=>db.settings);
route("GET","/api/jobs",()=>db.jobs);
route("POST","/api/orders",(c)=>{limit(c.ip,"ord",10,36e5);const b=c.body,name=str(b.name,80,true,"nom"),phone=digits(b.phone).slice(-9);if(phone.length<8)throw bad("Téléphone invalide");
 const mode=b.mode==="retrait"?"retrait":"livraison",addr=str(b.addr,200,mode==="livraison","adresse");if(!Array.isArray(b.lines)||!b.lines.length||b.lines.length>30)throw bad("Panier invalide");
 const L=[],need={};for(const l of b.lines){const p=db.products.find(x=>x.id===+l.id&&!x.hidden);if(!p)throw bad("Produit indisponible");const q=num(l.q,1,50,"quantité");need[p.id]=(need[p.id]||0)+q;
  if(need[p.id]>p.stock)throw bad("Stock insuffisant : "+p.n);L.push({id:p.id,n:p.n+(l.v?" ("+str(l.v,40,false)+")":""),q,p:p.p})}
 const sub=L.reduce((a,l)=>a+l.p*l.q,0),fee=mode==="retrait"||sub>=FREE_FROM?0:FEE;let ref;do ref="DOVV-"+(100000+crypto.randomInt(900000));while(db.orders.some(o=>o.ref===ref));
 for(const id in need)db.products.find(x=>x.id==id).stock-=need[id];
 const o={ref,date:Date.now(),name,phone,mode,addr:mode==="retrait"?str(b.addr,200,false):addr,lines:L,subtotal:sub,fee,total:sub+fee,status:"En préparation"};db.orders.unshift(o);save();return{ref:o.ref,total:o.total,fee,date:o.date}});
route("GET","/api/track",(c)=>{limit(c.ip,"trk",30,36e5);const ref=String(c.q.get("ref")||"").toUpperCase(),p4=digits(c.q.get("phone4")).slice(-4),o=db.orders.find(x=>x.ref===ref);
 if(!o||p4.length<4||!o.phone.endsWith(p4))throw new HttpErr(404,"Commande introuvable");return{ref:o.ref,status:o.status,mode:o.mode,total:o.total,date:o.date}});
route("POST","/api/applications",(c)=>{limit(c.ip,"app",5,36e5);const b=c.body;if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(b.email||"")))throw bad("E-mail invalide");
 const a={id:nextId(),date:Date.now(),job:str(b.job,120,true,"poste"),name:str(b.name,80,true,"nom"),phone:str(b.phone,30,true,"téléphone"),email:str(b.email,120),city:str(b.city,80,false),exp:str(b.exp,40,false),cv:str(b.cv,300,false),msg:str(b.msg,2000,false),status:"Nouvelle"};
 db.applications.unshift(a);save();return{ok:true}});
route("POST","/api/messages",(c)=>{limit(c.ip,"msg",10,36e5);const b=c.body,m={id:nextId(),date:Date.now(),name:str(b.name,80,true,"nom"),contact:str(b.contact,120,true,"contact"),topic:str(b.topic,80,false),text:str(b.text,3000,true,"message"),src:str(b.src,60,false),done:false};
 db.messages.unshift(m);save();return{ok:true}});

/* ---------- Routes administrateur ---------- */
route("POST","/api/admin/login",(c)=>{limit(c.ip,"login",8,9e5);const a=crypto.createHash("sha256").update(String(c.body.pin||"")).digest(),b=crypto.createHash("sha256").update(PIN).digest();
 if(!crypto.timingSafeEqual(a,b))throw new HttpErr(401,"Code incorrect");return{token:sign({exp:Date.now()+12*36e5})}});
route("GET","/api/admin/data",()=>({orders:db.orders.slice(0,3000),applications:db.applications,messages:db.messages,expenses:db.expenses,jobs:db.jobs,products:db.products,settings:db.settings,cats:CATS}),true);
route("PATCH","/api/admin/orders/:ref",(c)=>{const o=db.orders.find(x=>x.ref===c.p.ref);if(!o)throw new HttpErr(404,"Introuvable");const s=str(c.body.status,30);
 if(!["En préparation","En livraison","Livrée","Annulée"].includes(s))throw bad("Statut invalide");
 if(s==="Annulée"&&o.status!=="Annulée"&&!o.demo)o.lines.forEach(l=>{const p=db.products.find(x=>x.id===l.id);if(p)p.stock+=l.q});o.status=s;save();return o},true);
function prodFields(b,p,full){const o=full?{}:p;
 if(full||b.n!==undefined)o.n=str(b.n,120,true,"nom");if(full||b.cat!==undefined){o.cat=b.cat;o.sub=b.sub;catOk(b.cat,b.sub)}
 if(full||b.brand!==undefined)o.brand=str(b.brand,60,false)||"DÔVV";if(full||b.p!==undefined)o.p=num(b.p,1,1e9,"prix");if(full||b.old!==undefined)o.old=b.old?num(b.old,0,1e9,"ancien prix"):0;
 if(o.old&&o.old<=o.p)throw bad("L’ancien prix doit être supérieur au prix");if(full||b.stock!==undefined)o.stock=num(b.stock,0,1e6,"stock");
 if(full||b.u!==undefined)o.u=str(b.u,60,false)||"Unité";if(b.kw!==undefined||full)o.kw=str(b.kw,60,false)||o.n;if(b.specs!==undefined||full)o.specs=(Array.isArray(b.specs)?b.specs:[]).slice(0,30).map(s=>[str(s[0],60,true),str(s[1],200,true)]);
 if(b.img!==undefined){const i=String(b.img||"");if(i&&!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(i))throw bad("Image invalide");if(i.length>400000)throw bad("Image trop lourde");o.img=i}
 if(b.hidden!==undefined)o.hidden=!!b.hidden;return o}
route("POST","/api/admin/products",(c)=>{const o=prodFields(c.body,null,true);const p=Object.assign({id:Math.max(1000,...db.products.map(x=>x.id))+1,tag:"nouveau",pop:50,rating:"4,5",hidden:false,img:""},o);db.products.push(p);save();return p},true);
route("PATCH","/api/admin/products/:id",(c)=>{const p=db.products.find(x=>x.id===+c.p.id);if(!p)throw new HttpErr(404,"Introuvable");prodFields(c.body,p,false);save();return p},true);
route("DELETE","/api/admin/products/:id",(c)=>{const i=db.products.findIndex(x=>x.id===+c.p.id);if(i<0)throw new HttpErr(404,"Introuvable");if(db.products[i].id<1000)throw bad("Les produits de départ se masquent, ils ne se suppriment pas");db.products.splice(i,1);save();return{ok:true}},true);
route("POST","/api/admin/jobs",(c)=>{const b=c.body,j={id:"j"+nextId(),t:str(b.t,120,true,"intitulé"),c:str(b.c,30,false)||"CDI",l:str(b.l,100,false)||"À préciser",d:str(b.d,1500,false)||"À préciser",r:str(b.r,1500,false)||"À préciser"};db.jobs.unshift(j);save();return j},true);
route("DELETE","/api/admin/jobs/:id",(c)=>{db.jobs=db.jobs.filter(j=>j.id!==c.p.id);save();return{ok:true}},true);
route("PATCH","/api/admin/applications/:id",(c)=>{const a=db.applications.find(x=>x.id===+c.p.id);if(!a)throw new HttpErr(404,"Introuvable");const s=str(c.body.status,30);if(!["Nouvelle","Contactée","Retenue","Refusée"].includes(s))throw bad("Statut invalide");a.status=s;save();return a},true);
route("PATCH","/api/admin/messages/:id",(c)=>{const m=db.messages.find(x=>x.id===+c.p.id);if(!m)throw new HttpErr(404,"Introuvable");m.done=!!c.body.done;save();return m},true);
route("POST","/api/admin/expenses",(c)=>{const b=c.body,e={id:nextId(),label:str(b.label,120,true,"libellé"),amount:num(b.amount,1,1e10,"montant"),date:num(b.date||Date.now(),0,4e12,"date")};db.expenses.push(e);save();return e},true);
route("DELETE","/api/admin/expenses/:id",(c)=>{db.expenses=db.expenses.filter(e=>e.id!==+c.p.id);save();return{ok:true}},true);
route("PUT","/api/admin/settings",(c)=>{const b=c.body,s=db.settings;
 if(b.whatsapp!==undefined){s.whatsapp=digits(b.whatsapp);if(s.whatsapp&&(s.whatsapp.length<10||s.whatsapp.length>15))throw bad("Numéro WhatsApp invalide")}
 ["email","tel","adresse"].forEach(k=>{if(b[k]!==undefined)s[k]=str(b[k],200,false)});if(b.theme!==undefined)s.theme=str(b.theme,30);if(b.themeMsg!==undefined)s.themeMsg=str(b.themeMsg,90,false);if(b.themeFx!==undefined)s.themeFx=!!b.themeFx;save();return s},true);

/* ---------- Serveur ---------- */
const MIME={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".txt":"text/plain; charset=utf-8",".xml":"application/xml",".md":"text/plain; charset=utf-8"};
function serveStatic(res,dir,rel){let f=path.normalize(path.join(dir,rel));if(!f.startsWith(dir+path.sep)&&f!==dir)return false;
 try{if(fs.statSync(f).isDirectory())f=path.join(f,"index.html");const b=fs.readFileSync(f);res.writeHead(200,{"Content-Type":MIME[path.extname(f)]||"application/octet-stream","X-Content-Type-Options":"nosniff","Cache-Control":"no-cache"});res.end(b);return true}catch(e){return false}}
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,"http://x"),ip=req.socket.remoteAddress||"",origin=req.headers.origin;
 const cors={"Access-Control-Allow-Methods":"GET,POST,PUT,PATCH,DELETE,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Vary":"Origin"};
 if(origin&&(ORIGINS.includes("*")||ORIGINS.includes(origin)))cors["Access-Control-Allow-Origin"]=ORIGINS.includes("*")?"*":origin;
 const send=(s,o)=>{res.writeHead(s,Object.assign({"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"},cors));res.end(JSON.stringify(o))};
 if(req.method==="OPTIONS"){res.writeHead(204,cors);return res.end()}
 if(u.pathname.startsWith("/api/")){
  try{const r=R.find(x=>x.m===req.method&&x.re.test(u.pathname));if(!r)return send(404,{error:"Route inconnue"});
   if(r.admin&&!verify((req.headers.authorization||"").replace(/^Bearer /,"")))return send(401,{error:"Authentification requise"});
   const body=["POST","PUT","PATCH"].includes(req.method)?await readBody(req):{};
   send(200,await r.f({ip,body,q:u.searchParams,p:u.pathname.match(r.re).groups||{}}))}
  catch(e){if(e instanceof HttpErr)send(e.s,{error:e.message});else{console.error(e);send(500,{error:"Erreur serveur"})}}return}
 if(req.method!=="GET"&&req.method!=="HEAD"){res.writeHead(405);return res.end()}
 const rel=decodeURIComponent(u.pathname);
 if(rel==="/admin"){res.writeHead(301,{Location:"/admin/"});return res.end()}
 if(rel.startsWith("/admin/")&&serveStatic(res,ADM,rel.slice(7)||"."))return;
 if(!rel.startsWith("/admin/")&&serveStatic(res,PUB,rel==="/"?".":rel.slice(1)))return;
 const nf=path.join(PUB,"404.html");res.writeHead(404,{"Content-Type":"text/html; charset=utf-8"});res.end(fs.existsSync(nf)?fs.readFileSync(nf):"Introuvable")});
server.listen(PORT,"0.0.0.0",()=>console.log(`DÔVV backend prêt sur le port ${PORT} — données : ${DATA}`));
