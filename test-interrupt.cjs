const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+require('node:path').join(__dirname,'stt','mic-test.wav')+'%noloop']});
 try{
 const page=await browser.newPage({viewport:{width:800,height:600}});
 page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
 await page.route('**/api/chat',route=>route.fulfill({json:{reply:'Opowiem Ci długą historię. Pewnego dnia wybrałam się do centrum miasta na spacer. Spotkałam tam przyjaciółkę i razem poszłyśmy do kawiarni. Potem przyglądałyśmy się ludziom i rozmawiałyśmy o naszych planach na przyszłość. Bardzo lubię takie spokojne popołudnia.',mood:'happy',gesture:'none',pose:'side'}}));
 await page.goto('http://127.0.0.1:8191/');
 await page.waitForFunction(()=>window.igaReady&&!document.querySelector('#send').disabled,null,{timeout:60000});
 await page.locator('#message').fill('Opowiedz historię.');
 await page.locator('#send').click();
 await page.waitForFunction(()=>window.igaHead.isSpeaking,null,{timeout:60000});
 console.log('SPEECH ACTIVE',await page.evaluate(()=>window.igaLastAudio?.duration));
 await page.locator('#mic').click();
 await page.waitForFunction(()=>document.querySelector('#mic').classList.contains('recording'),null,{timeout:20000});
 console.log('BARGE IN',await page.evaluate(()=>({recording:document.querySelector('#mic').classList.contains('recording'),speechStopped:!window.igaHead.isSpeaking,status:document.querySelector('#status').textContent})));
 await page.locator('#mic').click();
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
