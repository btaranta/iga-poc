import {TalkingHead} from '/vendor/modules/talkinghead.mjs';
import {wavFromAudio} from '/audio-input.js';
import {attachEditor} from '/avatar-editor.js';
const $=id=>document.getElementById(id);

let preferences={model:'gpt-5.4-mini',voiceModel:'gpt-realtime-2.1-mini',voice:'marin',systemPrompt:''};
try{preferences={...preferences,...JSON.parse(localStorage.getItem('iga-provider-settings')||'{}')};}catch{}
const savePreferences=()=>localStorage.setItem('iga-provider-settings',JSON.stringify(preferences));
let defaultSystemPrompt='';
async function loadProviderSettings(){
 const config=await (await fetch('/api/config')).json();
 defaultSystemPrompt=config.defaultPrompt;
 for(const [id,key,values] of [['chatModel','model',config.chatModels],['voiceModel','voiceModel',config.voiceModels],['voiceName','voice',config.voices]]){
  const select=$(id);select.replaceChildren();
  for(const name of values){const option=document.createElement('option');option.value=name;option.textContent=name;select.append(option);}
  if(!values.includes(preferences[key]))preferences[key]=values[0];
  select.value=preferences[key];select.onchange=()=>{preferences[key]=select.value;savePreferences();};
 }
 $('systemPrompt').value=preferences.systemPrompt||defaultSystemPrompt;
 $('systemPrompt').oninput=()=>{preferences.systemPrompt=$('systemPrompt').value;savePreferences();};
 $('resetPrompt').onclick=()=>{preferences.systemPrompt='';$('systemPrompt').value=defaultSystemPrompt;savePreferences();};
}
loadProviderSettings().catch(console.error);
$('openPrompt').onclick=()=>$('promptDialog').showModal();
$('closePrompt').onclick=()=>$('promptDialog').close();
$('savePrompt').onclick=()=>{preferences.systemPrompt=$('systemPrompt').value;savePreferences();$('promptDialog').close();};

