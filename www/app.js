const MAX=50, $=id=>document.getElementById(id);
let pages=[]; // {id,blob,url,status}
let uid=0, busy=false;
const grid=$('grid');

/* ---------- ثبت تصاویر ---------- */
async function addFiles(files){
  for(const f of files){
    if(pages.length>=MAX){alert('حداکثر ۵۰ صفحه');break;}
    const p={id:++uid,blob:f,url:URL.createObjectURL(f),status:'',rot:0};
    pages.push(p);
  }
  render();
}
$('cam').onchange=e=>{addFiles([...e.target.files]);e.target.value='';};
$('gal').onchange=e=>{addFiles([...e.target.files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true})));e.target.value='';};
$('clear').onclick=()=>{if(pages.length&&confirm('همه صفحات پاک شود؟')){pages.forEach(p=>URL.revokeObjectURL(p.url));pages=[];render();}};

function render(){
  grid.innerHTML='';
  pages.forEach((p,i)=>{
    const d=document.createElement('div');d.className='th';
    d.innerHTML=`<span class="n">${i+1}</span>${p.status?`<span class="st">${p.status}</span>`:''}<img src="${p.url}" style="transform:rotate(${p.rot}deg)"><div class="ac"><button data-a="l">▶</button><button data-a="r">⟳</button><button data-a="x">✕</button><button data-a="p">◀</button></div>`;
    d.querySelector('[data-a=l]').onclick=()=>move(i,-1);
    d.querySelector('[data-a=p]').onclick=()=>move(i,1);
    d.querySelector('[data-a=r]').onclick=()=>{p.rot=(p.rot+90)%360;render();};
    d.querySelector('[data-a=x]').onclick=()=>{URL.revokeObjectURL(p.url);pages.splice(i,1);render();};
    grid.appendChild(d);
  });
  $('count').textContent=`${pages.length.toLocaleString('fa')} / ۵۰ صفحه`;
  $('go').disabled=!pages.length||busy;
}
function move(i,dir){const j=i+dir;if(j<0||j>=pages.length)return;[pages[i],pages[j]]=[pages[j],pages[i]];render();}

