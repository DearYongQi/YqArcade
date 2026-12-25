// 桥接层空值保护：非安全上下文（http://192.168.x.x，audioWorklet 缺失）下 libmidi 的
// MIDIPlayer 为静音降级实现，任一桥接方法抛错都会终止 CheerpJ 线程，因此这里对 player
// 逐一做防御，缺失时返回中性值（0 / -1），保证模拟器能正常引导、虚拟键盘可控制。
export default {
    async Java_pl_zb3_freej2me_bridge_media_MidiBridge_getMidiPlayer(lib) {
        return window.libmidi && window.libmidi.midiPlayer;
    },
    async Java_pl_zb3_freej2me_bridge_media_MidiBridge_midiSetSequence(lib, player, sequence) {
        if (sequence && player && typeof player.setSequence === 'function') {
            await player.setSequence(sequence.buffer);
            return player.duration || 0;
        }
        return -1;
    },
    async Java_pl_zb3_freej2me_bridge_media_MidiBridge_midiPlay(lib, player) {
        if (player && typeof player.play === 'function') player.play();
    },
    async Java_pl_zb3_freej2me_bridge_media_MidiBridge_midiLoop(lib, player, times) {
        if (player && typeof player.loop === 'function') player.loop(times);
    },
    async Java_pl_zb3_freej2me_bridge_media_MidiBridge_midiStop(lib, player) {
        if (player && typeof player.stop === 'function') player.stop();
    },
    async Java_pl_zb3_freej2me_bridge_media_MidiBridge_midiShortEvent(lib, player, status, data1, data2) {
        if (player && typeof player.shortEvent === 'function') player.shortEvent(status, data1, data2);
    },
    async Java_pl_zb3_freej2me_bridge_media_MidiBridge_midiGetPosition(lib, player) {
        if (player && typeof player.getPosition === 'function') {
            const pos = await player.getPosition();
            return typeof pos === 'number' && isFinite(pos) ? pos : 0;
        }
        return 0;
    },
    async Java_pl_zb3_freej2me_bridge_media_MidiBridge_midiSeek(lib, player, pos) {
        if (player && typeof player.seek === 'function') player.seek(pos);
    },
    async Java_pl_zb3_freej2me_bridge_media_MidiBridge_midiGetVolume(lib, player) {
        const v = player && player.volume;
        return typeof v === 'number' && isFinite(v) ? v : 0;
    },
    async Java_pl_zb3_freej2me_bridge_media_MidiBridge_midiSetVolume(lib, player, vol) {
        try {
            if (player) player.volume = vol;
        } catch (e) {
            console.warn('[MidiBridge] setVolume 降级忽略:', e);
        }
    },
}
