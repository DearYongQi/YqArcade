import { LibMedia } from "../libmedia/libmedia.js";
import { LibMidi, createUnlockingAudioContext } from "../libmidi/libmidi.js";
import { codeMap, getMappedCode } from "./key.js";
import { EventQueue } from "./eventqueue.js";
import { initKbdListeners, setKbdHandler, kbdWidth, kbdHeight, setKbdSize } from "./screenKbd.js";

import canvasFontNatives from "../libjs/libcanvasfont.js";
import canvasGraphicsNatives from "../libjs/libcanvasgraphics.js";
import gles2Natives from "../libjs/libgles2.js";
import jsReferenceNatives from "../libjs/libjsreference.js";
import mediaBridgeNatives from "../libjs/libmediabridge.js";
import midiBridgeNatives from "../libjs/libmidibridge.js";

// ===== 诊断日志（排查 J2ME 加载问题用）=====
console.log('[J2ME] main.js 已加载，开始初始化');
window.addEventListener('error', e => {
    console.error('[J2ME] 全局资源加载错误:', e.message, '| 文件:', e.filename, '| 行:', e.lineno);
});
window.addEventListener('unhandledrejection', e => {
    console.error('[J2ME] 未处理的 Promise 拒绝:', e.reason);
});

const evtQueue = new EventQueue();
const sp = new URLSearchParams(location.search);

const cheerpjWebRoot = location.pathname.replace(/\/[^/]*$/,'');

let isMobile = sp.get('mobile');
let isTablet = sp.get('tablet');

let display = null;
let screenCtx = null;

let fractionScale = sp.get('fractionScale') !== null ? sp.get('fractionScale') : 
    (localStorage && localStorage.getItem("pl.zb3.freej2me.fractionScale") !== null 
        ? localStorage.getItem("pl.zb3.freej2me.fractionScale") === "true" 
        : true);
let scaleSet = false;

// 自绘键盘布局兜底：CheerpJ 启动前/失败后也必须让左右键区显示出来
function applyKbdLayoutEarly() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const spNow = new URLSearchParams(location.search);
    const tablet = spNow.get('tablet') || Math.min(w, h) >= 700;
    document.body.classList.toggle('kbd-tablet', !!tablet);
    if (!tablet) {
        document.body.classList.toggle('kbd-landscape', w > h);
        document.body.classList.toggle('kbd-portrait', w <= h);
    } else {
        document.body.classList.remove('kbd-landscape', 'kbd-portrait');
    }
    console.log('[J2ME] 自绘键盘布局: ' + (tablet ? 'tablet' : (w > h ? 'landscape' : 'portrait')));
}
applyKbdLayoutEarly();
window.addEventListener('resize', applyKbdLayoutEarly);
window.addEventListener('orientationchange', applyKbdLayoutEarly);

// KeyRepeatManager 注释：改为简单直通，去除连发/长按逻辑排查卡顿
const keyRepeatManager = {
    listener: null,
    register(cb) { this.listener = cb; },
    post(isDown, key, args) {
        if (!this.listener) return;
        this.listener(isDown ? 'down' : 'up', key, args);
    }
};
let useFlag = 0;
const MODE_NAMES = ['P', 'N', 'E', 'S', 'M'];

let restartArgs = null;

// ============================================================
// Loading Progress Bar + Multi-Character Pixel Animation
// ============================================================

const SPRITE_W = 12;
const SPRITE_H = 16;
const SPRITE_SCALE = 2;

// Character 0: Mario — gold hair, red hat, red overalls
const MARIO_COLORS = [
    null, '#E02020', '#FFD700', '#FCA044', '#D02020', '#804000', '#FFFFFF'
];
const MARIO_FRAMES = [
    [0,0,0,0,1,1,1,0,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,2,2,2,3,3,3,0,0,0,0,0,0,2,6,2,3,6,3,3,0,0,0,0,0,2,2,3,3,3,3,0,0,0,0,0,0,0,4,4,4,4,4,4,0,0,0,0,0,4,4,4,4,4,4,4,4,0,0,0,0,4,4,4,4,4,4,4,4,0,0,0,0,4,4,4,0,4,4,4,4,0,0,0,0,4,4,0,0,0,4,4,4,0,0,0,0,0,0,3,3,3,0,0,0,0,0,0,0,0,3,3,0,3,3,0,0,0,0,0,0,5,5,0,0,0,5,5,0,0,0,0,5,5,5,5,0,5,5,5,5,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,1,1,1,0,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,2,2,2,3,3,3,0,0,0,0,0,0,2,6,2,3,6,3,3,0,0,0,0,0,2,2,3,3,3,3,0,0,0,0,0,0,0,4,4,4,4,4,4,0,0,0,0,0,4,4,4,4,4,4,4,4,0,0,0,0,4,4,4,4,4,4,4,4,0,0,0,0,4,4,4,4,4,4,4,4,0,0,0,0,4,4,0,4,4,0,4,4,0,0,0,0,0,0,3,3,3,3,0,0,0,0,0,0,0,3,3,0,0,3,3,0,0,0,0,0,5,5,0,0,0,0,5,5,0,0,0,5,5,5,5,0,0,5,5,5,5,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,1,1,1,1,1,0,0,0,0,0,0,0,2,2,3,3,3,0,0,0,0,0,0,0,2,6,3,2,6,3,0,0,0,0,0,0,2,2,3,3,2,3,0,0,0,0,0,0,4,4,4,4,4,4,0,0,0,0,0,4,4,4,4,4,4,4,4,0,0,0,0,4,4,4,4,4,4,4,4,0,0,0,0,4,4,4,4,0,4,4,4,0,0,0,0,4,4,4,0,0,0,4,4,0,0,0,0,0,0,3,3,3,0,0,0,0,0,0,0,0,3,3,0,3,3,0,0,0,0,0,0,0,5,5,0,0,5,5,0,0,0,0,0,5,5,5,5,0,5,5,5,5,0,0,0,0,0,0,0,0,0,0,0,0,0],
];