/* ---------- بهبود تصویر ---------- */
async function loadBitmap(blob){
  try{return await createImageBitmap(blob,{imageOrientation:'from-image'});}
  catch{return await createImageBitmap(blob);}
}
async function enhance(p,mode,cfg={}){
  const bmp=await loadBitmap(p.blob);
  const LONG=cfg.long||3000, MINLONG=cfg.minlong||3000;
  let s=LONG/Math.max(bmp.width,bmp.height);           // مقیاس هدف: بزرگ‌نمایی تصاویر کوچک، کاهش تصاویر بزرگ
  if(bmp.width*s<MINLONG&&bmp.height*s<MINLONG)s=MINLONG/Math.max(bmp.width,bmp.height);
  s=Math.min(s,cfg.maxup||3);
  const w=Math.round(bmp.width*s),h=Math.round(bmp.height*s),rot=p.rot%180!==0;
  let cv=document.createElement('canvas');cv.width=rot?h:w;cv.height=rot?w:h;
  let ctx=cv.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);
  ctx.translate(cv.width/2,cv.height/2);ctx.rotate(p.rot*Math.PI/180);ctx.imageSmoothingQuality='high';ctx.drawImage(bmp,-w/2,-h/2,w,h);bmp.close&&bmp.close();
  let W=cv.width,H=cv.height,img=ctx.getImageData(0,0,W,H),d=img.data,N=W*H,g=new Uint8Array(N);
  for(let i=0,j=0;i<N;i++,j+=4)g[i]=(d[j]*299+d[j+1]*587+d[j+2]*114)/1000|0;
  // ۱) تخت‌سازی روشنایی (حذف سایه) با میانگین محلی از تصویر انتگرالی
  let out=flatten(g,W,H,mode==='bw');
  put(ctx,img,out,N);
  // ۲) تشخیص و اصلاح کجی صفحه
  if(cfg.deskew!==false){
    const ang=detectSkew(out,W,H);
    if(Math.abs(ang)>0.15){
      const c2=document.createElement('canvas');c2.width=W;c2.height=H;const x2=c2.getContext('2d',{willReadFrequently:true});
      x2.fillStyle='#fff';x2.fillRect(0,0,W,H);x2.translate(W/2,H/2);x2.rotate(-ang*Math.PI/180);x2.imageSmoothingQuality='high';x2.drawImage(cv,-W/2,-H/2);
      cv=c2;ctx=x2;ctx.setTransform(1,0,0,1,0,0);img=ctx.getImageData(0,0,W,H);d=img.data;out=new Uint8Array(N);
      for(let i=0,j=0;i<N;i++,j+=4)out[i]=d[j];
    }
    cv.skew=ang;
  }
  // ۳) حذف خطوط جدول
  if(cfg.lines!==false&&mode!=='gray')removeLines(out,W,H,mode==='auto'?90:110);
  put(ctx,img,out,N);
  // ۴) حاشیهٔ سفید (موتور OCR کنار صفحه را بهتر می‌خواند)
  const pad=40,c3=document.createElement('canvas');c3.width=W+2*pad;c3.height=H+2*pad;const x3=c3.getContext('2d');
  x3.fillStyle='#fff';x3.fillRect(0,0,c3.width,c3.height);x3.drawImage(cv,pad,pad);
  return c3;
}
function put(ctx,img,out,N){const d=img.data;for(let i=0,j=0;i<N;i++,j+=4){d[j]=d[j+1]=d[j+2]=out[i];d[j+3]=255;}ctx.putImageData(img,0,0);}
function flatten(g,W,H,hard){
  const N=W*H,hist=new Uint32Array(256);for(let i=0;i<N;i+=3)hist[g[i]]++;
  const tot=Math.ceil(N/3);let acc=0,lo=0,hi=255;
  for(let v=0;v<256;v++){acc+=hist[v];if(acc>tot*.01){lo=v;break;}}acc=0;
  for(let v=255;v>=0;v--){acc+=hist[v];if(acc>tot*.01){hi=v;break;}}
  const k=255/Math.max(40,hi-lo),n=new Uint8Array(N);
  for(let i=0;i<N;i++){const v=(g[i]-lo)*k;n[i]=v<0?0:v>255?255:v;}
  const r=Math.max(20,(Math.min(W,H)/9)|0),I=new Uint32Array((W+1)*(H+1));
  for(let y=0;y<H;y++){let row=0;for(let x=0;x<W;x++){row+=n[y*W+x];I[(y+1)*(W+1)+x+1]=I[y*(W+1)+x+1]+row;}}
  const out=new Uint8Array(N);
  for(let y=0;y<H;y++){const y0=Math.max(0,y-r),y1=Math.min(H,y+r+1);
    for(let x=0;x<W;x++){const x0=Math.max(0,x-r),x1=Math.min(W,x+r+1);
      const m=(I[y1*(W+1)+x1]-I[y0*(W+1)+x1]-I[y1*(W+1)+x0]+I[y0*(W+1)+x0])/((x1-x0)*(y1-y0)),v=n[y*W+x];
      if(hard)out[y*W+x]=v<m-10?0:255;else{const q=v/Math.max(m,40)*232;out[y*W+x]=q>255?255:q|0;}}}
  return out;
}
// تشخیص کجی با پروفایل افقی: در زاویهٔ درست، ردیف‌های متن «تیزتر» می‌شوند
function detectSkew(out,W,H){
  const sc=Math.min(1,900/Math.max(W,H)),w=Math.max(1,W*sc|0),h=Math.max(1,H*sc|0);
  const sm=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)sm[y*w+x]=out[((y/sc)|0)*W+((x/sc)|0)]<140?1:0;
  const pts=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(sm[y*w+x])pts.push(x,y);
  const cx=w/2,cy=h/2,step=Math.max(1,(pts.length/2/60000)|0);
  const score=a=>{const t=a*Math.PI/180,c=Math.cos(t),sn=Math.sin(t),B=new Float64Array(h*2+4);
    for(let i=0;i<pts.length;i+=2*step){const y=Math.round((pts[i+1]-cy)*c-(pts[i]-cx)*sn+cy+h/2);if(y>=0&&y<B.length)B[y]++;}
    let s=0;for(let i=1;i<B.length;i++){const dd=B[i]-B[i-1];s+=dd*dd;}return s;};
  let best=0,bs=-1;for(let a=-5;a<=5.001;a+=0.5){const v=score(a);if(v>bs){bs=v;best=a;}}
  let b2=best;bs=-1;for(let a=best-0.5;a<=best+0.5001;a+=0.1){const v=score(a);if(v>bs){bs=v;b2=a;}}
  return b2;
}
function removeLines(out,W,H,th){
  th=150;const dark=v=>v<th,hx=(W*.22)|0,vy=(H*.06)|0,m=Math.max(2,(W/700)|0),mark=new Uint8Array(W*H);
  for(let y=0;y<H;y++){let x=0;while(x<W){if(dark(out[y*W+x])){let e=x;while(e<W&&dark(out[y*W+e]))e++;if(e-x>hx)for(let k=x;k<e;k++)mark[y*W+k]=1;x=e;}else x++;}}
  for(let x=0;x<W;x++){let y=0;while(y<H){if(dark(out[y*W+x])){let e=y;while(e<H&&dark(out[e*W+x]))e++;if(e-y>vy)for(let k=y;k<e;k++)mark[k*W+x]=1;y=e;}else y++;}}
  // پاک‌کردن خط و حاشیهٔ کم‌رنگ دو طرفش (m پیکسل)
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(mark[y*W+x]){
    for(let dy=-m;dy<=m;dy++){const yy=y+dy;if(yy<0||yy>=H)continue;for(let dx=-m;dx<=m;dx++){const xx=x+dx;if(xx>=0&&xx<W)out[yy*W+xx]=255;}}}
}

