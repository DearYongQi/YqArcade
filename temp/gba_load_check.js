(async()=>{
  await new Promise(r=>setTimeout(r,20000));
  document.querySelector('.emu-load-btn').click();
  await new Promise(r=>setTimeout(r,900));
  const name=document.querySelector('.emu-save-load-name');
  if(!name) return 'no-save';
  const label=name.textContent;
  name.click();
  await new Promise(r=>setTimeout(r,2500));
  const toast=(document.querySelector('.emu-toast')||{}).textContent||null;
  const cv=document.querySelector('.yq-mgba-canvas');
  return JSON.stringify({label:label,toast:toast,canvas:cv?cv.width+'x'+cv.height:null});
})()