const defaults={cieplo:75,humor:55,pewnosc:65,ciekawosc:80,energia:60};
const labels={cieplo:'Serdeczność',humor:'Humor',pewnosc:'Pewność siebie',ciekawosc:'Ciekawość',energia:'Energia'};
let thought=null,sessionStarted=0;
let engaged=false,attempts=0,lastActivity=Date.now(),spontaneous=false;
let traits={...defaults},history=[],head,avatarReady=false,modelReady=false,busy=false,speaking=false,lastReply=null,speechRun=0;
let mic=null,micEnabled=false,recording=false,transcribing=false,micRun=0,turnRun=0,activeTurn=null,speechAbort=null;
try{traits={...defaults,...JSON.parse(localStorage.getItem('iga-traits')||'{}')};history=JSON.parse(localStorage.getItem('iga-history')||'[]').slice(-24);}catch{}
function sliders(){
 $('traits').replaceChildren();
 for(const [key,label] of Object.entries(labels)){
  const row=document.createElement('div');row.className='trait';
  row.innerHTML='<label for="'+key+'">'+label+'<output>'+traits[key]+'</output></label><input id="'+key+'" type="range" min="0" max="100" step="5" value="'+traits[key]+'">';
  row.querySelector('input').addEventListener('input',e=>{traits[key]=Number(e.target.value);row.querySelector('output').value=e.target.value;localStorage.setItem('iga-traits',JSON.stringify(traits));});
  $('traits').append(row);
 }
}
sliders();
function setPanel(open){
 $('panel').classList.toggle('open',open);$('panel').inert=!open;
 $('panel').setAttribute('aria-hidden',String(!open));$('panelToggle').setAttribute('aria-expanded',String(open));
}
$('panelToggle').onclick=()=>setPanel(!$('panel').classList.contains('open'));
$('panelClose').onclick=()=>setPanel(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape')setPanel(false);});
$('captions').onchange=e=>document.body.classList.toggle('show-captions',e.target.checked);
$('voice').onchange=e=>{if(!e.target.checked) $('stopVoice').click();};
$('reset').onclick=()=>{traits={...defaults};localStorage.setItem('iga-traits',JSON.stringify(traits));sliders();
};
function bubble(role,content){
 const div=document.createElement('div');div.className='bubble '+(role==='user'?'user':'iga');const b=document.createElement('b');b.textContent=role==='user'?'Ty':'Iga';div.append(b,document.createTextNode(content));$('chat').append(div);$('chat').scrollTop=$('chat').scrollHeight;return div;
}
for(const m of history)bubble(m.role,m.content);
$('clear').onclick=()=>{history=[];localStorage.removeItem('iga-history');$('chat').replaceChildren();bubble('assistant','Zaczynamy od nowa. Co masz na myśli?');};
function controls(){ $('send').disabled=!avatarReady||!modelReady||busy; $('status').textContent=recording?'Słucham…':speaking?'Iga mówi…':transcribing?'Rozpoznaję mowę…':busy?'Iga myśli…':!avatarReady?'Wczytywanie postaci…':modelReady?(micEnabled?'Mikrofon aktywny · OpenAI':'OpenAI · głos AI'):'Uruchamianie modelu AI…';$('dot').classList.toggle('ready',avatarReady&&modelReady); }
async function check(){try{modelReady=(await (await fetch('/api/status')).json()).ready;}catch{modelReady=false;}controls();}
setInterval(check,3000);check();
const moodLabels={neutral:'Spokojna',happy:'Radosna',sad:'Smutna',angry:'Zirytowana',fear:'Zaniepokojona',disgust:'Zniechęcona',love:'Serdeczna',sleep:'Zmęczona'};
async function react(mood,gesture,pose){
 if(!avatarReady)return;
 head.setMood(mood);head.lookAtCamera(3500);
 if(pose&&head.poseTemplates[pose])await head.playPose(pose,null,5);
 if(gesture!=='none')head.playGesture(gesture,4);
 $('reaction').textContent=(moodLabels[mood]||'Spokojna')+' · '+(gesture==='none'?'kontakt wzrokowy':'gest '+gesture);
}
document.querySelectorAll('[data-test]').forEach(b=>b.onclick=()=>react(...b.dataset.test.split(',')));
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{if(!avatarReady)return;head.setView(b.dataset.view);document.querySelectorAll('[data-view]').forEach(x=>x.classList.toggle('selected',x===b));});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function speak(data){
 lastReply=data;
 if(!$('voice').checked){
   await react(data.mood,data.gesture,data.pose);
   const expression=data.expressions?.find(item=>head.animEmojis[item.emoji]);
   if(expression)head.playGesture(expression.emoji,2);
   return;
 }
 const run=++speechRun;
 const requestController=new AbortController();speechAbort=requestController;
 speaking=true;controls();
 $('reaction').textContent='Przygotowuję głos…';
 try{
  const response=await fetch('/api/speech',{method:'POST',signal:requestController.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({text:data.reply,energy:traits.energia,voice:preferences.voice,voiceModel:preferences.voiceModel})});
  const voice=await response.json();
  if(!response.ok)throw Error(voice.error);
  if(run!==speechRun)return;
  const bytes=Uint8Array.from(atob(voice.audio),c=>c.charCodeAt(0));
  const audio=await head.audioCtx.decodeAudioData(bytes.buffer);
  if(run!==speechRun)return;
  head.setMood(data.mood);
  if(data.pose&&head.poseTemplates[data.pose])await head.playPose(data.pose,null,Math.max(5,audio.duration+1));
  if(run!==speechRun)return;
  head.lookAtCamera(audio.duration*1000+1000);
  // Emoji locations refer to the spoken text. Schedule their native TalkingHead
  // animations on the audio timeline without placing any emoji in the speech.
  const events=[];
  const expressions=(data.expressions||[]).filter(item=>head.animEmojis[item.emoji]).slice(0,4);
  const handExpressions=new Set(['👋','✋','🤚','👍','👎','👌','🤷','🤷‍♂️','🤷‍♀️','🙏']);
  const hasHandExpression=expressions.some(item=>handExpressions.has(item.emoji));
  if(!hasHandExpression&&data.gesture!=='none'){
    events.push({time:100,play:()=>head.playGesture(data.gesture,Math.min(4,Math.max(1.5,audio.duration)))});
  }
  for(const [index,item] of expressions.entries()){
    const speechMs=audio.duration*1000;
    const time=Math.max(50,Math.min(speechMs-300,speechMs*item.position-500+index*100));
    const duration=Math.min(2.2,Math.max(1.2,audio.duration-time/1000));
    events.push({time,play:()=>head.playGesture(item.emoji,duration)});
  }
  if(!expressions.length&&data.gesture==='none'&&audio.duration>3){
    events.push({time:250,play:()=>head.playGesture('side',2.2)});
  }
  events.sort((a,b)=>a.time-b.time);
  const markers=events.map(event=>()=>{if(run===speechRun)event.play();});
  const mtimes=events.map(event=>event.time);
  head.speakAudio({audio,words:[],wtimes:[],wdurations:[],visemes:voice.visemes,vtimes:voice.vtimes,vdurations:voice.vdurations,markers,mtimes});
  $('reaction').textContent=(moodLabels[data.mood]||'Spokojna')+' · mówi';
  window.igaLastAudio={duration:audio.duration,cues:voice.visemes.length,expressions:expressions.map(item=>item.emoji)};
  // Give the speech queue a moment to start, then wait for actual playback.
  await delay(250);
  const deadline=performance.now()+audio.duration*1000+4000;
  while(run===speechRun&&head.isSpeaking&&performance.now()<deadline)await delay(100);
 }catch(e){if(run===speechRun){$('reaction').textContent='Błąd głosu: '+e.message;console.error(e);await react(data.mood,data.gesture,data.pose);}}
 finally{if(run===speechRun){speechAbort=null;speaking=false;controls();}}
}
$('voicePreview').onclick=async()=>{if(busy||speaking||!avatarReady)return;await head.audioCtx.resume();busy=true;controls();try{await speak({reply:'Cześć, jestem Iga. Tak brzmi mój nowy głos.',mood:'happy',gesture:'none',pose:'side',expressions:[{emoji:'😊',position:1}]});}finally{busy=false;controls();}};
$('replay').onclick=async()=>{if(!lastReply||busy||speaking||!avatarReady)return;await head.audioCtx.resume();busy=true;controls();try{await speak(lastReply);}finally{busy=false;controls();}};
$('stopVoice').onclick=()=>{speechRun++;speechAbort?.abort();speechAbort=null;head?.stopSpeaking();head?.stopGesture();speaking=false;controls();$('reaction').textContent='Głos zatrzymany';};
function interruptTurn(){
 discardIdea();spontaneous=false;lastActivity=Date.now();
  turnRun++;
  activeTurn?.abort();
  activeTurn=null;
  speechRun++;speechAbort?.abort();speechAbort=null;
  head?.stopSpeaking();
  head?.stopGesture();
  speaking=false;
  busy=false;
}
async function submitMessage(message){
 if(!message.trim()||busy||!modelReady||!avatarReady)return;
 discardIdea();sessionStarted=Date.now();lastActivity=sessionStarted;attempts=0;engaged=!/daj mi spokój|pomilcz|bądź cicho|nie odzywaj|do widzenia|dobranoc/i.test(message);
 const turn=++turnRun;
 const controller=new AbortController();
 activeTurn=controller;
 busy=true;controls();
 if($('voice').checked)await head.audioCtx.resume();
 if(turn!==turnRun)return;
 $('message').value='';bubble('user',message);head.setMood('neutral');head.lookAtCamera(5000);
 const pending=bubble('assistant','…');
 try{
  const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({message,history,traits,model:preferences.model,voice:preferences.voice,systemPrompt:preferences.systemPrompt||defaultSystemPrompt,environment:{view:document.querySelector('[data-view].selected')?.dataset.view||'upper',voice:$('voice').checked,captions:$('captions').checked,panel:$('panel').classList.contains('open'),microphone:micEnabled,appearance:window.igaEditor?.getAppearance()}})});
  const data=await response.json();if(!response.ok)throw Error(data.error);
  if(turn!==turnRun){pending.remove();return;}
  pending.remove();
  const answer=bubble('assistant',data.reply);
  for(const src of data.sources||[]){
    const a=document.createElement('a');
    a.href=src.url;a.target='_blank';a.rel='noopener noreferrer';
    a.textContent=src.title||a.hostname;a.style.cssText='display:block;color:#a6ceff;font-size:12px;overflow-wrap:anywhere';
    answer.append(a);
  }
  $('caption').textContent=data.reply;
  history.push({role:'user',content:message},{role:'assistant',content:data.reply});
  history=history.slice(-24);localStorage.setItem('iga-history',JSON.stringify(history));
  if(engaged&&avatarReady)prepareIdea();
  await speak(data);
 }catch(e){
  pending.remove();
  if(turn===turnRun&&e.name!=='AbortError'){bubble('assistant','Błąd połączenia: '+e.message);$('message').value=message;}
 }finally{
  if(turn===turnRun){activeTurn=null;busy=false;lastActivity=Date.now();controls();$('message').focus();}
 }
}
$('form').onsubmit=e=>{e.preventDefault();submitMessage($('message').value.trim());};