/* ---------- جداسازی خط‌ها (برای اینکه هیچ خطی از دست نرود) ---------- */
function segmentLines(cv){
  const W=cv.width,H=cv.height,ctx=cv.getContext('2d',{willReadFrequently:true}),d=ctx.getImageData(0,0,W,H).data;
  const rows=new Uint32Array(H);
  for(let y=0;y<H;y++){let c=0;for(let x=0,i=y*W*4;x<W;x++,i+=4)if(d[i]<150)c++;rows[y]=c;}
  const sorted=[...rows].filter(v=>v>0).sort((a,b)=>a-b),noise=Math.max(2,(sorted[(sorted.length*.1)|0]||0)*.6|0);
  let bands=[],y=0;
  while(y<H){if(rows[y]>noise){let e=y;while(e<H&&rows[e]>noise)e++;bands.push([y,e]);y=e;}else y++;}
  bands=bands.filter(b=>b[1]-b[0]>=6);
  if(!bands.length)return [];
  const hs=bands.map(b=>b[1]-b[0]).sort((a,b)=>a-b),mh=hs[hs.length>>1];
  // ادغام نقطه‌ها و اعراب‌هایی که با بدنهٔ خط فاصله دارند
  const merged=[bands[0].slice()];
  for(let i=1;i<bands.length;i++){const L=merged[merged.length-1],b=bands[i];
    const gap=b[0]-L[1],small=(b[1]-b[0])<mh*.55||(L[1]-L[0])<mh*.55;
    if(gap<mh*(small?.45:.12))L[1]=b[1];else merged.push(b.slice());}
  return merged.filter(b=>b[1]-b[0]>=mh*.4).map(([a,b])=>{
    const pad=Math.round(mh*.35),y0=Math.max(0,a-pad),y1=Math.min(H,b+pad);
    const c=document.createElement('canvas');c.width=W;c.height=y1-y0;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,c.height);x.drawImage(cv,0,y0,W,y1-y0,0,0,W,y1-y0);c.y0=a;c.y1=b;c.mh=mh;return c;});
}

