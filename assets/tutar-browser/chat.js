const $ = id => document.getElementById(id);
const folder = new URL('.', import.meta.url);
const MODEL = 'https://huggingface.co/Biontra/TUTAR-Qwen3-4B-Instruct-2507-GGUF/resolve/main/tutar-qwen3-4b-instruct-2507-q4_k_m.gguf';
const names = {kling3_0:'Kling 3.0',wan3_0:'Wan 3.0',seedance_2_0_mini:'Seedance 2.0 Mini',grok_video_v15_lite:'Grok Video 1.5 Lite',gemini_omni_flash_1_2:'Gemini Omni Flash 1.2'};
const metrics = {yapti:'komutu yaptı',tuttu:'genel karakteri koruma',ortak_komut_tuttu:'ortak komutlarda karakteri koruma'};
const notice='İnsan-hakem uyumu %80,2 ile %85 eşiğini geçmedi.';
let engine, scores, toolSchema;
const samples = [...document.querySelectorAll('[data-question]')];
for (const button of samples) button.addEventListener('click', () => {
  $('input').value = button.dataset.question;
  $('input').focus();
});
function setInputEnabled(enabled) {
  $('input').disabled = $('send').disabled = !enabled;
  for (const button of samples) button.disabled = !enabled;
}
$('load').addEventListener('click', async () => {
  $('load').disabled = true;
  $('status').textContent = 'Çalışma motoru açılıyor…';
  const progress = $('progress');
  try {
    const {Wllama} = await import('./wllama.js');
    const data = await fetch(new URL('scores.json', folder));
    if (!data.ok) throw Error('Benchmark verisi yüklenemedi.');
    scores = await data.json();
    const schemaRequest = await fetch(new URL('tools.json', folder));
    if (!schemaRequest.ok) throw Error('Araç tanımı yüklenemedi.');
    toolSchema = await schemaRequest.json();
    engine = new Wllama({default: new URL('wllama.wasm', folder).href});
    progress.hidden = false;
    await engine.loadModelFromUrl(MODEL, {n_ctx: 1536, n_threads: 1, n_gpu_layers: 0, connections: 4,
      progressCallback: ({loaded,total}) => {
        if (total > 0) { progress.max = total; progress.value = Math.min(loaded,total); }
        $('status').textContent = loaded >= total && total > 0 ? 'Model belleğe yükleniyor…' : 'Model indiriliyor… ' + Math.floor(loaded / 1e6) + ' MB';
      }
    });
    $('status').textContent = 'Qwen hazır. Bir video modeli ve ölçüt sor.';
    $('load').hidden = true;
    setInputEnabled(true);
    $('input').focus();
  } catch (e) {
    console.error(e);
    if (engine) await engine.exit().catch(() => {});
    engine = undefined;
    $('load').disabled = false;
    $('status').textContent = 'Model açılamadı. Masaüstü Chrome, boş depolama ve RAM ile tekrar dene.';
  } finally { progress.hidden = true; }
});
function add(role,text) {
  const li = document.createElement('li');
  li.className = role;
  li.textContent = text;
  $('messages').append(li);
}
function format(x) { return Number(x).toLocaleString('tr-TR',{minimumFractionDigits:1,maximumFractionDigits:1}); }
function normalize(x) { return x.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu,'').replace(/ı/g,'i').replace(/[^a-z0-9]+/g,' ').trim(); }
const aliases = {
  kling3_0:['kling 3 0','kling'],wan3_0:['wan 3 0','wan'],seedance_2_0_mini:['seedance 2 0 mini','seedance mini'],
  grok_video_v15_lite:['grok video 1 5 lite','grok video v1 5 lite','grok'],
  gemini_omni_flash_1_2:['gemini omni flash 1 2','gemini omni flash']
};
function runLookup(x, question) {
  const calls=x?.tool_calls;
  if (!Array.isArray(calls) || calls.length < 1 || calls.length > 5) return null;
  let metric;
  const checked = new Set();
  for (const call of calls) {
    const args=call?.arguments;
    if (!args || typeof args.olcut !== 'string' || !args.olcut.endsWith('_yuzde')) return null;
    const m=args.olcut.slice(0,-6);
    if (!Object.hasOwn(metrics,m) || metric && metric !== m) return null;
    metric=m;
    if (call.name === 'sonuc_getir' && Object.hasOwn(names,args.model) && Object.hasOwn(scores,args.model)) checked.add(args.model);
    else if (call.name === 'model_karsilastir' && calls.length === 1) Object.keys(scores).forEach(id=>checked.add(id));
    else return null;
  }
  const text=' '+normalize(question)+' ';
  const shared = /\bortak (?:komut|soru|ornek)/.test(text);
  const action = /\b(?:komut[ui]?|istene[nn]|gorevi) (?:yap|uygula|yerine getir)/.test(text);
  const character = /\b(?:karakteri? |kimligi? )/.test(text);
  const expected = shared ? 'ortak_komut_tuttu' : action && !character ? 'yapti' : character && !action ? 'tuttu' : null;
  if (!expected || metric !== expected || (shared && action)) return null;
  const mentioned=Object.entries(aliases).filter(([,forms])=>forms.some(a=>text.includes(' '+a+' '))).map(([id])=>id);
  if (mentioned.length && !mentioned.every(id=>checked.has(id))) return null;
  if (mentioned.length && checked.size!==mentioned.length) {
    if (calls[0].name!=='model_karsilastir') return null;
    checked.clear(); mentioned.forEach(id=>checked.add(id));
  }
  const rows=[...checked].map(id=>[names[id], ...scores[id][metric]]);
  if (rows.length>2) rows.sort((a,b)=>b[1]-a[1]);
  const values=rows.map(([name,p,a,b])=>name+': %'+format(p)+' ('+a+'/'+b+')');
  if (rows.length===2) values.push('Fark: '+format(Math.abs(rows[0][1]-rows[1][1]))+' yüzde puan.');
  return metrics[metric]+':\n'+values.join('\n')+'\n\n'+notice+'\nAraç: '+calls[0].name;
}
document.querySelector('form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const input=$('input'), question=input.value.trim();
  if (!engine || !question || $('send').disabled) return;
  input.value=''; add('user',question);
  if (/^(selam|merhaba|naber|nasilsin|selam nasilsin|hey|hello|hi)$/.test(normalize(question))) {
    add('assistant','Selam! TUTAR’daki video modellerini karşılaştırabilirim. Örneğin: Wan 3.0 genel karakteri ne kadar korudu?');
    input.focus();
    return;
  }
  setInputEnabled(false);
  const started=Date.now();
  function showElapsed() { $('status').textContent='Model soruyu inceliyor… '+Math.floor((Date.now()-started)/1000)+' sn'; }
  showElapsed();
  const ticker=setInterval(showElapsed,1000);
  try {
    const instruction='Return exactly one JSON object. Use {"tool_calls":[{"name":"...","arguments":{}}]} to request tools or {"answer":"..."} to reply. Tools: '+JSON.stringify(toolSchema);
    const history=[{role:'system',content:'Sen TUTAR video benchmark asistanısın. Sayı gerektiğinde araç çağır, uydurma. Bir model sorusu için sonuc_getir çağır.'},{role:'user',content:question}];
    const response=await engine.createChatCompletion({messages:[{role:'user',content:instruction+'\nTranscript: '+JSON.stringify(history)}],max_tokens:145,temperature:0,chat_template_kwargs:{enable_thinking:false},response_format:{type:'json_object'}});
    const raw=(response.choices[0].message.content||'').trim().replace(/^```(?:json)?\s*|\s*```$/g,'');
    let parsed; try { parsed=JSON.parse(raw); } catch {}
    const result=runLookup(parsed, question);
    add('assistant',result || 'Bu soru için doğrulanmış bir sorgu çıkaramadım. Bir model adı ve ölçüt yaz: komutu yaptı, genel karakteri koruma veya ortak komutlarda karakteri koruma.');
    $('status').textContent='Qwen hazır.';
  } catch (e) {
    console.error(e);
    add('assistant','Model bu isteği işleyemedi. Daha kısa bir benchmark sorusu dene.');
    $('status').textContent='İstek tamamlanmadı.';
  } finally { clearInterval(ticker); setInputEnabled(true); input.focus(); }
});
