import {execFile} from 'node:child_process';
import {generateVoice} from './openai-provider.mjs';
import {promisify} from 'node:util';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
const root=dirname(fileURLToPath(import.meta.url));
const run=promisify(execFile);
const cues={A:'PP',B:'SS',C:'E',D:'aa',E:'O',F:'U',G:'FF',H:'TH',X:'sil'};
export async function synthesizeSpeech(text,energy=60,signal,voiceName,voiceModel){
 const folder=await mkdtemp(join(tmpdir(),'iga-voice-'));
 try{
  const wav=join(folder,'reply.wav'),output=join(folder,'cues.json');
    const spoken=text.replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|[\u200D\uFE0E\uFE0F\u20E3]/gu,'').replace(/\s+/g,' ').trim();
  if(!spoken)throw Error('Brak tekstu do wypowiedzenia.');
  const voice=await generateVoice(spoken,energy,signal,voiceName,voiceModel);
  await writeFile(wav,voice.wav);
  await run(join(root,'tts','Rhubarb-Lip-Sync-1.14.0-Windows','rhubarb.exe'),['-r','phonetic','-f','json','--threads','4','-q','-o',output,wav],{windowsHide:true,timeout:60000,signal});
  const result=JSON.parse(await readFile(output,'utf8'));
  const audio=await readFile(wav);
  const mouth=result.mouthCues.filter(c=>cues[c.value]);
  return {audio:audio.toString('base64'),transcript:voice.transcript,duration:result.metadata.duration,visemes:mouth.map(c=>cues[c.value]),vtimes:mouth.map(c=>Math.round(c.start*1000)),vdurations:mouth.map(c=>Math.max(20,Math.round((c.end-c.start)*1000)))};
 }finally{await rm(folder,{recursive:true,force:true});}
}