// Character 1: Princess Peach — pink dress, blonde hair, crown
const PEACH_COLORS = [
    null, '#FF90B0', '#FFD700', '#FCA044', '#FF4080', '#E02020', '#FFFFFF', '#FFD700'
];
const PEACH_FRAMES = [
    [0,0,0,7,7,0,0,7,7,0,0,0,0,0,0,7,7,7,7,7,7,0,0,0,0,0,2,2,3,3,3,2,2,0,0,0,0,2,2,2,3,3,3,2,2,2,0,0,0,2,2,2,6,3,6,2,2,2,0,0,0,2,2,2,3,3,3,2,2,2,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,1,4,1,1,4,1,1,0,0,0,0,0,1,4,4,4,4,4,1,0,0,0,0,0,4,4,4,4,4,4,4,0,0,0,0,0,4,4,4,4,4,4,4,0,0,0,0,0,4,4,0,4,4,0,4,0,0,0,0,0,0,0,3,3,3,0,0,0,0,0,0,0,0,3,3,0,3,3,0,0,0,0,0,0,5,5,0,0,0,5,5,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,7,7,0,0,7,7,0,0,0,0,0,0,7,7,7,7,7,7,0,0,0,0,0,2,2,3,3,3,2,2,0,0,0,0,2,2,2,3,3,3,2,2,2,0,0,0,2,2,2,6,3,6,2,2,2,0,0,0,2,2,2,3,3,3,2,2,2,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,1,4,1,1,4,1,1,0,0,0,0,0,1,4,4,4,4,4,1,0,0,0,0,0,4,4,4,4,4,4,4,0,0,0,0,0,4,4,4,4,4,4,4,0,0,0,0,0,4,4,4,4,4,4,4,0,0,0,0,0,0,0,3,3,3,3,0,0,0,0,0,0,0,3,3,0,0,3,3,0,0,0,0,0,5,5,0,0,0,0,5,5,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,7,7,7,7,0,0,0,0,0,0,0,7,7,7,7,7,7,0,0,0,0,0,0,2,2,3,3,3,2,2,0,0,0,0,2,2,2,3,3,3,2,2,2,0,0,0,2,2,6,3,2,6,2,2,2,0,0,0,2,2,2,3,2,2,2,2,0,0,0,0,0,1,1,1,1,1,0,0,0,0,0,0,0,1,4,1,1,4,1,0,0,0,0,0,0,4,4,4,4,4,1,0,0,0,0,0,0,4,4,4,4,4,4,0,0,0,0,0,0,4,4,4,4,4,4,0,0,0,0,0,0,4,4,0,4,4,0,4,0,0,0,0,0,0,3,3,3,0,0,0,0,0,0,0,0,3,3,0,3,3,0,0,0,0,0,0,0,5,5,0,0,5,5,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
];

// Character 2: Luigi — green hat/shirt, brown hair, blue overalls
const LUIGI_COLORS = [
    null, '#20C020', '#804000', '#FCA044', '#2040E0', '#804000', '#FFFFFF'
];
const LUIGI_FRAMES = [
    [0,0,0,0,1,1,1,0,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,2,2,2,3,3,3,0,0,0,0,0,0,2,6,2,3,6,3,3,0,0,0,0,0,2,2,3,3,3,3,0,0,0,0,0,0,0,4,4,4,4,4,4,0,0,0,0,0,4,4,4,4,4,4,4,4,0,0,0,0,4,4,4,4,4,4,4,4,0,0,0,0,4,4,4,0,4,4,4,4,0,0,0,0,4,4,0,0,0,4,4,4,0,0,0,0,0,0,3,3,3,0,0,0,0,0,0,0,0,3,3,0,3,3,0,0,0,0,0,0,5,5,0,0,0,5,5,0,0,0,0,5,5,5,5,0,5,5,5,5,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,1,1,1,0,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,2,2,2,3,3,3,0,0,0,0,0,0,2,6,2,3,6,3,3,0,0,0,0,0,2,2,3,3,3,3,0,0,0,0,0,0,0,4,4,4,4,4,4,0,0,0,0,0,4,4,4,4,4,4,4,4,0,0,0,0,4,4,4,4,4,4,4,4,0,0,0,0,4,4,4,4,4,4,4,4,0,0,0,0,4,4,0,4,4,0,4,4,0,0,0,0,0,0,3,3,3,3,0,0,0,0,0,0,0,3,3,0,0,3,3,0,0,0,0,0,5,5,0,0,0,0,5,5,0,0,0,5,5,5,5,0,0,5,5,5,5,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,1,1,1,1,1,0,0,0,0,0,0,0,2,2,3,3,3,0,0,0,0,0,0,0,2,6,3,2,6,3,0,0,0,0,0,0,2,2,3,3,2,3,0,0,0,0,0,0,4,4,4,4,4,4,0,0,0,0,0,4,4,4,4,4,4,4,4,0,0,0,0,4,4,4,4,4,4,4,4,0,0,0,0,4,4,4,4,0,4,4,4,0,0,0,0,4,4,4,0,0,0,4,4,0,0,0,0,0,0,3,3,3,0,0,0,0,0,0,0,0,3,3,0,3,3,0,0,0,0,0,0,0,5,5,0,0,5,5,0,0,0,0,0,5,5,5,5,0,5,5,5,5,0,0,0,0,0,0,0,0,0,0,0,0,0],
];

// Character 3: Bowser — green head with horns, orange spiked shell
const BOWSER_COLORS = [
    null, '#FF8800', '#20C020', '#FFFFFF', '#E02020', '#FFD700', '#804000'
];
const BOWSER_FRAMES = [
    [0,0,0,0,4,4,4,4,0,0,0,0,0,0,0,4,4,4,4,4,4,0,0,0,0,0,0,2,2,2,2,2,2,0,0,0,0,0,2,2,3,2,2,3,2,2,0,0,0,0,2,2,2,2,2,2,2,2,0,0,0,0,0,2,2,2,2,2,2,0,0,0,0,0,1,1,1,1,1,1,1,1,0,0,0,1,1,1,5,1,1,5,1,1,1,0,0,1,1,1,1,1,1,1,1,1,1,0,0,1,6,1,1,3,3,1,1,6,1,0,0,0,1,1,3,3,3,3,1,1,0,0,0,0,1,1,1,3,3,1,1,1,0,0,0,0,1,1,1,1,1,1,1,1,0,0,0,0,6,6,0,0,6,6,0,6,6,0,0,0,6,6,0,0,6,6,0,6,6,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,4,4,4,4,0,0,0,0,0,0,0,4,4,4,4,4,4,0,0,0,0,0,0,2,2,2,2,2,2,0,0,0,0,0,2,2,3,2,2,3,2,2,0,0,0,0,2,2,2,2,2,2,2,2,0,0,0,0,0,2,2,2,2,2,2,0,0,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,1,1,5,1,1,5,1,1,1,0,0,0,1,1,1,1,1,1,1,1,1,0,0,0,1,6,1,1,3,1,1,6,1,0,0,0,0,1,1,3,3,3,1,1,0,0,0,0,0,1,1,3,3,1,1,1,0,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,6,6,0,0,6,6,6,6,0,0,0,0,6,6,0,0,0,0,6,6,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,4,4,4,4,0,0,0,0,0,0,0,4,4,4,4,4,4,0,0,0,0,0,0,2,2,2,2,2,2,0,0,0,0,0,2,2,3,2,2,3,2,2,0,0,0,0,2,2,2,2,2,2,2,2,0,0,0,0,0,2,2,2,2,2,2,0,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,1,1,1,5,1,1,5,1,1,0,0,0,1,1,1,1,1,1,1,1,1,0,0,0,1,6,1,1,3,3,1,1,6,1,0,0,0,1,1,3,3,3,3,1,1,0,0,0,0,1,1,1,3,3,1,1,1,0,0,0,0,1,1,1,1,1,1,1,1,0,0,0,6,6,0,0,6,6,0,0,6,6,0,0,6,6,0,0,6,6,0,0,6,6,0,0,0,0,0,0,0,0,0,0,0,0,0],
];

// Character 4: Goomba — brown mushroom, angry eyes, stubby feet
const GOOMBA_COLORS = [
    null, '#8B4513', '#D2A060', '#000000', '#654321'
];
const GOOMBA_FRAMES = [
    [0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,1,1,1,1,1,1,1,1,0,0,0,1,1,1,1,1,1,1,1,1,1,0,0,1,2,2,2,2,2,2,2,2,1,0,0,1,2,2,3,2,2,3,2,2,1,0,0,1,2,2,2,2,2,2,2,2,1,0,0,0,1,2,2,3,3,2,2,1,0,0,0,0,1,2,2,2,2,2,2,1,0,0,0,0,0,1,1,2,2,2,2,1,1,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,0,1,1,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,1,1,1,1,1,1,1,1,0,0,0,1,1,1,1,1,1,1,1,1,1,0,0,1,2,2,2,2,2,2,2,2,1,0,0,1,2,2,3,2,2,3,2,2,1,0,0,1,2,2,2,2,2,2,2,2,1,0,0,0,1,2,2,3,3,2,2,1,0,0,0,0,1,2,2,2,2,2,2,1,0,0,0,0,0,1,1,2,2,2,2,1,1,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,0,4,4,0,0,4,4,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,1,1,1,1,1,1,1,1,0,0,0,1,1,1,1,1,1,1,1,1,1,0,0,1,2,2,2,2,2,2,2,2,1,0,0,1,2,2,3,2,2,3,2,2,1,0,0,1,2,2,2,2,2,2,2,2,1,0,0,0,1,2,2,3,3,2,2,1,0,0,0,0,1,2,2,2,2,2,2,1,0,0,0,0,0,1,1,2,2,2,2,1,1,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,4,4,0,0,4,4,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
];

const CHARACTERS = [
    { name: 'mario',  colors: MARIO_COLORS,  frames: MARIO_FRAMES },
    { name: 'peach',  colors: PEACH_COLORS,  frames: PEACH_FRAMES },
    { name: 'luigi',  colors: LUIGI_COLORS,  frames: LUIGI_FRAMES },
    { name: 'bowser', colors: BOWSER_COLORS, frames: BOWSER_FRAMES },
    { name: 'goomba', colors: GOOMBA_COLORS, frames: GOOMBA_FRAMES },
];

const MARIO_FRAME_INTERVAL = 150;
const LOADING_DURATION = 30000;

let spriteCtx = null;
let spriteCanvas = null;
let currentChar = null;
let spriteFrame = 0;
let spriteLastFrameTime = 0;
let loadingProgress = 0;
let loadingAnimId = null;
let loadingStartTime = 0;

function initSpriteCanvas() {
    spriteCanvas = document.getElementById('loading-mario');
    if (!spriteCanvas) return;
    spriteCtx = spriteCanvas.getContext('2d');
    spriteCtx.imageSmoothingEnabled = false;
}

function drawSprite(frameIdx) {
    if (!spriteCtx || !currentChar) return;
    const frame = currentChar.frames[frameIdx];
    const ctx = spriteCtx;
    const s = SPRITE_SCALE;

    ctx.clearRect(0, 0, SPRITE_W * s, SPRITE_H * s);
    for (let y = 0; y < SPRITE_H; y++) {
        for (let x = 0; x < SPRITE_W; x++) {
            const ci = frame[y * SPRITE_W + x];
            if (ci === 0) continue;
            ctx.fillStyle = currentChar.colors[ci];
            ctx.fillRect(x * s, y * s, s, s);
        }
    }
}

function positionSprite() {
    if (!spriteCanvas) return;
    const progressBar = document.getElementById('loading-progress-bar');
    const progressRow = document.getElementById('loading-progress-row');
    if (!progressBar || !progressRow) return;

    const barRect = progressBar.getBoundingClientRect();
    const rowRect = progressRow.getBoundingClientRect();
    const fillPct = loadingProgress / 100;
    const barInnerW = barRect.width - 4;
    const px = barRect.left - rowRect.left + 2 + barInnerW * fillPct - SPRITE_W;
    const py = (barRect.height - SPRITE_H * SPRITE_SCALE) / 2;

    spriteCanvas.style.left = px + 'px';
    spriteCanvas.style.top = py + 'px';
}

function startLoadingAnimation() {
    currentChar = CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)];
    initSpriteCanvas();
    loadingStartTime = performance.now();
    loadingProgress = 0;
    spriteFrame = 0;
    spriteLastFrameTime = 0;

    const fill = document.getElementById('loading-progress-fill');
    if (fill) fill.style.width = '0%';
    drawSprite(0);
    positionSprite();
    loadingAnimId = requestAnimationFrame(updateLoadingAnim);
}

