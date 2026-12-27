/* Read only the file items provided by an explicit paste into a message box. */
window.Screenshots=(()=>{
 const limit=12000000;
 function load(file){
   return new Promise((ok,fail)=>{
     const reader=new FileReader();
     reader.onerror=()=>fail(Error('Could not read the pasted image.'));
     reader.onload=()=>ok(reader.result);
     reader.readAsDataURL(file);
   });
 }
 async function convert(file){
   if(file.size>limit)throw Error('Paste an image no larger than 12 MB.');
   const img=await createImageBitmap(file);
   try{
    if(img.width*img.height>32000000)throw Error('Paste a screenshot up to 32 megapixels.');
    let png=file;
    if(file.type!=='image/png'){
     const surface=document.createElement('canvas');
     surface.width=img.width;surface.height=img.height;
     surface.getContext('2d').drawImage(img,0,0);
     png=await new Promise(done=>surface.toBlob(done,'image/png'));
    }
    if(!png||png.size>limit)throw Error('This screenshot exceeds 12 MB as PNG.');
    return {name:'Screenshot.png',width:img.width,height:img.height,size:png.size,paste:await load(png)};
   }finally{img.close()}
 }
 function enable(input,draft,refresh,notify){
   async function paste(imageOnly){
     if(draft.sending||draft.loading||input.readOnly)return;
     const start=input.selectionStart,end=input.selectionEnd,before=input.value;
     draft.loading=1;refresh();
     try {
       const item=await call('paste',{imageOnly});
       if(item.text!=null){
         if(!item.text)return;
         // The native clipboard may return after a correction or a chat switch.
         // The old range no longer belongs to the current editor in either case.
         if(!input.isConnected||input.readOnly||input.value!==before||
            input.selectionStart!==start||input.selectionEnd!==end)
           throw Error('The draft changed before the paste arrived. Paste again at the new position.');
         const text=item.text;
         if(text.length>input.maxLength-before.length+end-start)
           throw Error('This paste exceeds the message limit. Paste a smaller selection.');
         if(document.activeElement===input&&document.execCommand('insertText',false,text))return;
         input.setRangeText(text,start,end,'end');input.dispatchEvent(new Event('input'));
       }else{
         if(draft.attachments.length>=8)throw Error('Attach up to eight files at a time.');
         if(draft.attachments.reduce((s,f)=>s+(f.paste?f.size:0),item.size)>24000000)
           throw Error('Keep pasted screenshots under 24 MB per message.');
         draft.attachments.push(item);
       }
     }catch(err){notify(err.message||'Unable to paste.')}
     finally{draft.loading=0;refresh()}
   }
   input.addEventListener('keydown',e=>{
     if(e.isTrusted&&!e.isComposing&&((e.ctrlKey&&!e.altKey&&e.code==='KeyV')||(e.shiftKey&&e.key==='Insert'))){
       e.preventDefault();if(!e.repeat)paste(false);
     }
   });
   input.addEventListener('paste',async e=>{
     const files=Array.from(e.clipboardData?.files||[]).filter(f=>/^image\/(png|jpe?g|webp|bmp)$/i.test(f.type));
     if(!files.length)return;
     e.preventDefault();
     if(draft.sending||draft.loading||input.readOnly||input.hidden)return;
     if(draft.attachments.length+files.length+(draft.loading||0)>8)return notify('Attach up to eight files at a time.');
     draft.loading=(draft.loading||0)+files.length;refresh();
     try{
       const ready=[];
       for(const file of files)ready.push(await convert(file));
       if([...draft.attachments,...ready].reduce((s,f)=>s+(f.paste?f.size:0),0)>24000000)
         throw Error('Keep pasted screenshots under 24 MB per message.');
       draft.attachments.push(...ready);
     }catch(err){notify(err.message||'Unable to paste this image.')}
     finally{draft.loading-=files.length;refresh()}
   });
   return ()=>paste(true);
 }
 function owns(file){return file?.paste||file?.screenshot===true&&/^Screenshot-[a-f0-9]{32}\.png$/.test(file.name)}
 function open(file){
   const box=document.createElement('dialog'),pic=new Image(),bar=document.createElement('header');
   const close=document.createElement('button'),zoom=document.createElement('button');
   const area=document.createElement('div');
   box.className='shotViewer';pic.alt='Pasted screenshot';
   bar.append('Screenshot',zoom,close);
   zoom.textContent='Actual size';close.textContent='Close';
   zoom.onclick=()=>{zoom.textContent=area.classList.toggle('actual')?'Fit to window':'Actual size'};
   close.onclick=()=>box.close();pic.onclick=zoom.onclick;area.append(pic);
   box.append(bar,area);document.body.append(box);
   box.addEventListener('close',()=>box.remove());
   box.addEventListener('keydown',e=>e.stopPropagation());
   box.onclick=e=>{if(e.target===box||e.target===area)box.close()};
   box.showModal();
   if(file.paste)pic.src=file.paste;
   else call('screenshot',{name:file.name,full:true}).then(data=>pic.src=data).catch(err=>{box.close();toast(err.message)});
 }
 // Keep the same decoded image when receipts or activity rebuild a list.
 // Each pool belongs to one synchronous render and releases unused tiles.
 function reuse(container){
   const pool=new Map();
   for(const tile of container.querySelectorAll('.shotTile[data-saved-image]')){
     if(tile.querySelector('.missing'))continue;
     const name=tile.dataset.savedImage;
     if(!pool.has(name))pool.set(name,[]);
     pool.get(name).push(tile);
   }
   return pool;
 }
 function tile(file,remove,pool){
   const saved=!remove&&!file.paste&&owns(file);
   const prior=saved&&pool?.get(file.name)?.pop();
   if(prior)return prior;
   const wrap=document.createElement('div'),btn=document.createElement('button'),image=new Image();
   if(saved)wrap.dataset.savedImage=file.name;
   wrap.className='shotTile'+(remove?' unsent':'');
   btn.type='button';btn.className='shotImage';btn.title='Enlarge screenshot';
   image.alt='Screenshot';image.decoding='async';
   const w=Number(file.width),h=Number(file.height);
   btn.style.aspectRatio=(w>0&&h>0)?w+'/'+h:'1.6';
   btn.onclick=()=>open(file);btn.append(image);wrap.append(btn);
   if(file.paste)image.src=file.paste;
   else {
    const observe=new IntersectionObserver(entries=>{
      if(!entries.some(item=>item.isIntersecting))return;
      observe.disconnect();
      call('screenshot',{name:file.name}).then(data=>image.src=data).catch(()=>{
        btn.disabled=true;btn.classList.add('missing');btn.textContent='Screenshot unavailable';
      });
    });
    observe.observe(btn);
   }
   if(remove){
    const cancel=document.createElement('button');
    cancel.type='button';cancel.title='Remove screenshot';cancel.setAttribute('aria-label',cancel.title);
    cancel.textContent='×';cancel.onclick=remove;wrap.append(cancel);
   }
   return wrap;
 }
 return {enable,owns,tile,reuse};
})();