function microphoneAppearance(){
 $('mic').setAttribute('aria-pressed',String(micEnabled));
 $('mic').setAttribute('aria-label',micEnabled?'Wyłącz mikrofon':'Włącz mikrofon');
 $('mic').title=micEnabled?'Wyłącz mikrofon':'Włącz mikrofon';
 $('mic').classList.toggle('recording',recording);
 controls();
}
async function transcribe(audio){
 const id=++micRun;
 recording=false;transcribing=true;microphoneAppearance();
 try{
  // Discard exceptionally long segments instead of sending oversized requests.
  const clipped=audio.subarray(0,16000*55);
  const response=await fetch('/api/transcribe',{method:'POST',headers:{'Content-Type':'audio/wav'},body:wavFromAudio(clipped)});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'Błąd rozpoznawania mowy');
  if(!micEnabled||id!==micRun)return;
  const text=result.text.trim();
  transcribing=false;microphoneAppearance();
  if(text.length>0){
    $('message').value=text;
    if(modelReady&&avatarReady)await submitMessage(text);
  }
 }catch(e){if(id===micRun){console.error(e);$('message').placeholder='Błąd rozpoznawania mowy';}}
 finally{if(id===micRun){transcribing=false;microphoneAppearance();}}
}
async function stopMicrophone(){
 micEnabled=false;micRun++;recording=false;transcribing=false;
 const instance=mic;mic=null;
 if(instance)await instance.destroy();
 microphoneAppearance();
}
$('mic').onclick=async()=>{
 if(micEnabled){await stopMicrophone();return;}
 $('mic').disabled=true;
 try{
  if(!window.vad?.MicVAD)throw Error('Biblioteka wykrywania mowy niedostępna');
  const status=await (await fetch('/api/stt-status')).json();
  if(!status.ready)throw Error('Whisper jeszcze się uruchamia');
  if(head?.audioCtx)await head.audioCtx.resume();
  micEnabled=true;
  mic=await window.vad.MicVAD.new({
    model:'v5',startOnLoad:false,
    baseAssetPath:'/node_modules/@ricky0123/vad-web/dist/',
    onnxWASMBasePath:'/node_modules/onnxruntime-web/dist/',
    ortConfig:ort=>{ort.env.wasm.numThreads=1;},
    positiveSpeechThreshold:.65,negativeSpeechThreshold:.40,
    redemptionMs:650,preSpeechPadMs:300,minSpeechMs:180,
    submitUserSpeechOnPause:false,
    getStream:()=>navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1}}),
    onSpeechRealStart:()=>{
      if(!micEnabled)return;
      micRun++;transcribing=false;recording=true;
      interruptTurn();
      head?.setMood('neutral');head?.lookAtCamera(3500);
      microphoneAppearance();
    },
    onSpeechEnd:audio=>{if(micEnabled)void transcribe(audio);},
    onVADMisfire:()=>{recording=false;microphoneAppearance();}
  });
  await mic.start();
  microphoneAppearance();
 }catch(e){
  console.error(e);await stopMicrophone();
  $('message').placeholder='Mikrofon: '+e.message;
 }finally{$('mic').disabled=false;}
};
window.addEventListener('pagehide',()=>{if(mic)void stopMicrophone();});
$('message').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('form').requestSubmit();}});
try{
 head=new TalkingHead($('avatar'),{cameraView:'upper',cameraRotateEnable:true,cameraZoomEnable:true,modelPixelRatio:Math.min(devicePixelRatio,2),modelFPS:40,avatarMute:false,lightAmbientIntensity:2,lightDirectIntensity:28,lightDirectColor:0xffffff,lightAmbientColor:0xe9e3da});
 await head.showAvatar({url:'/vendor/avatars/avaturn.glb',body:'F',avatarMood:'happy',retarget:{Hips:{y:.03},Spine:{y:.02},Spine1:{y:.02,z:.01},Spine2:{y:.02,z:.01},Neck:{z:.02,y:.01},Head:{z:.02},LeftShoulder:{rx:-.5},RightShoulder:{rx:-.5},scaleToHipsLevel:1},baseline:{headRotateX:-.05,eyeBlinkLeft:.15,eyeBlinkRight:.15}},event=>{$('loading').textContent='Wczytuję awatara… '+(event.total?Math.round(event.loaded/event.total*100)+'%':'');});
 $('loading').style.display='none';avatarReady=true;controls();window.igaHead=head;window.igaReady=true;
 try{window.igaEditor=attachEditor(head,$('appearanceEditor'));}catch(e){console.error(e);$('appearanceEditor').textContent='Edytor niedostępny: '+e.message;}
}catch(e){$('loading').textContent='Błąd awatara: '+e.message;console.error(e);}