/* ---------- OCR ---------- */
const LANGDIR='lang_best';
// Gradle expands .gz language assets on Android; hosted PWA continues to use gzip.
const NATIVE_ANDROID=location.hostname==='localhost'||!!(window.Capacitor&&window.Capacitor.isNativePlatform?.());
const MODEL_GZIP=!NATIVE_ANDROID;
let pool=null,poolKey='';
async function makeSched(lang,n,dir){
  const S=Tesseract.createScheduler();
  const ws=await Promise.all(Array.from({length:n},()=>Tesseract.createWorker(lang,1,{
    workerPath:'lib/worker.min.js',corePath:'core/',langPath:dir,gzip:MODEL_GZIP,workerBlobURL:false,cacheMethod:'none',logger:()=>{}})));
  for(const w of ws){await w.setParameters({preserve_interword_spaces:'1',tessedit_pageseg_mode:'7'});S.addWorker(w);}
  return S;
}
async function getPool(lang,n){
  const key=lang+n;if(pool&&poolKey===key)return pool;
  if(pool){await pool.main.terminate();if(pool.lat)await pool.lat.terminate();}
  pool={main:await makeSched(lang,n,LANGDIR),lat:lang==='eng'?null:await makeSched('eng',1,'lang')};poolKey=key;return pool;
}
const ORDER=[0.8,0.6,1.0], GOOD=93;
function scaled(c,f){const c2=document.createElement('canvas');c2.width=Math.round(c.width*f);c2.height=Math.round(c.height*f);const x=c2.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(c,0,0,c2.width,c2.height);return c2;}
function words(r){const o=[];for(const b of(r.data.blocks||[]))for(const p of(b.paragraphs||[]))for(const l of(p.lines||[]))for(const w of(l.words||[]))o.push(w);return o;}
const hasLatin=t=>/[A-Za-z]{3,}/.test(t);
// یک خط را در چند اندازه می‌خواند و خوانشِ مطمئن‌تر را برمی‌گزیند
async function recognizeLine(P,c){
  let best=null;
  for(const f of ORDER){const r=await P.main.addJob('recognize',scaled(c,f),{},{blocks:true,text:true});
    if(!best||r.data.confidence>best.data.confidence)best=r;if(best.data.confidence>=GOOD)break;}
  if(P.lat&&best.data.confidence<80){const r=await P.lat.addJob('recognize',scaled(c,.8),{},{blocks:true,text:true});
    if(r.data.confidence>best.data.confidence+8&&hasLatin(r.data.text))best=r;}
  return best;
}
function lineString(r,c,useTables,mark){
  const ws=words(r).filter(w=>w.text.trim());if(!ws.length)return '';
  let s='';
  for(let i=0;i<ws.length;i++){
    const w=ws[i];let t=w.text;
    if(mark&&((/[0-9۰-۹٠-٩]/.test(t)&&w.confidence<88)||w.confidence<55))t+='⟦؟⟧';
    if(i){const a=ws[i-1].bbox,b=w.bbox,gap=Math.max(b.x0-a.x1,a.x0-b.x1);
      s+=(useTables&&gap>(c.height*.9)*2.0?'  |  ':' ');}
    s+=t;}
  return s;
}
// اصلاح ایرادهای رایج OCR فارسی
const NONJ='آادذرزژو';
function fixText(t){
  t=t.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/ە/g,'ه');
  t=t.replace(/\u0640/g,'');
  t=t.replace(new RegExp('([^\\s'+'\\u200c'+'][^\\s\\u200c]*['+NONJ+'])(می\\u200c)','g'),'$1 $2');   // دادهمی‌شود، صادرمی‌گردد
  t=t.replace(/([^\s\u200c]{2,}ه)(است)(?=$|[\s.،؛:!؟)])/gm,'$1 $2');   // خواندهاست، نمودهاست
  t=t.replace(/(\S)\u200c{2,}/g,'$1\u200c').replace(/ {3,}(?!\|)/g,'  ');
  t=t.replace(/([۰-۹])\s*\/\s*([۰-۹])/g,'$1/$2').replace(/([۰-۹])\s*\/\s*([۰-۹])/g,'$1/$2');
  return t.replace(/[ \t]+$/gm,'');
}
async function ocrPage(P,p,mode,useTables,mark){
  const cv=await enhance(p,mode);const lines=segmentLines(cv);const out=[];let prev=null;
  const rs=await Promise.all(lines.map(c=>recognizeLine(P,c)));
  lines.forEach((c,i)=>{const t=lineString(rs[i],c,useTables,mark);if(!t)return;
    if(prev&&(c.y0-prev.y1)>c.mh*1.1)out.push('');out.push(t);prev=c;});
  return fixText(out.join('\n'));
}