function updateLoadingAnim(ts) {
    const fill = document.getElementById('loading-progress-fill');
    if (!fill) return;

    const elapsed = ts - loadingStartTime;
    const targetPct = Math.min(95, (elapsed / LOADING_DURATION) * 95);

    if (targetPct > loadingProgress) {
        loadingProgress = targetPct;
        fill.style.width = loadingProgress + '%';
        positionSprite();
    }

    if (ts - spriteLastFrameTime >= MARIO_FRAME_INTERVAL) {
        spriteFrame = (spriteFrame + 1) % 3;
        drawSprite(spriteFrame);
        spriteLastFrameTime = ts;
    }

    loadingAnimId = requestAnimationFrame(updateLoadingAnim);
}

function completeLoadingAnimation() {
    if (!currentChar) return Promise.resolve();

    return new Promise(resolve => {
        function finishStep() {
            if (loadingProgress < 100) {
                loadingProgress = Math.min(100, loadingProgress + 5);
                const fill = document.getElementById('loading-progress-fill');
                if (fill) fill.style.width = loadingProgress + '%';
                positionSprite();
                spriteFrame = (spriteFrame + 1) % 3;
                drawSprite(spriteFrame);
                requestAnimationFrame(finishStep);
            } else {
                if (loadingAnimId) {
                    cancelAnimationFrame(loadingAnimId);
                    loadingAnimId = null;
                }
                const loading = document.getElementById('loading');
                loading.classList.add('fade-out');
                setTimeout(() => {
                    loading.hidden = true;
                    loading.classList.remove('fade-out');
                    const fill = document.getElementById('loading-progress-fill');
                    if (fill) fill.style.width = '0%';
                    loadingProgress = 0;
                    currentChar = null;
                    resolve();
                }, 500);
            }
        }

        if (loadingAnimId) cancelAnimationFrame(loadingAnimId);
        requestAnimationFrame(finishStep);
    });
}

window.evtQueue = evtQueue;

function showModeIndicator(modeName) {
    let el = document.getElementById('mode-indicator');
    if (!el) {
        el = document.createElement('div');
        el.id = 'mode-indicator';
        el.className = 'mode-indicator';
        document.body.appendChild(el);
    }
    el.textContent = 'Mode: ' + modeName;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 1500);
}

function autoscale() {
    if (!scaleSet) return;

    let screenWidth = window.innerWidth;
    let screenHeight = window.innerHeight;

    if (isTablet) {
        document.body.classList.add('kbd-tablet');
        document.body.classList.remove('kbd-portrait', 'kbd-landscape');
    } else if (isMobile) {
        if (screenWidth > screenHeight) {
            document.body.classList.add('kbd-landscape');
            document.body.classList.remove('kbd-portrait');
            screenWidth = screenWidth - 2*kbdWidth;
        } else {
            document.body.classList.add('kbd-portrait');
            document.body.classList.remove('kbd-landscape');
            screenHeight = screenHeight - kbdHeight;
        }
    }

    let scale = Math.min(
        screenWidth/screenCtx.canvas.width,
        screenHeight/screenCtx.canvas.height
    );

    if (!fractionScale) {
        scale = scale|0;
    }

    display.style.zoom = scale;
}

