const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
 page.on('console',m=>{if(m.type()==='error')console.log(m.text());});
 await page.goto('http://127.0.0.1:8191/');
 await page.waitForFunction(()=>window.igaEditor&&document.querySelector('#chatModel').options.length>1,null,{timeout:60000});
 const before=await page.evaluate(()=>igaHead.armature.getObjectByName('Head_Mesh').geometry.attributes.position.array.slice(0,20));
 await page.locator('#panelToggle').click();
 await page.locator('.appearance summary').first().click();
 await page.getByLabel('Kolor włosów',{exact:true}).selectOption('#dbb475');
 await page.getByLabel('Kolor oczu',{exact:true}).selectOption('#619ec8');
 await page.getByLabel('Koszula',{exact:true}).selectOption('#d99ab5');
 await page.getByLabel('Szerokość szczęki',{exact:true}).evaluate(el=>{el.value=86;el.dispatchEvent(new Event('input',{bubbles:true}));});
 const result=await page.evaluate(()=>({appearance:igaEditor.getAppearance(),morphs:igaHead.armature.getObjectByName('Head_Mesh').geometry.morphAttributes.position.length,models:document.querySelector('#chatModel').options.length,voices:document.querySelector('#voiceName').options.length,defaultPrompt:document.querySelector('#systemPrompt').value.includes('{{environment}}')}));
 console.log(result);
 await page.locator('#panelClose').click();
 await page.screenshot({path:'preview-editor.png'});
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
