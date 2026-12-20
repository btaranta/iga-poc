const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
 await page.goto('http://127.0.0.1:8191/');
 await page.waitForFunction(()=>window.igaReady===true&&!document.querySelector('#send').disabled,null,{timeout:60000});
 console.log('Default',await page.evaluate(()=>({hidden:document.querySelector('#panel').inert,voice:document.querySelector('#voice').checked,background:getComputedStyle(document.body).backgroundColor})));
 await page.locator('#panelToggle').click();
 console.log('Open',await page.locator('#panel').getAttribute('aria-hidden'));
 await page.locator('#panelClose').click();
 await page.locator('#message').fill('Jak masz na imię? Pomachaj mi.');
 await page.locator('#send').click();
 await page.waitForFunction(()=>window.igaLastAudio&&window.igaHead.isSpeaking,null,{timeout:90000});
 console.log('VOICE',await page.evaluate(()=>({audio:window.igaLastAudio,speaking:window.igaHead.isSpeaking,ctx:window.igaHead.audioCtx.state,reply:document.querySelector('#caption').textContent})));
 await page.screenshot({path:'preview-minimal.png'});
 await page.waitForFunction(()=>!window.igaHead.isSpeaking,null,{timeout:30000});
 console.log('DONE',await page.locator('#chat').innerText());
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