function setListeners() {
    // 非安全上下文（局域网 http://192.168.x.x）下的 iframe：焦点锁在 iframe 内时，
    // 浏览器不再向 iframe 派发键盘事件，父窗口捕获阶段也收不到（事件不跨 document 传播）。
    // 方案B 已由父页面捕获阶段 postMessage 回传键盘；这里把「焦点让渡」给父文档，
    // 保证父窗口捕获监听稳定收到 keydown → j2me-key 代理。
    const insecureIframe = !window.isSecureContext && window.parent !== window;
    function focusDisplay() {
        if (insecureIframe) {
            // 让焦点回到父文档，避免 iframe 抢焦点导致键盘两侧皆失效
            try { if (window.parent) window.parent.focus(); } catch (e) {}
            try { if (document.activeElement) document.activeElement.blur(); } catch (e) {}
        } else {
            display.focus();
        }
    }

    let mouseDown = false;
    let noMouse = false;

    // 虚拟键盘 → symbol（必须传 string，CheerpJ 才能转 Java char）
    const kbdSymbolMap = {
        'Digit0':'0','Digit1':'1','Digit2':'2','Digit3':'3','Digit4':'4',
        'Digit5':'5','Digit6':'6','Digit7':'7','Digit8':'8','Digit9':'9',
        'Numpad0':'0','Numpad1':'1','Numpad2':'2','Numpad3':'3','Numpad4':'4',
        'Numpad5':'5','Numpad6':'6','Numpad7':'7','Numpad8':'8','Numpad9':'9',
        'NumpadMultiply':'*','NumpadDivide':'#',
    };

    setKbdHandler((isDown, key) => {
        const symbol = kbdSymbolMap[key] || '\x00';
        keyRepeatManager.post(isDown, key, {symbol, ctrlKey: false, shiftKey: false});
    });

    function handleKeyEvent(e) {
        const isDown = e.type === 'keydown';
        const remap = window.customRemap || {};
        const code = remap[e.code] || e.code;

        if (codeMap[code]) {
            // 被掉包过的键统一传 \x00，原键字符键传 e.key
            const symbol = (code !== e.code) ? '\x00' : (e.key.length === 1 ? e.key : '\x00');
            keyRepeatManager.post(isDown, code, {
                symbol,
                ctrlKey: e.ctrlKey,
                shiftKey: e.shiftKey
            })
        }
        e.preventDefault();
    }

    // 方案B：父窗口键盘代理入口 —— 复用 handleKeyEvent 同一灌入路径
    // 非安全上下文（局域网 http）下 iframe 收不到键盘事件，由父页面捕获阶段
    // 经 postMessage(type:'j2me-key') 转发过来，构造伪事件喂给 handleKeyEvent。
    window.__j2meProxyKey = function (isDown, code, key, ctrlKey, shiftKey) {
        handleKeyEvent({
            type: isDown ? 'keydown' : 'keyup',
            code,
            key,
            ctrlKey,
            shiftKey,
            preventDefault: () => {}
        });
    };

    display.addEventListener('keydown', handleKeyEvent);
    display.addEventListener('keyup', handleKeyEvent);

    keyRepeatManager.register((kind, key, args) => {
        if (kind === 'up' || kind === 'down') {
            // Map numpad to arrow keys for direction control
            const numpadToArrow = {
                'Numpad8': 'ArrowUp', 'Numpad2': 'ArrowDown',
                'Numpad4': 'ArrowLeft', 'Numpad6': 'ArrowRight',
                'Numpad5': 'Enter'
            };
            const mappedKey = numpadToArrow[key] || key;
            const platformCode = codeMap[mappedKey];
            if (platformCode) {
                const codeVal = getMappedCode(platformCode, useFlag);
                evtQueue.queueEvent({
                    kind: kind === 'up' ? 'keyup' : 'keydown',
                    args: [codeVal, args.symbol, args.ctrlKey, args.shiftKey]
                });
            }
        } else if (kind === 'click') {
            // click handled silently
        }
    });

    // 手柄轮询直接入口（绕过 KeyboardEvent dispatch）
    window.postGamepadKey = function (isDown, code) {
        if (codeMap[code]) {
            keyRepeatManager.post(isDown, code, {
                symbol: '\x00',
                ctrlKey: false,
                shiftKey: false
            });
        }
    };

    display.addEventListener('mousedown', async e => {
        focusDisplay();
        if (noMouse) return;

        evtQueue.queueEvent({
            kind: 'pointerpressed',
            x: e.offsetX / display.currentCSSZoom | 0,
            y: e.offsetY / display.currentCSSZoom | 0,
        });

        mouseDown = true;

        e.preventDefault();
    });

    display.addEventListener('mousemove', async e => {
        if (noMouse) return;
        if (!mouseDown) return;

        evtQueue.queueEvent({
            kind: 'pointerdragged',
            x: e.offsetX / display.currentCSSZoom | 0,
            y: e.offsetY / display.currentCSSZoom | 0,
        });

        e.preventDefault();
    });

    document.addEventListener('mouseup', async e => {
        if (noMouse) return;
        if (!mouseDown) return;

        mouseDown = false;

        evtQueue.queueEvent({
            kind: 'pointerreleased',
            x: (e.pageX - display.offsetLeft) / display.currentCSSZoom | 0,
            y: (e.pageY - display.offsetTop) / display.currentCSSZoom | 0,
        });

        e.preventDefault();
    });


    display.addEventListener('touchstart', async e => {
        focusDisplay();
        noMouse = true;

        evtQueue.queueEvent({
            kind: 'pointerpressed',
            x: (e.changedTouches[0].pageX - display.offsetLeft) / display.currentCSSZoom | 0,
            y: (e.changedTouches[0].pageY - display.offsetTop) / display.currentCSSZoom | 0,
        });

        e.preventDefault();
    }, {passive: false});

    display.addEventListener('touchmove', async e => {
        noMouse = true;

        evtQueue.queueEvent({
            kind: 'pointerdragged',
            x: (e.changedTouches[0].pageX - display.offsetLeft) / display.currentCSSZoom | 0,
            y: (e.changedTouches[0].pageY - display.offsetTop) / display.currentCSSZoom | 0,
        });

        e.preventDefault();
    }, {passive: false});

    display.addEventListener('touchend', async e => {
        noMouse = true;

        evtQueue.queueEvent({
            kind: 'pointerreleased',
            x: (e.changedTouches[0].pageX - display.offsetLeft) / display.currentCSSZoom | 0,
            y: (e.changedTouches[0].pageY - display.offsetTop) / display.currentCSSZoom | 0,
        });

        e.preventDefault();
    });

    document.addEventListener('mousedown', e => {
        setTimeout(focusDisplay, 20);
    });

    display.addEventListener('blur', e => {
        setTimeout(focusDisplay, 10);
    });

    window.addEventListener('resize', autoscale);

    initKbdListeners();
}

function setFaviconFromBuffer(arrayBuffer) {
    const blob = new Blob([arrayBuffer], { type: 'image/png' });

    const reader = new FileReader();
    reader.onload = function() {
        const dataURL = reader.result;

        let link = document.querySelector("link[rel*='icon']");
        if (!link) {
            link = document.createElement('link');
            link.setAttribute('rel', 'icon');
            document.head.appendChild(link);
        }
        link.setAttribute('href', dataURL);
    };
    reader.readAsDataURL(blob);
}

async function ensureAppInstalled(lib, appId) {
    const appFile = await cjFileBlob(appId + "/app.jar");

    if (!appFile) {
        const launcherUtil = await lib.pl.zb3.freej2me.launcher.LauncherUtil;

        await launcherUtil.installFromBundle(cheerpjWebRoot + "/apps/", appId);
    }
}

// 检查是否有云端存档，返回非空槽位列表
const API_BASE = '/api/emulator/j2me';

async function checkGameSaves(game) {
    try {
        const resp = await fetch(`${API_BASE}/saves/${encodeURIComponent(game)}`);
        const json = await resp.json();
        if (json.success && json.data) {
            return json.data.filter(s => !s.empty);
        }
    } catch (e) { /* 忽略错误 */ }
    return [];
}

