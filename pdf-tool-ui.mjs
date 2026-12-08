import {convert} from './pdf-tool-extract.mjs';
const $=s=>document.getElementById(s);
const L={
ja:{heading:'会話PDFをMarkdownに変換',intro:'ブラウザーで会話全体をPDFに保存し、そのファイルをここで変換します。ページの読み取りやPDFの送信はしません。',
step1:'ChatGPTで会話を開き、印刷から「PDFとして保存」→「すべてのページ」。範囲選択は不要です。',step2:'長い会話は、PDFに最初の質問と最後の回答があるか確認してください。このツールはPDFにない内容を復元できません。',prompt:'PDFを選択、またはこの枠にドロップ',limits:'50 MB・300ページまで。文字層のみ対応（OCRなし）。コードや表の見た目・会話の役割は復元しません。',download:'Markdownを保存',cancel:'中止',previewLabel:'変換結果の先頭を確認',working:'変換中',ready:'変換完了',missing:'文字を抽出できなかったページ：',fileLimit:'50 MB以下のPDFを1件選んでください。',pageLimit:'PDFは300ページまでです。',textLimit:'抽出テキストが上限を超えました。',lockedPdf:'パスワードで保護されたPDFには対応していません。',notPdf:'PDFファイルを選んでください。',noText:'文字層が見つかりません。画像だけのPDFは変換できません。',cancelled:'変換を中止しました。',failure:'このPDFを変換できませんでした。'},
en:{heading:'Convert a conversation PDF to Markdown',intro:'Save the conversation as a PDF in your browser, then convert that file here. This tool does not read your open tabs or upload your file.',
step1:'Open the conversation, print, choose Save as PDF and select All pages. No text selection is needed.',step2:'For long conversations, check that the PDF includes the first question and last answer. The converter cannot recover missing content.',prompt:'Choose a PDF or drop one here',limits:'Up to 50 MB and 300 pages. Text-based PDFs only (no OCR). Table layouts, code formatting, and conversation roles are not reconstructed.',download:'Save Markdown',cancel:'Cancel',previewLabel:'Preview the start of your result',working:'Converting',ready:'Conversion finished',missing:'Pages without extractable text:',fileLimit:'Choose one PDF of 50 MB or less.',pageLimit:'The PDF exceeds 300 pages.',textLimit:'The extracted text exceeded the size limit.',lockedPdf:'Password-protected PDFs are not supported.',notPdf:'Select a PDF file.',noText:'No text layer found. Image-only PDFs are not supported.',cancelled:'Conversion cancelled.',failure:'This PDF could not be converted.'}};
let lang=navigator.language?.startsWith('ja')?'ja':'en', job=null, result=null, name='', last=['',''];
function show(key,suffix=''){last=[key,suffix];$('status').textContent=(L[lang][key]||'')+suffix;}
function translate(){document.documentElement.lang=lang;$('language').value=lang;for(const key of ['heading','intro','step1','step2','prompt','limits','download','cancel','previewLabel'])$(key).textContent=L[lang][key];if(last[0]!=='ready')show(...last);else show('ready',summary(result));}
function summary(out){return ' ('+out.count+')'+(out.missing.length?'\n'+L[lang].missing+' '+out.missing.join(', '):'');}
async function start(files){
  if(job)return;
  result=null;$('preview').textContent='';$('previewBox').hidden=true;$('download').disabled=true;
  if(files.length!==1){show('fileLimit');return;}
  const file=files[0],controller=new AbortController();job=controller;
  $('cancel').hidden=false;$('file').disabled=true;show('working');
  try{
    result=await convert(file,{signal:controller.signal,progress:(n,k)=>show('working',' '+n+'/'+k)});
    name=Array.from(file.name.replace(/\.pdf$/i,'').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').trim()).slice(0,80).join('')||'conversation';
    $('preview').textContent=result.value.slice(0,3000);$('previewBox').hidden=false;$('download').disabled=false;show('ready',summary(result));
  }catch(e){show(Object.hasOwn(L[lang],e.message)?e.message:'failure');}
  finally{job=null;$('cancel').hidden=true;$('file').disabled=false;}
}
$('file').onchange=e=>{const f=Array.from(e.target.files);e.target.value='';if(f.length)void start(f);};
document.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault();});
document.addEventListener('drop',e=>{if(!e.dataTransfer?.types.includes('Files'))return;e.preventDefault();if($('drop').contains(e.target))void start(Array.from(e.dataTransfer.files));});
$('cancel').onclick=()=>job?.abort();
$('download').onclick=()=>{if(!result)return;const u=URL.createObjectURL(new Blob([result.value],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='Karoshi-'+name+'.md';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);};
$('language').onchange=e=>{lang=e.target.value;translate();};
translate();
