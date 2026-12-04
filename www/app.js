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
async function enhance(p,mode){
  const bmp=await loadBitmap(p.blob);
  const LONG=2400; let s=Math.min(1,LONG/Math.max(bmp.width,bmp.height));
  if(s<1||Math.max(bmp.width,bmp.height)<1400) s=Math.min(2,LONG/Math.max(bmp.width,bmp.height)); // بزرگ‌نمایی ملایم تصاویر کوچک
  let w=Math.round(bmp.width*s),h=Math.round(bmp.height*s);
  const rot=p.rot%180!==0; const cv=document.createElement('canvas');
  cv.width=rot?h:w;cv.height=rot?w:h;const ctx=cv.getContext('2d',{willReadFrequently:true});
  ctx.translate(cv.width/2,cv.height/2);ctx.rotate(p.rot*Math.PI/180);ctx.drawImage(bmp,-w/2,-h/2,w,h);bmp.close&&bmp.close();
  const W=cv.width,H=cv.height,img=ctx.getImageData(0,0,W,H),d=img.data,N=W*H,g=new Uint8Array(N);
  for(let i=0,j=0;i<N;i++,j+=4)g[i]=(d[j]*299+d[j+1]*587+d[j+2]*114)/1000|0;
  // کشش هیستوگرام (۱٪ تا ۹۹٪)
  const hist=new Uint32Array(256);for(let i=0;i<N;i+=3)hist[g[i]]++;
  const tot=Math.ceil(N/3);let acc=0,lo=0,hi=255;
  for(let v=0;v<256;v++){acc+=hist[v];if(acc>tot*.01){lo=v;break;}}acc=0;
  for(let v=255;v>=0;v--){acc+=hist[v];if(acc>tot*.01){hi=v;break;}}
  const k=255/Math.max(40,hi-lo);
  for(let i=0;i<N;i++){const v=(g[i]-lo)*k;g[i]=v<0?0:v>255?255:v;}
  let out=g;
  if(mode==='bw'||mode==='auto'){
    // آستانهٔ تطبیقی با تصویر انتگرالی: سایه و روشنایی ناهمگون را حذف می‌کند
    const r=Math.max(20,(Math.min(W,H)/9)|0), C=mode==='bw'?10:7;
    const I=new Uint32Array((W+1)*(H+1));
    for(let y=0;y<H;y++){let row=0;for(let x=0;x<W;x++){row+=g[y*W+x];I[(y+1)*(W+1)+x+1]=I[y*(W+1)+x+1]+row;}}
    out=new Uint8Array(N);
    for(let y=0;y<H;y++){const y0=Math.max(0,y-r),y1=Math.min(H,y+r+1);
      for(let x=0;x<W;x++){const x0=Math.max(0,x-r),x1=Math.min(W,x+r+1);
        const sum=I[y1*(W+1)+x1]-I[y0*(W+1)+x1]-I[y1*(W+1)+x0]+I[y0*(W+1)+x0];
        const m=sum/((x1-x0)*(y1-y0));const v=g[y*W+x];
        if(mode==='auto'){const q=v/Math.max(m,40)*232;out[y*W+x]=q>255?255:q|0;}else out[y*W+x]=v<m-C?0:255;}}
  }
  if(mode!=='gray'){ // حذف خطوط جدول (افقی/عمودی بلند) تا متن داخل خانه‌ها خوانده شود
    const dark=v=>v<(mode==='auto'?90:110), hx=(W*.05)|0, vy=(H*.035)|0;
    for(let y=0;y<H;y++){let x=0;while(x<W){if(dark(out[y*W+x])){let e=x;while(e<W&&dark(out[y*W+e]))e++;if(e-x>hx)for(let k=x;k<e;k++)out[y*W+k]=255;x=e;}else x++;}}
    for(let x=0;x<W;x++){let y=0;while(y<H){if(dark(out[y*W+x])){let e=y;while(e<H&&dark(out[e*W+x]))e++;if(e-y>vy)for(let k=y;k<e;k++)out[k*W+x]=255;y=e;}else y++;}}
  }
  for(let i=0,j=0;i<N;i++,j+=4){d[j]=d[j+1]=d[j+2]=out[i];d[j+3]=255;}
  ctx.putImageData(img,0,0);
  return cv;
}

/* ---------- OCR ---------- */
let sched=null,schedLang='';
async function getScheduler(lang,n){
  if(sched&&schedLang===lang)return sched;
  if(sched)await sched.terminate();
    sched=Tesseract.createScheduler();schedLang=lang;
    const simd=await detectSIMD();
    const ws=await Promise.all(Array.from({length:n},()=>Tesseract.createWorker(lang,1,{
      workerPath:'lib/worker.min.js',corePath:'core/',langPath:'lang',gzip:false,workerBlobURL:false,
      cacheMethod:'none',logger:()=>{}})));
  for(const w of ws){await w.setParameters({preserve_interword_spaces:'1',tessedit_pageseg_mode:'3'});sched.addWorker(w);}
  return sched;
}
async function detectSIMD(){try{return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]));}catch{return false;}}

function lineToText(line,useTables){
  const words=(line.words||[]).filter(w=>w.text.trim());
  if(!useTables||words.length<2)return line.text.trim();
  const hs=words.map(w=>w.bbox.y1-w.bbox.y0).sort((a,b)=>a-b),mh=hs[hs.length>>1]||20;
  let s=words[0].text;
  for(let i=1;i<words.length;i++){
    const a=words[i-1].bbox,b=words[i].bbox;
    const gap=Math.max(b.x0-a.x1,a.x0-b.x1);
    s+=(gap>mh*2.2?'  |  ':' ')+words[i].text;
  }
  return s;
}
function pageText(res,useTables){
  const blocks=res.data.blocks||[];const out=[];
  for(const b of blocks)for(const para of(b.paragraphs||[])){
    const ls=(para.lines||[]).map(l=>lineToText(l,useTables)).filter(Boolean);
    if(ls.length)out.push(ls.join('\n'));
  }
  return out.length?out.join('\n\n'):res.data.text.trim();
}

let results=[];
$('go').onclick=async()=>{
  if(busy||!pages.length)return;busy=true;$('go').disabled=true;
  const t0=performance.now(),lang=$('lang').value,mode=$('enh').value,tb=$('tables').checked;
  const n=Math.max(1,Math.min(3,(navigator.hardwareConcurrency||4)>>1));
  $('status').textContent='بارگذاری موتور OCR…';
  try{
    const S=await getScheduler(lang,n);let done=0;results=new Array(pages.length);
    const total=pages.length;
    // پیش‌پردازش و OCR هم‌زمان (pipeline)
    await Promise.all(pages.map(async(p,i)=>{
      try{
        p.status='…';render();
        const cv=await enhance(p,mode);
        const r=await S.addJob('recognize',cv,{},{blocks:true,text:true});
        results[i]=pageText(r,tb);p.status='✓';
      }catch(e){console.error(e);results[i]='[خطا در این صفحه]';p.status='✗';}
      done++;$('bar').style.width=(done/total*100)+'%';
      $('status').textContent=`${done.toLocaleString('fa')} از ${total.toLocaleString('fa')} صفحه`;
      assemble();render();
    }));
    $('status').textContent=`پایان در ${((performance.now()-t0)/1000).toFixed(0)} ثانیه`;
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

/* ---------- آفلاین ---------- */
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
const net=()=>$('net').textContent=navigator.onLine?'آنلاین (OCR آفلاین است)':'آفلاین';net();addEventListener('online',net);addEventListener('offline',net);
render();
