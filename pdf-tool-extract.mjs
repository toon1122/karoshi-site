import {getDocument, PDFWorker} from './pdfjs-core.min.mjs';
import resources from './pdf-tool-fonts.mjs';
const maxBytes=50*1024*1024, maxPages=300, maxChars=4000000;
class EmbeddedBinaryData {
  async fetch({kind,filename}) {
    const src=Object.hasOwn(resources,kind)&&Object.hasOwn(resources[kind],filename)?resources[kind][filename]:null;
    if(!src) throw Error('no bundled font resource');
    return Uint8Array.from(atob(src),c=>c.charCodeAt(0));
  }
}
export function assemble(items){
  let line='', prev=null;const lines=[];
  const end=()=>{if(line.trim())lines.push(line.trimEnd());line='';prev=null;};
  for(const item of items){
    if(typeof item.str!=='string')continue;
    const [a,b,c,d,x,y]=item.transform||[], height=Math.max(1,Math.abs(item.height||d||10));
    if(prev&&Number.isFinite(y)&&Math.abs(y-prev.y)>Math.max(2,height*.3))end();
    if(prev&&line&&!/\s$/.test(line)&&!/^\s/.test(item.str)&&x-prev.end>height*.12)line+=' ';
    line+=item.str;
    if(Number.isFinite(x)&&Number.isFinite(y))prev={end:x+(item.width||0),y};
    if(item.hasEOL)end();
  }
  end();return lines.join('\n');
}
export function markdown(pages){
  let rendered='# Conversation PDF\n\n',count=0;
  const missing=[];
  for(let i=0;i<pages.length;i++){
    const text=pages[i];if(!text.trim()){missing.push(i+1);continue;}
    count++;
    let len=3;for(const m of text.matchAll(/`+/g))len=Math.max(len,m[0].length+1);
    const fence=len>16?'~~~':'`'.repeat(len); // A tilde fence is lengthened if the source uses it too.
    let marker=fence;
    if(len>16){let t=3;for(const m of text.matchAll(/~+/g))t=Math.max(t,m[0].length+1);marker='~'.repeat(t);}
    rendered+='## Page '+(i+1)+'\n\n'+marker+'text\n'+text+'\n'+marker+'\n\n';
  }
  if(!count)throw Error('noText');
  return {value:rendered,missing,count};
}
export async function convert(file,{signal,progress=()=>{}}={}){
  if(!file||file.size<8||file.size>maxBytes)throw Error('fileLimit');
  if(signal?.aborted)throw Error('cancelled');
  const data=new Uint8Array(await file.arrayBuffer());
  if(!new TextDecoder().decode(data.slice(0,1024)).includes('%PDF-'))throw Error('notPdf');
  if(signal?.aborted)throw Error('cancelled');
  const port=new Worker(new URL('./pdfjs-worker.min.mjs',import.meta.url),{type:'module'});
  let worker,task;
  let rejectAbort;const aborted=new Promise((_,reject)=>{rejectAbort=reject;});
  const stop=()=>{rejectAbort(Error('cancelled'));port.terminate();};
  const onWorkerError=()=>rejectAbort(Error('workerFailed'));
  port.addEventListener('error',onWorkerError,{once:true});
  const timer=setTimeout(()=>{rejectAbort(Error('timeout'));port.terminate();},120000);
  const wait=p=>Promise.race([p,aborted]);
  signal?.addEventListener('abort',stop,{once:true});
  try{
    worker=new PDFWorker({port});
    task=getDocument({data,worker,BinaryDataFactory:EmbeddedBinaryData,useWorkerFetch:false,useWasm:false,
      enableXfa:false,disableFontFace:true,disableWorkerRendering:true,
      cMapUrl:'./',cMapPacked:true,standardFontDataUrl:'./',useSystemFonts:false,isEvalSupported:false});
    const pdf=await wait(task.promise);
    if(pdf.numPages>maxPages)throw Error('pageLimit');
    const pages=[];let length=0;
    for(let n=1;n<=pdf.numPages;n++){
      if(signal?.aborted)throw Error('cancelled');
      const page=await wait(pdf.getPage(n));
      try{const text=assemble((await wait(page.getTextContent())).items);length+=text.length;if(length>maxChars)throw Error('textLimit');pages.push(text);}
      finally{page.cleanup();}
      progress(n,pdf.numPages);
    }
    return markdown(pages);
  }catch(e){if(signal?.aborted)throw Error('cancelled');if(e?.name==='PasswordException')throw Error('lockedPdf');throw e;}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',stop);port.removeEventListener('error',onWorkerError);
    try{void task?.destroy().catch(()=>{});}finally{worker?.destroy();port.terminate();}
  }
}
