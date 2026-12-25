#!/bin/bash
B=https://cdn.emulatorjs.org/4.2.3/data/cores
cd ~/Desktop/YqArcade/temp/cdncores
for c in fceumm gambatte mgba; do
  for i in $(seq 1 40); do
    curl -sf -C - -m 240 -o "$c-legacy-wasm.data" "$B/$c-legacy-wasm.data" && break
    sleep 3
  done
done
echo done > DL_DONE