// 启动选择 UI：有存档时显示两个按钮，无存档时返回 null（直接进入）
async function showLaunchChoice(saves) {
    return new Promise((resolve) => {
        const loading = document.getElementById('loading');
        if (!saves || saves.length === 0) { resolve(null); return; }

        function showButtons() {
            loading.classList.add('launch-choice');
            loading.innerHTML = `
                <button id="btn-local-play">继续本地游玩</button>
                <button id="btn-cloud-save">从云端存档游玩</button>
            `;
            document.getElementById('btn-local-play').onclick = () => {
                loading.classList.remove('launch-choice');
                resolve(null);
            };
            document.getElementById('btn-cloud-save').onclick = showSaveSlots;
        }

        function showSaveSlots() {
            loading.classList.remove('launch-choice');
            loading.innerHTML = '<div class="save-picker-title">选择云端存档</div><div id="launch-save-slots"></div>';
            const container = document.getElementById('launch-save-slots');
            saves.forEach(s => {
                const card = document.createElement('div');
                card.className = 'slot-card';
                card.innerHTML = `
                    <img src="${s.screenshot}" alt="Slot ${s.slot}" onerror="this.style.display='none'">
                    <div class="slot-info">
                        <span class="slot-num">槽位 ${s.slot}</span>
                        <span class="slot-time">${formatSaveTime(s.mtime)}</span>
                    </div>
                `;
                card.onclick = () => {
                    loading.classList.remove('launch-choice');
                    resolve(s.slot);
                };
                container.appendChild(card);
            });
            const back = document.createElement('div');
            back.className = 'save-picker-back';
            back.textContent = '← 返回';
            back.onclick = showButtons;
            container.appendChild(back);
        }

        showButtons();
    });
}

function formatSaveTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function doRestart() {
    const lib = window.__cheerpjLib;
    if (!lib || !restartArgs) {
        console.warn('[restart] 无法重启，回退到页面刷新');
        location.reload();
        return;
    }
    const loading = document.getElementById('loading');
    loading.hidden = false;
    loading.classList.remove('launch-choice');
    document.getElementById('display').style.display = 'block';

    // 重置标志位并重新开始加载动画
    scaleSet = false;
    startLoadingAnimation();

    try {
        evtQueue.reset();
        const jarUrl = new URL(cheerpjWebRoot + "/freej2me-web.jar", location.href).href;
    let FreeJ2ME = null;
    try {
        FreeJ2ME = await lib.org.recompile.freej2me.FreeJ2ME;
    } catch (e) {
        console.warn('[J2ME] library 模式取类失败，改用 cheerpjRunMain 直接启动:', e && e.message || e);
    }
        FreeJ2ME.main(restartArgs).catch(e => {
            e.printStackTrace();
            loading.textContent = 'Crash :(';
        });
    } catch (e) {
        console.error('[restart] 重启失败，回退到页面刷新:', e);
        location.reload();
    }
}

async function init() {
    // Use default P mode; clear stale localStorage flag
    if (localStorage) {
        localStorage.removeItem("pl.zb3.freej2me.useFlag");
    }
    useFlag = 0;

    // 提前加载背景图
    setScreenBackground();

    // 直接启动游戏，不弹选择 UI
    const game = getGameName();

    // 开始加载动画
    startLoadingAnimation();

    display = document.getElementById('display');
    screenCtx = display.getContext('2d');

    setListeners();
    setupKeyboardDrag();

    window.libmidi = new LibMidi(createUnlockingAudioContext());
    await window.libmidi.init();
    window.libmidi.midiPlayer.addEventListener('end-of-media', e => {
        window.evtQueue.queueEvent({kind: 'player-eom', player: e.target});
    })
    window.libmedia = new LibMedia();

    console.log('[J2ME] 开始 cheerpjInit（CheerpJ 运行时初始化，耗时较长）...');
    await cheerpjInit({
        enableDebug: false,
        natives: {
            ...canvasFontNatives,
            ...canvasGraphicsNatives,
            ...gles2Natives,
            ...jsReferenceNatives,
            ...mediaBridgeNatives,
            ...midiBridgeNatives,
            async Java_pl_zb3_freej2me_bridge_shell_Shell_setTitle(lib, title) {
                document.title = title;
            },
            async Java_pl_zb3_freej2me_bridge_shell_Shell_setIcon(lib, iconBytes) {
                if (iconBytes) {
                    setFaviconFromBuffer(iconBytes.buffer);
                }
            },
            async Java_pl_zb3_freej2me_bridge_shell_Shell_getScreenCtx(lib) {
                return screenCtx;
            },
            async Java_pl_zb3_freej2me_bridge_shell_Shell_setCanvasSize(lib, width, height) {
                console.log('[J2ME] setCanvasSize 回调，width=' + width + ' height=' + height + ' scaleSet=' + scaleSet);
                if (!scaleSet) {
                    await completeLoadingAnimation();
                    display.style.display = '';
                    scaleSet = true;
                    // 非安全上下文 iframe：初始化完成同样让渡焦点给父文档（方案B 键盘代理前提）
                    if (!window.isSecureContext && window.parent !== window) {
                        try { window.parent.focus(); } catch (e) {}
                        try { if (document.activeElement) document.activeElement.blur(); } catch (e) {}
                    } else {
                        display.focus();
                    }
                }
                screenCtx.canvas.width = width;
                screenCtx.canvas.height = height;
                autoscale();
            },
            async Java_pl_zb3_freej2me_bridge_shell_Shell_waitForAndDispatchEvents(lib, listener) {
                const KeyEvent = await lib.pl.zb3.freej2me.bridge.shell.KeyEvent;
                const PointerEvent = await lib.pl.zb3.freej2me.bridge.shell.PointerEvent;

                const evt = await evtQueue.waitForEvent();
                if (evt.kind == 'keydown') {
                    const ke = await new KeyEvent(...evt.args);
                    ke.platformCode = evt.args[0];
                    ke.normalizedCode = evt.args[0];
                    await listener.keyPressed(ke);
                } else if (evt.kind == 'keyup') {
                    const ke = await new KeyEvent(...evt.args);
                    ke.platformCode = evt.args[0];
                    ke.normalizedCode = evt.args[0];
                    await listener.keyReleased(ke);
                } else if (evt.kind == 'pointerpressed') {
                    await listener.pointerPressed(await new PointerEvent(evt.x, evt.y));
                } else if (evt.kind == 'pointerdragged') {
                    await listener.pointerDragged(await new PointerEvent(evt.x, evt.y));
                } else if (evt.kind == 'pointerreleased') {
                    await listener.pointerReleased(await new PointerEvent(evt.x, evt.y));
                } else if (evt.kind == 'player-eom') {
                    await listener.playerEOM(evt.player);
                } else if (evt.kind == 'player-video-frame') {
                    await listener.playerVideoFrame(evt.player);
                }
            },
            async Java_pl_zb3_freej2me_bridge_shell_Shell_restart(lib) {
                await doRestart();
            },
            async Java_pl_zb3_freej2me_bridge_shell_Shell_exit(lib) {
                history.back();
            },
            async Java_pl_zb3_freej2me_bridge_shell_Shell_sthop(lib) {
                debugger;
            },
            async Java_pl_zb3_freej2me_bridge_shell_Shell_say(lib, sth) {
                console.log('[say]', sth);
            },
            async Java_pl_zb3_freej2me_bridge_shell_Shell_sayObject(lib, label, obj) {
                debugger;
                console.log('[sayobject]', label, obj);
            }
        }
    });
    console.log('[J2ME] cheerpjInit 完成');

    console.log('[J2ME] 开始加载 freej2me-web.jar...');
    // 预检：直接 fetch JAR，区分"网络/后端问题"与"CheerpJ 内部解析问题"
    try {
        const t0 = Date.now();
        const testResp = await fetch(cheerpjWebRoot + "/freej2me-web.jar");
        console.log('[J2ME] 预检 freej2me-web.jar: status=' + testResp.status + ' size=' + (testResp.headers.get('content-length') || 'unknown') + ' 耗时=' + (Date.now() - t0) + 'ms');
    } catch (e) {
        console.error('[J2ME] 预检 freej2me-web.jar 失败:', e.message || e);
    }
    const jarUrl = new URL(cheerpjWebRoot + "/freej2me-web.jar", location.href).href;
    let lib = null;
    try {
        lib = await Promise.race([
            cheerpjRunLibrary(jarUrl),
            new Promise((_, reject) => setTimeout(() => reject(new Error('freej2me-web.jar 加载超时（45s）')), 45000))
        ]);
        console.log('[J2ME] freej2me-web.jar 加载完成');
    } catch (e) {
        console.warn('[J2ME] cheerpjRunLibrary 失败，改用 cheerpjRunMain 直接启动:', (e && e.message) || e);
    }

    // 存全局供存档/读档用
    window.__cheerpjLib = lib;

    let FreeJ2ME = null;
    if (lib) {
        try {
            FreeJ2ME = await lib.org.recompile.freej2me.FreeJ2ME;
        } catch (e) {
            console.warn('[J2ME] 取类失败，改用 cheerpjRunMain:', (e && e.message) || e);
        }
    }

    let args;

    if (sp.get('app')) {
        const app = sp.get('app');
        await ensureAppInstalled(lib, app);

        args = ['app', sp.get('app')];
    } else {
        const rom = sp.get('rom');
        // 支持外部传入的 blob:/http(s): 绝对地址（苹果端 ROM 走 IndexedDB），否则按虚拟根拼接
        if (/^(blob:|https?:)/i.test(rom)) {
            args = ['jar', rom];
        } else {
            args = ['jar', cheerpjWebRoot + "/jar/" + rom];
        }
    }

    restartArgs = args;

    console.log('[J2ME] FreeJ2ME.main 启动，args=' + JSON.stringify(args));
    if (!FreeJ2ME && typeof window.cheerpjRunMain === 'function') {
        // 兼容路径：直接把 jar 作为 classpath 交给 CheerpJ 启动主类
        console.log('[J2ME] 走 cheerpjRunMain 启动');
        window.cheerpjRunMain('org.recompile.freej2me.FreeJ2ME', args, jarUrl).catch(e => {
            console.error('[J2ME] cheerpjRunMain 异常:', e);
            document.getElementById('loading').textContent = 'Java 内核运行环境暂未就绪';
        });
        return;
    }
    FreeJ2ME.main(args).catch(e => {
        console.error('[J2ME] FreeJ2ME.main 异常:', e);
        e.printStackTrace();
        document.getElementById('loading').textContent = 'Java 内核运行环境暂未就绪';
    });

    // 外部跳转带 slot 参数时，游戏启动后注入存档并重启
    const restoreSlot = new URLSearchParams(location.search).get('slot');
    if (restoreSlot) {
        setTimeout(async () => {
            try {
                const resp = await fetch(`${API_BASE}/load/${encodeURIComponent(game)}/${restoreSlot}`);
                if (resp.ok) {
                    const rmsBase64 = await resp.text();
                    if (rmsBase64) {
                        await unpackRMS(rmsBase64);
                        console.log('[load] 存档注入成功，正在重启游戏...');
                        await doRestart();
                    }
                }
            } catch (e) {
                console.error('[load] 存档注入失败:', e.message || e);
            }
        }, 3000);
    }

}

