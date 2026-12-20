export function wavFromAudio(audio) {
 const buffer=new ArrayBuffer(44+audio.length*2),view=new DataView(buffer);
 const text=(offset,value)=>[...value].forEach((c,i)=>view.setUint8(offset+i,c.charCodeAt(0)));
 text(0,'RIFF');view.setUint32(4,36+audio.length*2,true);text(8,'WAVE');
 text(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);
 view.setUint16(22,1,true);view.setUint32(24,16000,true);view.setUint32(28,32000,true);
 view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,'data');
 view.setUint32(40,audio.length*2,true);
 for(let i=0;i<audio.length;i++)view.setInt16(44+i*2,Math.max(-32768,Math.min(32767,Math.round(audio[i]*32767))),true);
 return buffer;
}
