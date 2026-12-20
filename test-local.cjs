const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
 page.on('response',r=>{if(r.status()>=400)console.log('HTTP',r.status(),r.url());});
 await page.goto('http://127.0.0.1:8191/');
 await page.waitForFunction(()=>window.igaReady===true,null,{timeout:60000});
 console.log('Avatar ready',await page.locator('#avatar canvas').count());
 await page.locator('[data-test="happy,thumbup,hip"]').click();
 await page.waitForTimeout(1000);
 await page.locator('#message').fill('Cześć Iga! Pomachaj i powiedz, co lubisz robić w wolnym czasie.');
 await page.locator('#send').click(); await page.waitForTimeout(500);
 await page.waitForFunction(()=>document.querySelector('#send').disabled===false,null,{timeout:90000});
 console.log('Chat',await page.locator('#chat').innerText());
 console.log('Reaction',await page.locator('#reaction').innerText());
 await page.screenshot({path:'preview.png'});
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});

