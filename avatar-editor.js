const defaults={hair:'',eyes:'',shirt:'',jacket:'',faceWidth:100,jawWidth:100,faceLength:100,hairLength:100,hairVolume:100};
const colors={
 hair:[['Oryginalny',''],['Blond','#dbb475'],['Platynowy','#e9dfc6'],['Brąz','#653c2d'],['Czarny','#28252a'],['Rudy','#ba6238'],['Fiolet','#6741a4']],
 eyes:[['Oryginalny',''],['Niebieski','#619ec8'],['Zielony','#699f61'],['Brązowy','#8b603c'],['Szary','#899ba5'],['Złoty','#c69b49']],
 shirt:[['Oryginalny',''],['Biały','#efefeb'],['Czarny','#24242a'],['Niebieski','#6d92b8'],['Różowy','#d99ab5'],['Bordowy','#852e49']],
 jacket:[['Oryginalny',''],['Czarny','#24242a'],['Granat','#233c69'],['Beż','#b99b77'],['Zielony','#355b48'],['Bordo','#742e42']]
};
const labels={hair:'Kolor włosów',eyes:'Kolor oczu',shirt:'Koszula',jacket:'Marynarka',faceWidth:'Szerokość twarzy',jawWidth:'Szerokość szczęki',faceLength:'Długość twarzy',hairLength:'Długość włosów',hairVolume:'Objętość włosów'};
const ranges={faceWidth:[86,112],jawWidth:[82,114],faceLength:[92,108],hairLength:[65,130],hairVolume:[80,125]};
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const rgb=hex=>[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)];
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=x=>Math.max(0,Math.min(255,x));
function imageAsset(map){
 const canvas=document.createElement('canvas');canvas.width=map.image.width;canvas.height=map.image.height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(map.image,0,0);
 const texture=map.clone();texture.image=canvas;texture.needsUpdate=true;
 return {canvas,ctx,source:ctx.getImageData(0,0,canvas.width,canvas.height),texture};
}
function recolor(asset,kind,config){
 const pixels=new Uint8ClampedArray(asset.source.data),width=asset.canvas.width,height=asset.canvas.height;
 const first=config[kind]?rgb(config[kind]):null,second=kind==='shirt'&&config.jacket?rgb(config.jacket):null;
 if(first||second)for(let i=0;i<pixels.length;i+=4){
  const r=pixels[i],g=pixels[i+1],b=pixels[i+2],l=.2126*r+.7152*g+.0722*b;
  let target=first,weight=1,shade=1;
  if(kind==='hair'){shade=Math.max(.15,Math.min(1.7,Math.pow(l/128,.78)));}
  else if(kind==='eyes'){
   const p=i/4,radius=Math.hypot((p%width+.5)/width-.5,(Math.floor(p/width)+.5)/height-.5);
   weight=smooth(.038,.061,radius)*(1-smooth(.114,.129,radius));shade=Math.max(.25,Math.min(1.6,l/97));
  }else{
   const mask=smooth(80,145,l);
   if(first&&second)target=second.map((v,k)=>mix(v,first[k],mask));
   else if(first)weight=mask;else{target=second;weight=1-mask;}
   shade=Math.max(.35,Math.min(1.55,l/mix(53,195,mask)));
  }
  pixels[i]=mix(r,clamp(target[0]*shade),weight);
  pixels[i+1]=mix(g,clamp(target[1]*shade),weight);
  pixels[i+2]=mix(b,clamp(target[2]*shade),weight);
 }
 asset.ctx.putImageData(new ImageData(pixels,width,height),0,0);asset.texture.needsUpdate=true;
}
function transform(x,y,z,kind,config){
 if(kind==='hair'){
  const fall=1-smooth(1.56,1.8,y);
  const volume=1+(config.hairVolume/100-1)*(1-smooth(1.45,1.70,y));
  return [x*volume,y-(config.hairLength/100-1)*(1.81-y)*fall,z];
 }
 const overall=1+(config.faceWidth/100-1)*smooth(1.52,1.61,y);
 const jaw=1+(config.jawWidth/100-1)*smooth(1.57,1.63,y)*(1-smooth(1.69,1.765,y));
 const vertical=1+(config.faceLength/100-1)*smooth(1.56,1.64,y)*(1-smooth(1.71,1.77,y));
 return [x*overall*jaw,1.735+(y-1.735)*vertical,z];
}
function deform(entry,config){
 const {geometry,base,morphs,normals,kind}=entry,arr=geometry.attributes.position.array;
 for(let i=0;i<base.length;i+=3){const p=transform(base[i],base[i+1],base[i+2],kind,config);arr.set(p,i);}
 geometry.attributes.position.needsUpdate=true;
 for(let m=0;m<morphs.length;m++){
  const original=morphs[m],attribute=geometry.morphAttributes.position[m],out=attribute.array;
  for(let i=0;i<base.length;i+=3){
   const p=transform(base[i]+original[i],base[i+1]+original[i+1],base[i+2]+original[i+2],kind,config);
   out[i]=p[0]-arr[i];out[i+1]=p[1]-arr[i+1];out[i+2]=p[2]-arr[i+2];
  }attribute.needsUpdate=true;
 }
 if(normals&&geometry.attributes.normal){
  const out=geometry.attributes.normal.array,eps=.0001;
  for(let i=0;i<base.length;i+=3){
   const x=base[i],y=base[i+1],z=base[i+2],p=transform(x,y,z,kind,config),dx=transform(x+eps,y,z,kind,config),dy=transform(x,y+eps,z,kind,config);
   const sx=Math.max(.05,(dx[0]-p[0])/eps),sy=Math.max(.05,(dy[1]-p[1])/eps),xy=(dy[0]-p[0])/eps;
   const nx=normals[i]/sx,ny=(normals[i+1]-xy*nx)/sy,nz=normals[i+2],length=Math.hypot(nx,ny,nz)||1;
   out[i]=nx/length;out[i+1]=ny/length;out[i+2]=nz/length;
  }geometry.attributes.normal.needsUpdate=true;
 }
 geometry.computeBoundingBox();geometry.computeBoundingSphere();
}
export function attachEditor(head,container){
 let config={...defaults};try{config={...defaults,...JSON.parse(localStorage.getItem('iga-appearance')||'{}')};}catch{}
 const textures={},entries=[];
 const match=/^(Head_Mesh|Eye_Mesh|EyeAO_Mesh|Eyelash_Mesh|Teeth_Mesh|Tongue_Mesh|avaturn_hair_[01])$/;
 head.armature.traverse(object=>{
  if(!object.isMesh)return;
  const mat=object.material,kind=mat.name==='Eyes'?'eyes':mat.name.includes('avaturn_hair')?'hair':mat.name==='avaturn_look_0_material'?'shirt':null;
  if(kind&&mat.map?.image){if(!textures[kind])textures[kind]=imageAsset(mat.map);mat.map=textures[kind].texture;mat.needsUpdate=true;}
  if(match.test(object.name)){
   const geometry=object.geometry;
   entries.push({geometry,kind:object.name.startsWith('avaturn_hair')?'hair':'face',base:geometry.attributes.position.array.slice(),morphs:(geometry.morphAttributes.position||[]).map(attr=>attr.array.slice()),normals:geometry.attributes.normal?.array.slice()});
  }
 });
 const persist=()=>localStorage.setItem('iga-appearance',JSON.stringify(config));
 function applyColors(){for(const [kind,asset] of Object.entries(textures))recolor(asset,kind,config);}
 function applyShape(){for(const entry of entries)deform(entry,config);}
 function update(){applyColors();applyShape();persist();}
 function controlColor(key){
  const row=document.createElement('div');row.className='avatar-color';const label=document.createElement('label');label.textContent=labels[key];
  const select=document.createElement('select');select.setAttribute('aria-label',labels[key]);
  for(const [name,value] of colors[key]){const opt=document.createElement('option');opt.value=value;opt.textContent=name;select.append(opt);}
  const custom=document.createElement('option');custom.value='custom';custom.textContent='Własny';select.append(custom);
  select.value=colors[key].some(([,v])=>v===config[key])?config[key]:'custom';
  const picker=document.createElement('input');picker.type='color';picker.value=config[key]||colors[key][1][1];picker.setAttribute('aria-label','Własny '+labels[key].toLowerCase());
  select.onchange=()=>{config[key]=select.value==='custom'?picker.value:select.value;if(config[key])picker.value=config[key];applyColors();persist();};
  picker.oninput=()=>{config[key]=picker.value;select.value='custom';applyColors();persist();};
  row.append(label,select,picker);container.append(row);
 }
 function controlShape(key){
  const row=document.createElement('div');row.className='trait';const label=document.createElement('label');label.textContent=labels[key];const output=document.createElement('output');output.textContent=config[key]+'%';label.append(output);
  const range=document.createElement('input');range.type='range';range.min=ranges[key][0];range.max=ranges[key][1];range.value=config[key];range.step='1';range.setAttribute('aria-label',labels[key]);
  range.oninput=()=>{config[key]=Number(range.value);output.textContent=range.value+'%';applyShape();persist();};
  row.append(label,range);container.append(row);
 }
 function render(){
  container.replaceChildren();for(const key of Object.keys(colors))controlColor(key);
  const row=document.createElement('div');row.className='avatar-color';const label=document.createElement('label');label.textContent='Wariant fryzury';
  const select=document.createElement('select');select.setAttribute('aria-label','Wariant fryzury');
  const presets={'Oryginalna':[100,100],'Krótsze fale':[72,95],'Długie fale':[125,100],'Pełniejsze fale':[103,122],'Węższe włosy':[95,82]};
  for(const [name,values] of Object.entries(presets)){const option=document.createElement('option');option.value=name;option.textContent=name;if(values[0]===config.hairLength&&values[1]===config.hairVolume)option.selected=true;select.append(option);}
  if(!Object.values(presets).some(([length,volume])=>length===config.hairLength&&volume===config.hairVolume)){const option=document.createElement('option');option.textContent='Własny';option.selected=true;option.disabled=true;select.append(option);}
  select.onchange=()=>{[config.hairLength,config.hairVolume]=presets[select.value];applyShape();persist();render();};
  row.append(label,select);container.append(row);
  for(const key of Object.keys(ranges))controlShape(key);
  const reset=document.createElement('button');reset.className='secondary';reset.textContent='Przywróć oryginalny wygląd';reset.onclick=()=>{config={...defaults};update();render();};container.append(reset);
 }
 render();update();
 return {getAppearance:()=>({...config}),reset:()=>{config={...defaults};update();render();}};
}
