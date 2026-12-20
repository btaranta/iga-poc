const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+require('node:path').join(__dirname,'stt','mic-test.wav')+'%noloop']});
 try{
 const page=await browser.newPage({viewport:{width:800,height:600}});
 page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
 page.on('console',m=>{if(m.type()==='error')console.log(m.text());});
 await page.route('**/api/chat',route=>{console.log('TRANSCRIBED',route.request().postDataJSON().message);return route.fulfill({json:{reply:'Tak, słyszę tekst twojej wypowiedzi.',mood:'happy',gesture:'none',pose:'side'}});});
 await page.goto('http://127.0.0.1:8191/');
 await page.waitForFunction(()=>window.igaReady===true,null,{timeout:60000});
 console.log('VAD LOADED',await page.evaluate(()=>Boolean(window.vad?.MicVAD)));
 await page.locator('#mic').click();
 await page.waitForFunction(()=>document.querySelector('#mic').getAttribute('aria-pressed')==='true',null,{timeout:20000});
 console.log('MIC ACTIVE');
 await page.waitForFunction(()=>document.querySelector('#chat .bubble.user'),null,{timeout:45000});
 console.log('CHAT TEXT',await page.locator('#chat').innerText());
 await page.locator('#mic').click();
 console.log('MIC OFF',await page.locator('#mic').getAttribute('aria-pressed'));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
