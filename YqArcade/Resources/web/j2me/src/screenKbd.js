/*
#sh.. integrate this.
should keyrepeat functionality be here/in key ?
but we'd need to reuse repeat

should unify key handling, bool up down
and handle maximize down by flipping fractionscale + autoscale
*/

export let kbdWidth = 220, kbdHeight = 220;
export function setKbdSize(w, h) { kbdWidth = w; kbdHeight = h; }

const touchKeyMap = new Map(); // Map<touch.identifier, Element>
let handleKey = null;

function getKeyAtPoint(x, y) {
    return document.elementFromPoint(x, y)?.closest('.key');
}

function activateKey(key) {
    if (key && !key.classList.contains('active') && key.dataset.key) {
        key.classList.add('active');
        if (handleKey) {
            handleKey(true, key.dataset.key);
        }
    }
}

function deactivateKey(key) {
    if (key && key.classList.contains('active') && key.dataset.key) {
        key.classList.remove('active');
        if (handleKey) {
            handleKey(false, key.dataset.key);
        }
    }
}

// Handle touch start
function handleTouchStart(e) {
    const touches = e.changedTouches;
    let hasKey = false;
    for (let i = 0; i < touches.length; i++) {
        const touch = touches[i];
        const key = getKeyAtPoint(touch.clientX, touch.clientY);
        if (key && key.dataset.key) {
            hasKey = true;
            touchKeyMap.set(touch.identifier, key);
            activateKey(key);
        }
    }
    if (hasKey) e.preventDefault();
}

// Handle touch move
function handleTouchMove(e) {
    const touches = e.changedTouches;
    let hasKey = false;
    for (let i = 0; i < touches.length; i++) {
        const touch = touches[i];
        const currentKey = getKeyAtPoint(touch.clientX, touch.clientY);
        const previousKey = touchKeyMap.get(touch.identifier);

        // If the touch moved to a new key
        if (currentKey !== previousKey) {
            // Deactivate the previous key
            deactivateKey(previousKey);
            // Activate the new key
            if (currentKey && currentKey.dataset.key) {
                hasKey = true;
                activateKey(currentKey);
                touchKeyMap.set(touch.identifier, currentKey);
            } else {
                touchKeyMap.delete(touch.identifier);
            }
        } else if (currentKey && currentKey.dataset.key) {
            hasKey = true;
        }
    }
    if (hasKey) e.preventDefault();
}

// Handle touch end or cancel
function handleTouchEnd(e) {
    const touches = e.changedTouches;
    let hasKey = false;
    for (let i = 0; i < touches.length; i++) {
        const touch = touches[i];
        const key = touchKeyMap.get(touch.identifier);
        if (key && key.dataset.key) {
            hasKey = true;
            deactivateKey(key);
            touchKeyMap.delete(touch.identifier);
        }
    }
    if (hasKey) e.preventDefault();
}

export function initKbdListeners() {
    // Add touch event listeners to keypad areas
    const keypads = document.querySelectorAll('.keypad-part');
    keypads.forEach(keypad => {
        keypad.addEventListener('touchstart', handleTouchStart, { passive: false });
        keypad.addEventListener('touchmove', handleTouchMove, { passive: false });
        keypad.addEventListener('touchend', handleTouchEnd, { passive: false });
        keypad.addEventListener('touchcancel', handleTouchEnd, { passive: false });
    });
}

export function setKbdHandler(handler) {
    handleKey = handler;
}