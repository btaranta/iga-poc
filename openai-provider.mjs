import {readFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import WebSocket from 'ws';
const root=dirname(fileURLToPath(import.meta.url));
const key=(await readFile(join(root,'private','openai.key'),'utf8')).trim();
export const chatModel='gpt-5.4-mini';
export const voiceModel='gpt-realtime-2.1-mini';
export const chatModels=['gpt-5.4-mini','gpt-5.4','gpt-5.4-nano','gpt-4.1','gpt-4.1-mini'];
export const voiceModels=['gpt-realtime-2.1-mini','gpt-realtime-2.1'];
export const voices=['marin','cedar','coral','sage','shimmer','alloy','ash','ballad','echo','verse'];
function combined(signal,ms){return signal?AbortSignal.any([signal,AbortSignal.timeout(ms)]):AbortSignal.timeout(ms);}
export async function completeOpenAI(messages,maxTokens=150,signal,requestedModel,web){
 const model=chatModels.includes(requestedModel)?requestedModel:chatModel;
 const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model,input:messages,...(web?{tools:[{type:"web_search"}],tool_choice:web.required?"required":"auto",max_tool_calls:3}:{}),...(model.startsWith('gpt-5')?{reasoning:{effort:web?'low':'none'}}:{}),max_output_tokens:Math.max(64,maxTokens),store:false}),signal:combined(signal,90000)});
 const body=await response.json();
 if(!response.ok)throw Error('OpenAI: '+(body.error?.message||('HTTP '+response.status)));
 if(web){
   for(const part of body.output.flatMap(i=>i.content||[])){
     for(const a of part.annotations||[]){
       if(a.type==='url_citation'&&/^https?:/.test(a.url)&&!web.sources.some(x=>x.url===a.url))web.sources.push({url:a.url,title:a.title});
     }
   }
   if((web.required||body.output.some(i=>i.type==='web_search_call'))&&!web.sources.length)return 'Nie udało mi się potwierdzić informacji w źródłach.';
 }
 return (body.output||[]).flatMap(item=>item.content||[]).filter(item=>item.type==='output_text').map(item=>item.text).join('').trim();
}
function pcmWav(pcm){
 const header=Buffer.alloc(44);
 header.write('RIFF',0);header.writeUInt32LE(pcm.length+36,4);header.write('WAVEfmt ',8);
 header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);
 header.writeUInt32LE(24000,24);header.writeUInt32LE(48000,28);header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);
 header.write('data',36);header.writeUInt32LE(pcm.length,40);
 return Buffer.concat([header,pcm]);
}
export function generateVoice(text,energy=60,signal,requestedVoice,requestedModel){
 const voice=voices.includes(requestedVoice)?requestedVoice:"marin";
 const model=voiceModels.includes(requestedModel)?requestedModel:voiceModel;
 return new Promise((resolve,reject)=>{
  const ws=new WebSocket('wss://api.openai.com/v1/realtime?model='+model,{headers:{Authorization:'Bearer '+key}});
  const chunks=[];let transcript='',settled=false;
  const timer=setTimeout(()=>finish(new Error('OpenAI: przekroczono czas generowania głosu')),90000);
  const abort=()=>finish(new Error('Przerwano generowanie głosu'));
  function finish(error,result){
    if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);
    try{ws.close();}catch{}
    if(error)reject(error);else resolve(result);
  }
  if(signal?.aborted){abort();return;}
  signal?.addEventListener('abort',abort,{once:true});
  ws.on('open',()=>ws.send(JSON.stringify({type:'session.update',session:{type:'realtime',model,output_modalities:['audio'],audio:{output:{format:{type:'audio/pcm',rate:24000},voice}},instructions:'Jesteś lektorką. Czytaj dokładnie przekazany polski tekst. Mów naturalnym kobiecym głosem, z łagodną, rozmowną intonacją. Nie dodawaj powitania, komentarza, tłumaczenia ani żadnych słów spoza tekstu.'}})));
  let requested=false;
  ws.on('message',raw=>{
    let event;try{event=JSON.parse(raw.toString());}catch{return;}
    if(event.type==='session.updated'&&!requested){
      requested=true;
      ws.send(JSON.stringify({type:'conversation.item.create',item:{type:'message',role:'user',content:[{type:'input_text',text:'Przeczytaj dokładnie następujący tekst po polsku, naturalnie i bez dodatkowych słów:\n'+text}]}}));
      ws.send(JSON.stringify({type:'response.create',response:{output_modalities:['audio'],instructions:'Przeczytaj podany tekst dosłownie po polsku. Tempo '+(energy>75?'nieco energiczne':'naturalne i spokojne')+'.'}}));
    }else if(event.type==='response.output_audio.delta')chunks.push(Buffer.from(event.delta,'base64'));
    else if(event.type==='response.output_audio_transcript.done')transcript=event.transcript||'';
    else if(event.type==='error')finish(Error('OpenAI Voice: '+(event.error?.message||'Nieznany błąd')));
    else if(event.type==='response.done'){
      if(event.response?.status!=='completed')finish(Error('OpenAI Voice: '+(event.response?.status_details?.error?.message||event.response?.status||'odpowiedź niepełna')));
      else if(!chunks.length)finish(Error('OpenAI Voice nie zwrócił dźwięku.'));
      else finish(null,{wav:pcmWav(Buffer.concat(chunks)),transcript});
    }
  });
  ws.on('error',error=>finish(Error('OpenAI Voice: '+error.message)));
  ws.on('close',()=>{if(!settled)finish(Error('OpenAI Voice: połączenie zamknięte'));});
 });
}