init().catch(e => {
    console.error('[J2ME] init 异常（关键错误，请截图本段）:', e);
    if (e && e.stack) console.error('[J2ME] 堆栈:', e.stack);
    document.getElementById('loading').textContent = 'Java 内核运行环境暂未就绪';
});

// ============================================================
// 存档/读档系统
// ============================================================

function getGameName() {
    if (sp.get('app')) return sp.get('app');
    if (sp.get('rom')) return sp.get('rom').replace(/\.(jar|jad)$/i, '');
    return 'unknown';
}

function captureScreenshot() {
    return new Promise(resolve => {
        document.getElementById('display').toBlob(blob => resolve(blob), 'image/png');
    });
}

async function setScreenBackground() {
    const bg = document.getElementById('screen-bg');
    if (!bg) return;

    // 根据 romPlatform 参数确定背景目录：j2me/java → backgrounds/java，gba → backgrounds/gba
    const platform = (sp.get('romPlatform') || 'j2me').toLowerCase();
    const bgSubDir = platform === 'gba' ? 'gba' : 'java';

    try {
        const resp = await fetch(`backgrounds/${bgSubDir}/list.json`);
        if (!resp.ok) return;
        const files = await resp.json();
        if (!files || !files.length) return;

        const randomFile = files[Math.floor(Math.random() * files.length)];
        const imgUrl = `backgrounds/${bgSubDir}/${encodeURIComponent(randomFile)}`;

        bg.innerHTML = '';
        const img = document.createElement('img');
        img.src = imgUrl;
        img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
        img.onload = () => { bg.classList.add('loaded'); };
        img.onerror = () => { img.remove(); };
        bg.appendChild(img);
    } catch (e) {
        console.warn('随机背景加载失败:', e);
    }
}

async function packRMS() {
    const lib = window.__cheerpjLib;
    if (!lib) { console.error('[save] lib 未就绪（window.__cheerpjLib 为空）'); return ''; }
    try {
        const J2meSaveManager = await lib.org.recompile.mobile.J2meSaveManager;
        console.log('[save] J2meSaveManager 已获取，调用 packRMSBase64...');
        const b64 = await J2meSaveManager.packRMSBase64();
        console.log('[save] packRMSBase64 返回类型:', typeof b64, '长度:', b64 ? b64.length : 0);
        return typeof b64 === 'string' ? b64 : '';
    } catch (e) {
        console.error('[save] packRMS 失败:', e);
        return '';
    }
}

async function unpackRMS(base64) {
    const lib = window.__cheerpjLib;
    if (!lib || !base64) throw new Error('lib not ready or no data');
    const J2meSaveManager = await lib.org.recompile.mobile.J2meSaveManager;
    await J2meSaveManager.unpackRMSBase64(base64);
}

async function listSlots() {
    const game = getGameName();
    const resp = await fetch(`${API_BASE}/saves/${encodeURIComponent(game)}`);
    const json = await resp.json();
    return json.success ? json.data : [];
}

