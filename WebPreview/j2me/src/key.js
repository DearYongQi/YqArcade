export const codeMap = {
    'Enter': 13,
    'Backspace': 8,
    'Delete': 46,
    'ArrowLeft': 37,
    'ArrowRight': 39,
    'ArrowUp': 38,
    'ArrowDown': 40,
    'Escape': 27,
    'Digit0': 48,
    'Digit1': 49,
    'Digit2': 50,
    'Digit3': 51,
    'Digit4': 52,
    'Digit5': 53,
    'Digit6': 54,
    'Digit7': 55,
    'Digit8': 56,
    'Digit9': 57,
    'Numpad0': 48,
    'Numpad1': 49,
    'Numpad2': 50,
    'Numpad3': 51,
    'Numpad4': 52,
    'Numpad5': 53,
    'Numpad6': 54,
    'Numpad7': 55,
    'Numpad8': 56,
    'Numpad9': 57,
    'NumpadDivide': 35,
    'NumpadMultiply': 42,
    'F1': 112,
    'F2': 113,
    'F3': 114,
    'Space': 32,
    'KeyA': 65,
    'KeyB': 66,
    'KeyC': 67,
    'KeyD': 68,
    'KeyE': 69,
    'KeyF': 70,
    'KeyG': 71,
    'KeyH': 72,
    'KeyI': 73,
    'KeyJ': 74,
    'KeyK': 75,
    'KeyL': 76,
    'KeyM': 77,
    'KeyN': 78,
    'KeyO': 79,
    'KeyP': 80,
    'KeyQ': 81,
    'KeyR': 82,
    'KeyS': 83,
    'KeyT': 84,
    'KeyU': 85,
    'KeyV': 86,
    'KeyW': 87,
    'KeyX': 88,
    'KeyY': 89,
    'KeyZ': 90,
    'SoftLeft': -6,
    'SoftRight': -7,
};
window.codeMap = codeMap;

// useFlag=0 (p): default mapping, codeMap as-is
// useFlag=1 (n): D-pad → -1~-5; rest standard
// useFlag=2 (e): D-pad → -1~-5; 0/1/3/7/9→m/r/y/v/n; *→u; #→j; rest standard
// useFlag=3 (s): D-pad → -62/-60/-61/-59; Enter→-26; q→-1; w→-4; rest standard
// useFlag=4 (m): D-pad → -5/-6/-2/-1; Enter→-20; q→-21; w→-22; rest standard

export const useFlagModes = {
    1: { // useFlag=1: D-pad→-1~-5
        [37]: -4, [39]: -2, [38]: -1, [40]: -3, [13]: -5
    },
    2: { // useFlag=2: D-pad→-1~-5; digit remap
        [37]: -4, [39]: -2, [38]: -1, [40]: -3, [13]: -5,
        [48]: 77, [49]: 82, [51]: 89, [55]: 86, [57]: 78,
        [42]: 85, [35]: 74
    },
    3: { // useFlag=3: D-pad→-62~-59; q→-1, w→-4
        [37]: -60, [39]: -59, [38]: -62, [40]: -61, [13]: -26,
        [81]: -1, [87]: -4
    },
    4: { // useFlag=4: D-pad→-5~-1; q→-21, w→-22
        [37]: -6, [39]: -1, [38]: -5, [40]: -2, [13]: -20,
        [81]: -21, [87]: -22
    }
};
window.useFlagModes = useFlagModes;

export function getMappedCode(codeVal, useFlag) {
    const MODE_P = 0;
    if (useFlag === MODE_P) return codeVal;

    const map = useFlagModes[useFlag];
    if (map && map.hasOwnProperty(codeVal)) {
        return map[codeVal];
    }

    // Fall through to standard mapping
    return standardMap[codeVal] || codeVal;
}

// Standard fallback: Arrow keys → phone numpad
export const standardMap = {
    [37]: 52, // Left→4
    [39]: 54, // Right→6
    [38]: 50, // Up→2
    [40]: 56, // Down→8
    [13]: 53, // Enter→5
};



