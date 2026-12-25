// J2ME 播放器：内嵌 mac 原版 player.html（CheerpJ + freej2me-web），UI 全部沿用原自绘键盘

/**
 * @param {HTMLElement} container 播放容器
 * @param {string} romUrl jar 的 blob/网络地址
 * @param {string} title 游戏名
 */
export function launchJ2ME(container, romUrl, title) {
  container.innerHTML = '';
  const w = Math.max(window.innerWidth, window.innerHeight);
  const tablet = Math.min(window.innerWidth, window.innerHeight) >= 700;
  const qs = new URLSearchParams({
    rom: romUrl,
    name: title || '',
    mobile: tablet ? '' : '1',
  });
  if (tablet) qs.set('tablet', '1');

  const wrap = document.createElement('div');
  wrap.className = 'emu-j2me-wrap';
  wrap.style.cssText = 'position:relative;width:100%;height:100%;min-height:0;background:#222';

  const frame = document.createElement('iframe');
  frame.className = 'emu-j2me-frame';
  frame.setAttribute('allow', 'autoplay; fullscreen');
  frame.setAttribute('frameborder', '0');
  frame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;background:#222';
  frame.src = 'j2me/player.html?' + qs.toString();

  frame.addEventListener('load', () => console.log('[J2ME] player.html 已加载', w));
  wrap.appendChild(frame);
  container.appendChild(wrap);

  return {
    container,
    frame,
    destroy() {
      try { container.innerHTML = ''; } catch (_) {}
    },
  };
}
