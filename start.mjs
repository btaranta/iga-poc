import {spawn} from 'node:child_process';
import {openSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=dirname(fileURLToPath(import.meta.url));
async function alive(url){try{await fetch(url,{signal:AbortSignal.timeout(1500)});return true;}catch{return false;}}
function launch(file,args,name){
 const out=openSync(join(root,name+'.log'),'a');
 const err=openSync(join(root,name+'-error.log'),'a');
 const child=spawn(file,args,{cwd:root,detached:true,windowsHide:true,stdio:['ignore',out,err]});
 child.unref();
}
if(!await alive('http://127.0.0.1:8193/health'))launch(join(root,'stt','venv','Scripts','python.exe'),['stt/server.py'],'stt-output');
if(!await alive('http://127.0.0.1:8191/api/status'))launch(process.execPath,['server.mjs'],'server-output');
console.log('Otworz http://127.0.0.1:8191/ w przegladarce.');

