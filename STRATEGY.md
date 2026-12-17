# Strategy

## Reading the brief

Each input line is answered independently: strip spaces, upper-case, and
the line is `CC VALID` only when the first two characters are ASCII
letters, the length is 15–34, the shape is
`^[A-Z]{2}\d{2}[A-Z0-9]+$`, and the rearranged number (first four
characters moved to the end, letters expanded to 10–35) is 1 mod 97.
Anything else is `CC INVALID`, or `XX INVALID` when the first two
non-space characters are not both ASCII letters — including empty and
spaces-only lines, which still get an answer line. No country list is
consulted, so `XX…` can be valid and check digits 00/01/99 can pass.

## Algorithm

One pass over the input `Buffer`, two phases per line:

1. **Head phase** — the first four non-space characters. A 256-entry
   table maps each byte to its expanded value (digit 0–9, letter 10–35
   in either case, −1 otherwise), so classification, upper-casing and
   value lookup are the same table read, and "is a letter" is
   `value > 9`. The head accumulates exactly.
2. **Body phase** — a tight loop from the fifth character on,
   accumulating the expanded body and reducing mod 97 whenever it
   passes 10^7.

The rearrangement never materialises: the head always expands to
exactly six digits (letter, letter, digit, digit), so the rearranged
number is `body * 10^6 + head`, and `10^6 mod 97 = 27`. Validity is
`(body mod 97) * 27 + head ≡ 1 (mod 97)` together with the shape and
length checks gathered along the way. No BigInt, no regex, no string
allocation per line; answers are written byte by byte into one
preallocated buffer that starts at half the input size and doubles if
a mostly-empty-lines test outgrows it.

## Tuning

Variants were benchmarked in-process (interleaved rounds, best/average
of repeated runs) on synthetic 100k-line mixes shaped like the ten
hidden tests described in the rules (mostly valid, layouts, letters,
long lines, XX-heavy, check digits, lengths, odd characters, single
errors, mixed), each mix verified byte-exact against a naive BigInt
implementation of the brief:

- Skipping to the next newline with `Buffer.indexOf` once a line is
  known invalid was about **2× slower** — the call overhead dwarfs the
  scan it saves, even on long junk lines. A manual newline scan was
  also slower than just finishing the line.
- A 12×-input output allocation (the worst case) cost far more than
  half-input with doubling growth.
- Structured head/body phases beat one loop with per-character
  position branches (~140ms vs ~164ms per 10 mixes locally).
- Byte-wise suffix writes beat `writeUInt32LE` chunks; a multiplier
  table and a second classification table both hurt.
- Reducing mod 97 only past 10^13 was slower than past 10^7 (large
  double modulo), so the threshold stayed at 10^7, matching the
  reference's approach there.

## Verification

- All three public examples (brief, edges, ~95k-line practice)
  byte-identical to the reference outputs.
- 60,009 fuzz lines across every kind the rules enumerate (valid in
  all layouts/cases, check digits 00/01/02/97/98/99, one-error lines,
  checksum-passing 13/14/35/36/40/55/70-char lines, letters in check
  digits, punctuation and non-ASCII letters inside, fewer than two
  leading letters, empty/spaces-only lines, junk) byte-identical to a
  naive BigInt reference.
- All ten synthetic mixes byte-identical; two runs of the practice
  example byte-identical (deterministic).
- End-to-end locally ~165–221ms per 100k-line test including Node
  startup, against the 1.9s cap; the rules put the reference at
  0.33–0.40s per hidden test on the graders, so the entry sits in the
  same band with headroom to spare on either machine.