/* ---------- OCR ابری گوگل (Cloud Vision) ---------- */
const KEY=()=>sessionStorage.getItem('gkey')||'';
localStorage.removeItem('gkey'); // remove keys saved by older builds
async function cloudImage(p){
  const bmp=await loadBitmap(p.blob),L=2800,sc=Math.min(1,L/Math.max(bmp.width,bmp.height));
  const w=Math.round(bmp.width*sc),h=Math.round(bmp.height*sc),rot=p.rot%180!==0,c=document.createElement('canvas');
  c.width=rot?h:w;c.height=rot?w:h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
  x.translate(c.width/2,c.height/2);x.rotate(p.rot*Math.PI/180);x.drawImage(bmp,-w/2,-h/2,w,h);
  bmp.close&&bmp.close();
  return new Promise((resolve,reject)=>c.toBlob(b=>{
    if(!b){reject(new Error('آماده‌سازی تصویر برای OCR ابری ناموفق بود'));return;}
    const f=new FileReader();f.onerror=()=>reject(new Error('خواندن تصویر ناموفق بود'));
    f.onload=()=>resolve(f.result.split(',')[1]);f.readAsDataURL(b);
  },'image/jpeg',.9));
}
async function cloudOcr(p,key){
  const content=await cloudImage(p);
  const res=await fetch('https://vision.googleapis.com/v1/images:annotate?key='+encodeURIComponent(key),{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({requests:[{image:{content},features:[{type:'DOCUMENT_TEXT_DETECTION'}],imageContext:{languageHints:['fa','ar','en']}}]})});
  const j=await res.json();
  if(!res.ok)throw new Error(j.error&&j.error.message||('HTTP '+res.status));
  const r=j.responses&&j.responses[0];if(r&&r.error)throw new Error(r.error.message);
  const text=fixText((r&&r.fullTextAnnotation&&r.fullTextAnnotation.text||'').trim());
  if(!text)throw new Error('متنی از تصویر دریافت نشد');
  return text;
}
async function ocrAuto(P,p,mode,tb,mk,eng,key){
  const online=navigator.onLine&&!!key;
  if(eng!=='offline'&&online){
    try{const t=await cloudOcr(p,key);p.via='☁';return t;}
    catch(e){console.warn('cloud failed',e);p.via='';if(eng==='online')throw e;lastCloudErr=e.message;}
  }else if(eng==='online')throw new Error(key?'اینترنت قطع است':'کلید گوگل وارد نشده');
  p.via='📴';return ocrPage(P,p,mode,tb,mk);
}
let lastCloudErr='';
let results=[];
$('go').onclick=async()=>{
  if(busy||!pages.length)return;
  const selectedEngine=$('engine').value;
  if(selectedEngine==='online'&&(!navigator.onLine||!KEY())){
    $('status').textContent=navigator.onLine?'برای OCR آنلاین، کلید Cloud Vision را وارد کنید.':'برای OCR آنلاین به اینترنت نیاز است.';
    return;
  }
  if(selectedEngine!=='offline'&&navigator.onLine&&KEY()){
    const ok=confirm('حریم خصوصی و هزینه: تصویر هر صفحه برای OCR به Google Cloud Vision ارسال می‌شود و ممکن است هزینهٔ API داشته باشد. فقط اگر مجاز به ارسال این پرونده هستید و کلید API را محدود کرده‌اید ادامه دهید. موافقید؟');
    if(!ok){
      if(selectedEngine==='online'){$('status').textContent='ارسال آنلاین لغو شد؛ هیچ تصویری ارسال نشد.';return;}
      $('engine').value='offline';localStorage.setItem('engine','offline');
      $('status').textContent='ارسال ابری لغو شد؛ این اجرا فقط آفلاین انجام می‌شود.';
    }
  }
  const runEngine=$('engine').value,runKey=KEY();
  busy=true;$('go').disabled=true;
  const t0=performance.now(),lang=$('lang').value,mode=$('enh').value,tb=$('tables').checked,mk=$('mark').checked;
  const n=Math.max(2,Math.min(4,(navigator.hardwareConcurrency||4)-1));
  $('status').textContent='بارگذاری موتور OCR…';
  try{
    const needOff=runEngine!=='online';const P=needOff?await getPool(lang,n):null;let done=0;results=new Array(pages.length);const total=pages.length;
    let next=0;
    const worker=async()=>{ // صفحه‌ها یکی‌یکی (ترتیب) ولی خط‌هایشان موازی
      while(next<total){const i=next++,p=pages[i];
        try{p.status='…';render();results[i]=await ocrAuto(P,p,mode,tb,mk,runEngine,runKey);p.status=(p.via||'')+'✓';}
        catch(e){console.error(e);results[i]='[خطا در این صفحه: '+e.message+']';p.status='✗';}
        done++;$('bar').style.width=(done/total*100)+'%';
        $('status').textContent=`${done.toLocaleString('fa')} از ${total.toLocaleString('fa')} صفحه`;assemble();render();}
    };
    await Promise.all([worker(),worker()]);
    $('status').textContent=`پایان در ${((performance.now()-t0)/1000).toFixed(0)} ثانیه`+(lastCloudErr?` — خطای OCR ابری (آفلاین جایگزین شد): ${lastCloudErr}`:'');lastCloudErr='';
  }catch(e){console.error(e);$('status').textContent='خطا: '+e.message;}
  busy=false;render();
};
function assemble(){
  const mark=$('pg').checked;
  $('out').value=results.map((t,i)=>t==null?'':(mark?`===== صفحه ${i+1} =====\n`:'')+t).filter(Boolean).join('\n\n');
}
$('pg').onchange=assemble;