const level=$('initiative');
const autoWeb=$('autoWeb');
function beginPresence(){
 if(!engaged&&!sessionStarted&&avatarReady&&+level.value){
   sessionStarted=lastActivity=Date.now();
   engaged=true;
 }
}
$('mic').addEventListener('click',()=>{if(!micEnabled)beginPresence()},{capture:true});
$('message').addEventListener('focus',e=>{if(navigator.userActivation.hasBeenActive)beginPresence()});
autoWeb.checked=localStorage.getItem('iga-auto-web')!=='off';
autoWeb.onchange=()=>{localStorage.setItem('iga-auto-web',autoWeb.checked?'on':'off');discardIdea()};
function discardIdea(){
 thought?.controller.abort();thought=null;
}
function prepareIdea(){
 if(thought||!engaged||!+level.value||attempts>=5||Date.now()-sessionStarted>180000)return;
 const controller=new AbortController();
 const current={controller,ready:false};
 thought=current;
 lifeRequest('idea',{history:history.slice(-12).map(m=>({role:m.role,content:m.content.slice(0,600)})),traits,prompt:(preferences.systemPrompt||defaultSystemPrompt).slice(0,2200),attempt:attempts+1,autoWeb:autoWeb.checked&&history.length>0},controller.signal)
 .then(result=>{current.result=result})
 .catch(()=>{current.result={action:'pause',reply:''}})
 .finally(()=>{current.ready=true});
}
function bodyLanguage(action){
 if(action==='smile'){head.setMood('happy');head.lookAtCamera(1900);}
 else if(action==='think'){head.lookAt(innerWidth*(Math.random()<.5?.34:.66),innerHeight*.32,1300);}
 else if(action==='nod'){head.lookAtCamera(1100);if(head.animEmojis['🙂'])head.playGesture('🙂',1.3);}
}
level.value=localStorage.getItem('iga-initiative')??'85';
const pauseMs=()=>2500+(100-Number(level.value))*120;
level.oninput=()=>{
 discardIdea();
 localStorage.setItem('iga-initiative',level.value);
 $('pace').textContent=+level.value?'po '+pauseMs()/1000+' s':'wyłączona';
 lastActivity=Date.now();
};
level.oninput();
async function lifeRequest(action,params={},signal){
 const r=await fetch('/api/life',{signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...params})});
 if(!r.ok)throw Error('Błąd pamięci Igi');
 return r.json();
}
let rendered='';
function renderItems(items){
 if(!$('mind').open||rendered===JSON.stringify(items))return;
 rendered=JSON.stringify(items);
 const box=$('items');box.replaceChildren();
 for(const i of items){
 const row=document.createElement('div');row.className='bubble iga';
 const label=document.createElement('b');
 label.textContent=({memory:'Pamięć',review:'Powrót do tematu',remind:'Przypomnienie',research:'Internet'})[i.kind]+(i.kind==='memory'?'':' · '+new Date(i.due).toLocaleString('pl-PL')+' · '+({queued:'czeka',running:'szukam',ready:'gotowe',seen:'pokazane'})[i.status]);
 row.append(label,document.createTextNode((i.topic&&i.kind==='research'?i.topic+' — ':'')+i.body));
 links(row,JSON.parse(i.links));
 function button(name,action){
 const b=document.createElement('button');b.className='secondary';b.textContent=name;
 b.onclick=async()=>{const text=action==='edit'?prompt('Treść wspomnienia',i.body):undefined;
 renderItems((await lifeRequest(action,{id:i.id,text})).items);};
 row.append(b);
 }
 if(i.kind==='memory')button('Edytuj','edit');
 if(i.kind==='remind')button('+10 min','later');
 button(['running','queued'].includes(i.status)?'Anuluj':'Usuń','delete');
 box.append(row);
 }
}
function links(row,sources){
 for(const src of sources){
 const a=document.createElement('a');a.href=src.url;a.target='_blank';a.rel='noopener noreferrer';
 a.textContent=src.title||a.hostname;a.style.cssText='display:block;color:#a6ceff;font-size:12px;overflow-wrap:anywhere';row.append(a);
 }
}
function hush(){
 discardIdea();
 if(spontaneous)interruptTurn();
 lastActivity=Date.now();
}
$('message').addEventListener('input',hush);
$('stopVoice').addEventListener('click',()=>{engaged=false;hush()});
$('clear').addEventListener('click',()=>{engaged=false;hush()});
window.addEventListener('blur',hush);
$('panelToggle').addEventListener('click',hush);
const free=(research=false)=>avatarReady&&(research||document.hasFocus())&&!document.hidden&&!busy&&!speaking&&!recording&&!transcribing&&!$('message').value.trim()&&(research||!$('panel').classList.contains('open'))&&!$('promptDialog').open;
let polling=false,glanced=false;
async function pulse(){
 if(polling||document.hidden)return;
 polling=true;
 try{
 const {items}=await lifeRequest('list');
 renderItems(items);
 const research=items.some(i=>i.kind==='research'&&i.status==='ready');
 if(!free(research)){lastActivity=Date.now();glanced=false;return;}
 const stamp=lastActivity;
 const elapsed=Date.now()-stamp;
 if(elapsed<1200){glanced=false;return;}
 const job=items.filter(i=>i.status==='ready'&&(free()||i.kind==='research')&&(i.kind!=='review'||+level.value)).sort((a,b)=>(b.kind==='remind')-(a.kind==='remind')||a.due-b.due)[0];
 let reply='',sources=[],action='think';
 if(job){
 discardIdea();
 if(!(await lifeRequest('claim',{id:job.id})).ok)return;
 reply=job.body;sources=JSON.parse(job.links);
 }else{
 if(items.some(i=>i.kind==='research'&&['running','queued'].includes(i.status))){
   if(!glanced&&elapsed>2100){bodyLanguage('think');glanced=true;}
   return;
 }
 if(!engaged||!+level.value||attempts>=5||Date.now()-sessionStarted>180000)return;
 const wait=pauseMs()*[1,2.1,4,7,10][attempts];
 if(elapsed>=wait*.48&&!glanced){glanced=true;bodyLanguage(attempts%2?'smile':'think');}
 if(elapsed>=wait-5500)prepareIdea();
 if(elapsed<wait||!thought?.ready)return;
 const result=thought.result;
 thought=null;attempts++;glanced=false;
 action=result.action;
 if(action==='stop'){engaged=false;return;}
 bodyLanguage(action);
 reply=result.reply;
 }
 if(!reply){lastActivity=Date.now();return;}
 if(!free(research)||stamp!==lastActivity){
 if(job){const row=bubble('assistant',reply);links(row,sources);}
 return;
 }
 const row=bubble('assistant',reply);links(row,sources);
 $('caption').textContent=reply;
 history.push({role:'assistant',content:reply});history=history.slice(-24);
 localStorage.setItem('iga-history',JSON.stringify(history));
 spontaneous=true;
 try{
 if(document.hasFocus()&&(!$('voice').checked||head.audioCtx.state==='running')&&(engaged||!job||job.kind==='remind'||!sessionStarted))await speak({reply,mood:job||action==='think'?'neutral':'happy',pose:action==='smile'?'hip':'side',gesture:action==='nod'?'side':'none',expressions:[]});
 }finally{spontaneous=false;lastActivity=Date.now();glanced=false;}
 }finally{polling=false;}
}
setInterval(()=>pulse().catch(console.warn),900);
