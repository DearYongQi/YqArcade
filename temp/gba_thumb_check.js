(async()=>{
  await new Promise(r=>setTimeout(r,18000));
  document.querySelector('.emu-save-btn').click();
  await new Promise(r=>setTimeout(r,700));
  let b=[...document.querySelectorAll('.emu-save-load-btn')][0];
  b.click(); await new Promise(r=>setTimeout(r,500));
  const ok=document.querySelector('.emu-slot-actions button');
  if(ok){ok.click();await new Promise(r=>setTimeout(r,1800));}
  else await new Promise(r=>setTimeout(r,1200));
  document.querySelector('.emu-save-close').click();
  await new Promise(r=>setTimeout(r,400));
  document.querySelector('.emu-load-btn').click();
  await new Promise(r=>setTimeout(r,900));
  const img=document.querySelector('img.emu-save-load-thumb');
  if(!img) return 'no-thumb';
  await new Promise(r=>{if(img.complete)r();else{img.onload=r;img.onerror=r;}});
  const c=document.createElement('canvas');
  c.width=img.naturalWidth||240;c.height=img.naturalHeight||160;
  const x=c.getContext('2d');x.drawImage(img,0,0);
  const d=x.getImageData(0,0,c.width,c.height).data;
  let nb=0;for(let i=0;i<d.length;i+=4){if(d[i]+d[i+1]+d[i+2]>24)nb++}
  return JSON.stringify({w:c.width,h:c.height,nonBlack:nb,total:d.length/4});
})()