async function saveToSlot(slot) {
    const game = getGameName();
    const [screenshotBlob, rmsBase64] = await Promise.all([captureScreenshot(), packRMS()]);

    if (!rmsBase64) {
        alert('存档失败：无法读取游戏数据（游戏可能尚未保存进度）');
        return;
    }

    const screenshotBuf = await screenshotBlob.arrayBuffer();
    const rmsBuf = new TextEncoder().encode(rmsBase64);

    const payload = new Uint8Array(4 + screenshotBuf.byteLength + rmsBuf.byteLength);
    new DataView(payload.buffer).setUint32(0, screenshotBuf.byteLength, false);
    payload.set(new Uint8Array(screenshotBuf), 4);
    payload.set(rmsBuf, 4 + screenshotBuf.byteLength);

    const resp = await fetch(`${API_BASE}/save/${encodeURIComponent(game)}/${slot}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: payload
    });
    const json = await resp.json();
    if (json.success) {
        // 存档完成后刷新槽位列表
        const slots = await listSlots();
        renderSlotCards(slots, 'save');
    }
    return json.success;
}

async function loadFromSlot(slot) {
    const game = getGameName();
    const resp = await fetch(`${API_BASE}/load/${encodeURIComponent(game)}/${slot}`);
    if (!resp.ok) throw new Error('槽位无存档');
    const rmsBase64 = await resp.text();
    if (!rmsBase64) throw new Error('存档数据为空');
    // Mobile.platform 已由 FreeJ2ME 构造函数创建，直接写入无需临时 platform
    document.getElementById('save-modal-overlay').classList.remove('open');
    await unpackRMS(rmsBase64);
    console.log('[load] 存档注入成功，正在重启游戏...');
    await doRestart();
}

async function deleteSlot(slot) {
    const game = getGameName();
    const resp = await fetch(`${API_BASE}/save/${encodeURIComponent(game)}/${slot}`, {
        method: 'DELETE'
    });
    const json = await resp.json();
    if (json.success) {
        // 重新渲染槽位列表
        const slots = await listSlots();
        renderSlotCards(slots, 'save');
    }
    return json.success;
}

let pendingDeleteSlot = null;
let pendingOverwriteSlot = null;

function showDeleteConfirm(slot) {
    pendingDeleteSlot = slot;
    document.querySelector('#delete-confirm-overlay .delete-confirm-msg').textContent =
        `确定要删除槽位 ${slot} 的存档吗？此操作不可恢复。`;
    document.getElementById('delete-confirm-overlay').classList.add('open');
}

function showOverwriteConfirm(slot) {
    pendingOverwriteSlot = slot;
    document.querySelector('#overwrite-confirm-overlay .overwrite-confirm-msg').textContent =
        `槽位 ${slot} 已有存档，确定要覆盖吗？`;
    document.getElementById('overwrite-confirm-overlay').classList.add('open');
}

function renderSlotCards(slots, mode) {
    const container = document.getElementById('save-slots');
    container.innerHTML = '';

    slots.forEach(s => {
        const card = document.createElement('div');
        card.className = 'slot-card' + (s.empty ? ' empty' : '');
        card.setAttribute('data-slot', s.slot);

        const thumb = document.createElement('div');
        thumb.className = 'slot-thumb';
        if (s.empty) {
            thumb.textContent = s.slot;
        } else {
            const img = document.createElement('img');
            img.src = s.screenshot;
            thumb.appendChild(img);
        }
        card.appendChild(thumb);

        const info = document.createElement('div');
        info.className = 'slot-info';
        info.textContent = s.empty ? '空' : (s.mtime ? new Date(s.mtime).toLocaleString('zh-CN') : '');
        card.appendChild(info);

        // 仅在读档模式下对非空槽位显示删除按钮
        if (mode !== 'save' && !s.empty) {
            const delBtn = document.createElement('button');
            delBtn.className = 'slot-delete-btn';
            delBtn.textContent = 'x';
            delBtn.title = '删除此存档';
            delBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                showDeleteConfirm(s.slot);
            });
            card.appendChild(delBtn);
        }

        // 槽位点击逻辑
        card.addEventListener('click', () => {
            if (mode === 'save') {
                if (s.empty) {
                    saveToSlot(s.slot);
                } else {
                    pendingOverwriteSlot = s.slot;
                    const overlay = document.getElementById('overwrite-confirm-overlay');
                    const slotEl = document.getElementById('overwrite-slot-num');
                    if (slotEl) slotEl.textContent = s.slot;
                    if (overlay) overlay.classList.add('open');
                }
            } else {
                if (s.state !== 'empty') {
                    loadFromSlot(s.slot);
                }
            }
        });

        container.appendChild(card);
    });
}

async function showSaveModal(mode) {
    const slots = await listSlots();
    renderSlotCards(slots, mode);
    const overlay = document.getElementById('save-modal-overlay');
    const titleEl = overlay.querySelector('.save-picker-title');
    if (titleEl) titleEl.textContent = mode === 'save' ? '选择存档位置' : '选择读档位置';
    overlay.classList.add('open');
}

// 绑定 UI（来自父窗口的 postMessage 或本地浮动按钮）
(function initSaveUI() {
    // 监听来自父窗口（EmulatorPlayer React 组件）的存档/读档指令 —— 统一打开云端存档管理
    window.addEventListener('message', (e) => {
        const msg = e.data;
        if (typeof msg !== 'object' || !msg) return;
        if (msg.type === 'j2me-save') showSaveModal('save');
        else if (msg.type === 'j2me-load') showSaveModal('load');
        else if (msg.type === 'j2me-gamepad-toggle') window.toggleGamepad();
        else if (msg.type === 'j2me-key') {
            // 方案B：父窗口键盘代理（非安全上下文下 iframe 收不到键盘事件）
            if (typeof window.__j2meProxyKey === 'function') {
                window.__j2meProxyKey(msg.action === 'down', msg.code, msg.key, !!msg.ctrlKey, !!msg.shiftKey);
            }
        }
    });

    // 存档管理弹窗 - 取消按钮
    const btnCancel = document.getElementById('btn-modal-cancel');
    if (btnCancel) btnCancel.addEventListener('pointerup', (e) => {
        e.preventDefault();
        document.getElementById('save-modal-overlay').classList.remove('open');
    });
    const overlaySave = document.getElementById('save-modal-overlay');
    if (overlaySave) overlaySave.addEventListener('click', (e) => {
        if (e.target === e.currentTarget) overlaySave.classList.remove('open');
    });

    // 删除确认弹窗
    const btnDelCancel = document.getElementById('btn-delete-cancel');
    if (btnDelCancel) btnDelCancel.addEventListener('click', () => {
        pendingDeleteSlot = null;
        document.getElementById('delete-confirm-overlay').classList.remove('open');
    });
    const btnDelConfirm = document.getElementById('btn-delete-confirm');
    if (btnDelConfirm) btnDelConfirm.addEventListener('click', async () => {
        document.getElementById('delete-confirm-overlay').classList.remove('open');
        if (pendingDeleteSlot !== null) {
            await deleteSlot(pendingDeleteSlot);
            pendingDeleteSlot = null;
        }
    });
    const overlayDel = document.getElementById('delete-confirm-overlay');
    if (overlayDel) overlayDel.addEventListener('click', (e) => {
        if (e.target === e.currentTarget) {
            pendingDeleteSlot = null;
            overlayDel.classList.remove('open');
        }
    });

    // 覆盖确认弹窗
    const btnOwCancel = document.getElementById('btn-overwrite-cancel');
    if (btnOwCancel) btnOwCancel.addEventListener('click', () => {
        pendingOverwriteSlot = null;
        document.getElementById('overwrite-confirm-overlay').classList.remove('open');
    });
    const btnOwConfirm = document.getElementById('btn-overwrite-confirm');
    if (btnOwConfirm) btnOwConfirm.addEventListener('click', async () => {
        document.getElementById('overwrite-confirm-overlay').classList.remove('open');
        document.getElementById('save-modal-overlay').classList.remove('open');
        if (pendingOverwriteSlot !== null) {
            const slot = pendingOverwriteSlot;
            pendingOverwriteSlot = null;
            try {
                await saveToSlot(slot);
            } catch (e) {
                alert('存档失败: ' + e.message);
            }
        }
    });
    const overlayOw = document.getElementById('overwrite-confirm-overlay');
    if (overlayOw) overlayOw.addEventListener('click', (e) => {
        if (e.target === e.currentTarget) {
            pendingOverwriteSlot = null;
            overlayOw.classList.remove('open');
        }
    });
})();

// ============================================================
// 手柄映射轮询（开关控制，默认关闭）
// ============================================================
(function initGamepad() {
    const GAMEPAD_STORAGE_KEY = 'j2me-gamepad-remap';
    const GAMEPAD_ENABLED_KEY = 'j2me-gamepad-enabled';

    // 加载手柄映射: { 'b0': 'Enter', 'axis0-': 'ArrowLeft', ... }
    let gamepadRemap = {};
    try {
        gamepadRemap = JSON.parse(localStorage.getItem(GAMEPAD_STORAGE_KEY) || '{}');
    } catch (e) { gamepadRemap = {}; }
    window.gamepadRemap = gamepadRemap;

    // 面板改映射后触发重载
    window.reloadGamepadRemap = function () {
        try {
            gamepadRemap = JSON.parse(localStorage.getItem(GAMEPAD_STORAGE_KEY) || '{}');
        } catch (e) { gamepadRemap = {}; }
        window.gamepadRemap = gamepadRemap;
    };

    // 轴阈值
    const AXIS_THR = 0.5;
    const AXIS_DEFS = [
        { idx: 0, neg: 'axis0-', pos: 'axis0+' },
        { idx: 1, neg: 'axis1-', pos: 'axis1+' },
        { idx: 6, neg: 'axis6-', pos: 'axis6+' },
        { idx: 7, neg: 'axis7-', pos: 'axis7+' }
    ];

    let prevActive = new Set();
    let rafId = null;
    let running = false;
    let enabled = false;

    function getGamepad() {
        const gamepads = navigator.getGamepads();
        for (let i = 0; i < gamepads.length; i++) {
            if (gamepads[i]) return gamepads[i];
        }
        return null;
    }

    function poll() {
        const gp = getGamepad();
        if (!gp || typeof window.postGamepadKey !== 'function') {
            rafId = requestAnimationFrame(poll);
            return;
        }

        const active = new Set();

        // 按键
        for (let i = 0; i < gp.buttons.length; i++) {
            if (gp.buttons[i].pressed) {
                const tc = gamepadRemap['b' + i];
                if (tc) active.add(tc);
            }
        }

        // 轴
        AXIS_DEFS.forEach(({ idx, neg, pos }) => {
            const val = gp.axes[idx] || 0;
            if (val < -AXIS_THR) {
                const tc = gamepadRemap[neg];
                if (tc) active.add(tc);
            }
            if (val > AXIS_THR) {
                const tc = gamepadRemap[pos];
                if (tc) active.add(tc);
            }
        });

        // 比较本帧与上一帧
        for (const code of active) {
            if (!prevActive.has(code)) {
                window.postGamepadKey(true, code);
            }
        }
        for (const code of prevActive) {
            if (!active.has(code)) {
                window.postGamepadKey(false, code);
            }
        }

        prevActive = active;
        rafId = requestAnimationFrame(poll);
    }

    function startPolling() {
        if (running) return;
        running = true;
        prevActive = new Set();
        rafId = requestAnimationFrame(poll);
        console.log('[gamepad] 手柄轮询已开启');
    }

    function stopPolling() {
        running = false;
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        // 释放所有已按下的键
        for (const code of prevActive) {
            if (typeof window.postGamepadKey === 'function') {
                window.postGamepadKey(false, code);
            }
        }
        prevActive = new Set();
        console.log('[gamepad] 手柄轮询已关闭');
    }

    // 开关：读 localStorage，默认关
    try {
        enabled = localStorage.getItem(GAMEPAD_ENABLED_KEY) === '1';
    } catch (e) { enabled = false; }

    window.isGamepadEnabled = function () { return enabled; };

    window.toggleGamepad = function () {
        enabled = !enabled;
        try { localStorage.setItem(GAMEPAD_ENABLED_KEY, enabled ? '1' : '0'); } catch (e) {}
        if (enabled) {
            startPolling();
        } else {
            stopPolling();
        }
        updateGamepadButton();
    };

    function updateGamepadButton() {
        const btn = document.getElementById('btn-gamepad');
        if (btn) {
            if (enabled) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        }
    }

    // 手柄连接/断开事件
    window.addEventListener('gamepadconnected', (e) => {
        console.log('[gamepad] 手柄已连接:', e.gamepad.id);
        if (enabled) startPolling();
    });

    window.addEventListener('gamepaddisconnected', (e) => {
        console.log('[gamepad] 手柄已断开:', e.gamepad.id);
        if (enabled && !getGamepad()) stopPolling();
    });

    // 初始化按钮状态（initSaveUI 之后 DOM 才就绪，等一会儿）
    setTimeout(updateGamepadButton, 200);

    // 如果开启且已有手柄连接，自动启动
    if (enabled && getGamepad()) {
        startPolling();
    }
})();

// ==================== 平板键盘拖拽 ====================
function setupKeyboardDrag() {
    if (!isTablet) return;

    const STORAGE_KEY = 'j2me_kbd_pos';

    // 加载已保存的位置
    let saved = {};
    try {
        saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch (e) {}

    const handles = document.querySelectorAll('.drag-handle');
    handles.forEach(handle => {
        const kbd = handle.parentElement;
        const kbdId = kbd.id;
        let dragging = false;
        let startX, startY, origLeft, origTop;
        let clickTime = 0;

        // 恢复已保存的位置
        if (saved[kbdId]) {
            kbd.style.right = 'auto';
            kbd.style.bottom = 'auto';
            kbd.style.left = saved[kbdId].left + 'px';
            kbd.style.top = saved[kbdId].top + 'px';
        }

        function clampToScreen(el, left, top) {
            const rect = el.getBoundingClientRect();
            const w = rect.width;
            const h = rect.height;
            const maxX = window.innerWidth - w;
            const maxY = window.innerHeight - h;
            return {
                left: Math.max(0, Math.min(left, maxX)),
                top: Math.max(0, Math.min(top, maxY))
            };
        }

        function savePosition() {
            const rect = kbd.getBoundingClientRect();
            saved[kbdId] = { left: rect.left, top: rect.top };
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch (e) {}
        }

        handle.addEventListener('pointerdown', e => {
            e.stopPropagation();
            e.preventDefault();
            const now = Date.now();
            if (now - clickTime < 300) {
                // 双击还原：清除行内定位 + 删除存储
                kbd.style.left = '';
                kbd.style.top = '';
                kbd.style.right = '';
                kbd.style.bottom = '';
                delete saved[kbdId];
                try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch (e) {}
                clickTime = 0;
                return;
            }
            clickTime = now;
            dragging = true;
            handle.setPointerCapture(e.pointerId);
            const rect = kbd.getBoundingClientRect();
            startX = e.clientX;
            startY = e.clientY;
            origLeft = rect.left;
            origTop = rect.top;
            kbd.style.right = 'auto';
            kbd.style.bottom = 'auto';
            kbd.style.left = origLeft + 'px';
            kbd.style.top = origTop + 'px';
        });

        handle.addEventListener('pointermove', e => {
            if (!dragging) return;
            e.preventDefault();
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            const newLeft = origLeft + dx;
            const newTop = origTop + dy;
            const clamped = clampToScreen(kbd, newLeft, newTop);
            kbd.style.left = clamped.left + 'px';
            kbd.style.top = clamped.top + 'px';
        });

        handle.addEventListener('pointerup', e => {
            if (!dragging) return;
            dragging = false;
            handle.releasePointerCapture(e.pointerId);
            savePosition();
        });

        handle.addEventListener('pointercancel', () => {
            dragging = false;
        });
    });
}
