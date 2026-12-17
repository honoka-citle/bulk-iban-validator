// Bulk IBAN checksum validator.
//
// One pass over the input bytes, in two phases per line: the first four
// non-space characters (country letters and check digits), then a tight
// body loop. Spaces are skipped as they come; a-z needs no separate
// upper-casing because the value table maps both cases to the same
// expanded checksum value (0-9 for a digit, 10-35 for a letter, -1 for
// anything else, which also makes "is a letter" just value > 9).
//
// Checksum without moving characters: the rearranged number is the body
// (characters from the fifth on, expanded) followed by the first four
// characters expanded. The first four are letter, letter, digit, digit,
// which always expand to exactly six digits, so
//   rearranged mod 97 = (body mod 97) * 10^6 + head  (mod 97)
// and 10^6 mod 97 = 27. The head is accumulated exactly (six digits);
// the body is reduced mod 97 whenever it grows past 10^7, so every
// intermediate stays far inside double precision and no BigInt is needed.
//
// Answers go into one preallocated buffer, written byte by byte. The
// buffer starts at half the input size (an answer line is at most 11
// bytes for a line of at least a newline, and typical lines are far
// longer) and doubles if a test of mostly empty lines outgrows it.
//
// Measured on synthetic mixes shaped like the ten hidden tests (valid,
// layouts, letters, long lines, XX-heavy, check digits, lengths, odd
// characters, single errors, mixed), this shape beat: skipping to the next newline with Buffer.indexOf once a line is
// known invalid (the call overhead dwarfs the scan it saves), a second
// classification table, a multiplier table, writeUInt32LE suffixes, a
// 12x-input output allocation, and reducing mod 97 only past 10^13.

import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const VAL = new Int16Array(256).fill(-1);
for (let d = 0; d < 10; d++) VAL[48 + d] = d;
for (let i = 0; i < 26; i++) {
  VAL[65 + i] = 10 + i;
  VAL[97 + i] = 10 + i;
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;
let cap = (n >> 1) + 4096;
let out = Buffer.allocUnsafe(cap);
let o = 0;
let i = 0;

while (i < n) {
  if (o + 12 > cap) {
    const bigger = Buffer.allocUnsafe(cap * 2);
    out.copy(bigger);
    out = bigger;
    cap *= 2;
  }
  let c0 = 0x58; // 'X'
  let c1 = 0x58; // 'X'
  let head = 0;
  let body = 0;
  let count = 0;
  let bad = 0;
  let lead = 0; // leading ASCII letters seen, capped at 2
  let done = 0; // line ended inside the head phase

  // First four non-space characters.
  while (count < 4) {
    if (i >= n) { done = 1; break; }
    const b = buf[i++];
    if (b === 10) { done = 1; break; }
    if (b === 32) continue;
    const v = VAL[b];
    count++;
    if (count <= 2) {
      if (v > 9) {
        if (count === 1) { c0 = b & ~32; lead = 1; }
        else { c1 = b & ~32; if (lead === 1) lead = 2; }
      } else bad = 1;
    } else if (v < 0 || v > 9) bad = 1; // check digits must be digits
    if (!bad) head = head * (v > 9 ? 100 : 10) + v;
  }

  // Body: everything from the fifth character on.
  while (!done && i < n) {
    const b = buf[i++];
    if (b === 10) break;
    if (b === 32) continue;
    const v = VAL[b];
    count++;
    if (v < 0 || count > 34) { bad = 1; continue; }
    if (bad) continue;
    body = body * (v > 9 ? 100 : 10) + v;
    if (body > 10000000) body %= 97;
  }

  if (lead !== 2) { c0 = 0x58; c1 = 0x58; }
  out[o] = c0;
  out[o + 1] = c1;
  out[o + 2] = 32;
  if (!bad && count >= 15 && count <= 34 &&
      ((body % 97) * 27 + head) % 97 === 1) {
    out[o + 3] = 0x56; // V
    out[o + 4] = 0x41; // A
    out[o + 5] = 0x4c; // L
    out[o + 6] = 0x49; // I
    out[o + 7] = 0x44; // D
    out[o + 8] = 10;
    o += 9;
  } else {
    out[o + 3] = 0x49; // I
    out[o + 4] = 0x4e; // N
    out[o + 5] = 0x56; // V
    out[o + 6] = 0x41; // A
    out[o + 7] = 0x4c; // L
    out[o + 8] = 0x49; // I
    out[o + 9] = 0x44; // D
    out[o + 10] = 10;
    o += 11;
  }
}

const id = name.endsWith('.in') ? name.slice(0, -3) : name;
try {
  writeFileSync(outDir + '/' + id + '.out', out.subarray(0, o));
} catch {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(outDir + '/' + id + '.out', out.subarray(0, o));
}