/* ---------- خروجی ---------- */
const P=$('prompt');P.value=localStorage.getItem('prompt')||'';P.oninput=()=>localStorage.setItem('prompt',P.value);
async function copy(t,msg){
  try{await navigator.clipboard.writeText(t);}catch{const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();document.execCommand('copy');a.remove();}
  const s=$('status');s.textContent=msg;
}
$('copyAll').onclick=()=>copy((P.value.trim()?P.value.trim()+'\n\n---\n\n':'')+$('out').value,'کپی شد (پرامپت + متن)');
$('copyTxt').onclick=()=>copy($('out').value,'متن کپی شد');
$('dl').onclick=()=>{const b=new Blob(['\ufeff'+$('out').value],{type:'text/plain;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='case-text.txt';a.click();};

const gk=$('gkey');gk.value=KEY();gk.onchange=()=>{sessionStorage.setItem('gkey',gk.value.trim());};
$('engine').value=localStorage.getItem('engine')||'offline';$('engine').onchange=()=>localStorage.setItem('engine',$('engine').value);
/* ---------- آفلاین ---------- */
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
const net=()=>$('net').textContent=navigator.onLine?'آنلاین (OCR آفلاین است)':'آفلاین';net();addEventListener('online',net);addEventListener('offline',net);
render();
