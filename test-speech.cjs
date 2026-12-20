const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
 page.on('console',m=>{if(m.type()==='error')console.log(m.text());});
 await page.route('**/api/chat',route=>route.fulfill({json:{reply:'Cześć! Jestem Iga. Bardzo mi miło cię poznać. Co robimy dzisiaj?',mood:'happy',gesture:'handup',pose:'hip'}}));
 await page.goto('http://127.0.0.1:8191/');
 await page.waitForFunction(()=>window.igaReady===true,null,{timeout:60000});
 await page.locator('#message').fill('Powiedz cześć.');
 await page.locator('#send').click();
 await page.waitForFunction(()=>window.igaLastAudio&&window.igaHead.isSpeaking,null,{timeout:45000});
 console.log('SPEAKING',await page.evaluate(()=>({audio:window.igaLastAudio,isSpeaking:window.igaHead.isSpeaking,ctx:window.igaHead.audioCtx.state,source:!!window.igaHead.audioSpeechSource?.buffer,animation:window.igaHead.animQueue?.length})));
 await page.waitForTimeout(1000);
 console.log('Morphs',await page.evaluate(()=>{let a=[];window.igaHead.armature.traverse(o=>{if(o.morphTargetDictionary)for(const [n,i] of Object.entries(o.morphTargetDictionary))if(n.startsWith('viseme_')&&o.morphTargetInfluences[i]>.01)a.push([n,o.morphTargetInfluences[i]]);});return a.slice(0,12)}));
 await page.waitForFunction(()=>!window.igaHead.isSpeaking,null,{timeout:25000});
 console.log('FINISHED', await page.locator('#chat').innerText());
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
