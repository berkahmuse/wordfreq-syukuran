// SPDX-License-Identifier: MIT
// Top-10 word frequency: custom open-addressing hash table over the raw
// input Buffer. No string is allocated per word occurrence; words are
// identified by (offset, length, hash) into the buffer and verified
// byte-for-byte, so crafted hash collisions stay correct.
const fs = require('fs');
const path = require('path');

const inDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

let name = null;
for (const f of fs.readdirSync(inDir)) {
  if (f.endsWith('.in')) { name = f; break; }
}

let out = '';
if (name !== null) {
  const buf = fs.readFileSync(path.join(inDir, name));
  const n = buf.length;

  // Capacity: power of two >= input/6 (benchmarked best of /3,/4,/6,/8;
  // worst-case distinct load stays ~0.67, grow() covers denser inputs).
  let cap = 1024;
  while (cap < n / 6) cap <<= 1;
  let mask = cap - 1;
  let mask4 = cap * 4 - 1;
  let growAt = (cap * 0.85) | 0;
  // Interleaved slots, stride 4: [startOffset, len, count, hash].
  // len === 0 marks an empty slot (real words have len >= 1), so the
  // zero-initialised array needs no fill pass.
  let table = new Int32Array(cap * 4);
  let distinct = 0;

  function grow() {
    const old = table;
    cap <<= 1;
    mask = cap - 1;
    mask4 = cap * 4 - 1;
    growAt = (cap * 0.85) | 0;
    table = new Int32Array(cap * 4);
    for (let i = 0; i < old.length; i += 4) {
      if (old[i + 1] === 0) continue;
      const s = old[i];
      const h = old[i + 3];
      let slot = ((h ^ (h >>> 16)) & mask) << 2;
      while (table[slot + 1] !== 0) slot = (slot + 4) & mask4;
      table[slot] = s;
      table[slot + 1] = old[i + 1];
      table[slot + 2] = old[i + 2];
      table[slot + 3] = h;
    }
  }

  let i = 0;
  while (i < n) {
    let c = buf[i];
    if (c < 97 || c > 122) { i++; continue; }
    const start = i;
    let h = 0;
    while (i < n) {
      c = buf[i];
      if (c < 97 || c > 122) break;
      h = ((h << 5) - h + c) | 0;
      i++;
    }
    const len = i - start;

    probe: while (true) {
      let slot = ((h ^ (h >>> 16)) & mask) << 2;
      while (true) {
        const s = table[slot];
        if (table[slot + 1] === 0) {
          if (distinct >= growAt) { grow(); continue probe; }
          table[slot] = start;
          table[slot + 1] = len;
          table[slot + 2] = 1;
          table[slot + 3] = h;
          distinct++;
          break probe;
        }
        if (table[slot + 3] === h && table[slot + 1] === len) {
          let same = true;
          for (let j = 0; j < len; j++) {
            if (buf[s + j] !== buf[start + j]) { same = false; break; }
          }
          if (same) { table[slot + 2]++; break probe; }
        }
        slot = (slot + 4) & mask4;
      }
    }
  }

  // Finish: single pass over the slots with a 10-entry insertion list.
  // Once the list is full, candidates below the current 10th count are
  // skipped without allocating their string; only ties at the threshold
  // pay for a latin1 string to compare lexicographically.
  const topWord = new Array(10);
  const topCount = new Int32Array(10);
  let topN = 0;
  let threshold = 0;
  for (let s = 0; s < table.length; s += 4) {
    const len = table[s + 1];
    if (len === 0) continue;
    const cnt = table[s + 2];
    if (topN === 10 && cnt < threshold) continue;
    const word = buf.toString('latin1', table[s], table[s] + len);
    if (topN === 10 && cnt === threshold && word >= topWord[9]) continue;
    let pos = topN;
    while (pos > 0 && (topCount[pos - 1] < cnt ||
        (topCount[pos - 1] === cnt && topWord[pos - 1] > word))) {
      if (pos < 10) { topWord[pos] = topWord[pos - 1]; topCount[pos] = topCount[pos - 1]; }
      pos--;
    }
    if (pos < 10) { topWord[pos] = word; topCount[pos] = cnt; }
    if (topN < 10) topN++;
    if (topN === 10) threshold = topCount[9];
  }
  for (let k = 0; k < topN; k++) out += topWord[k] + ' ' + topCount[k] + '\n';
}

if (name !== null) {
  const outPath = path.join(outDir, name.slice(0, -3) + '.out');
  try {
    fs.writeFileSync(outPath, out);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(outPath, out);
  }
}
