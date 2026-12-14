# Fastest Top-10 Word Frequency Sprint in Node

![make.fun bounty](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)
![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/berkahmuse/wordfreq-syukuran/rank.svg)
![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/berkahmuse/wordfreq-syukuran/reward.svg)

Entry for the make.fun bounty
[u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636):
read lowercase ASCII words (`a-z`, separated by whitespace) from
`/input/<id>.in` and write the 10 most frequent words to
`/output/<id>.out` as `<word> <count>`, count descending, ties broken by
word ascending. Lowest CPU time wins.

## Approach

`main.ts` is plain JavaScript (Node 22, standard library only) built
around a custom open-addressing hash table over the raw input `Buffer`:

- One interleaved `Int32Array`, stride 4 per slot:
  `[startOffset, len, count, hash]`. `len === 0` marks an empty slot, so
  the zero-initialised array needs no fill pass.
- Capacity is the smallest power of two `>= max(1024, inputBytes / 6)`
  (benchmarked best of /3, /4, /6, /8); if distinct words ever exceed
  85% of capacity the table doubles and rehashes, so it can never fill
  up or loop forever.
- The scan walks bytes once: skip non-`a-z`, hash each word with
  `h = h * 31 + c` while scanning it, probe linearly from
  `(h ^ (h >>> 16)) & mask`. A slot matches only when hash **and**
  length **and** every byte of the stored word equal the current word,
  so crafted hash collisions are counted correctly. No string is
  allocated per word occurrence, and words like `constructor` are just
  bytes.
- Finish is one pass over the slots with a 10-entry insertion list:
  candidates below the current 10th count are skipped without
  allocating their string; only threshold ties materialise a latin1
  string for the lexicographic comparison. Nothing is fully sorted.
- Input/output directories come from `MAKEFUN_INPUT_DIR` /
  `MAKEFUN_OUTPUT_DIR`, falling back to `/input` and `/output`; the
  answer is written in a single `writeFileSync` (creating the output
  directory only if the first write hits `ENOENT`).

## Benchmarks

Local machine (shared VM, Node v24.22.1; grader runs Node 22), in-process
timing including file read/write, best of 30 after warm-up, two runs:

| input | this entry | scan + `Map` baseline |
| --- | --- | --- |
| practice example, 1.30 MiB | **13.0–13.2 ms** | 51.2–51.5 ms |
| practice ×3, 3.91 MiB | **39.4–39.9 ms** | 119.9–120.6 ms |
| ~88k distinct words, 2.75 MiB | **32.0–32.9 ms** | 183.9–193.8 ms |

The first version (capacity /4, `-1` empty markers with a fill pass,
collect-and-sort finish) measured 35.4 ms / 50.4 ms / 115.0 ms best on
the same inputs; the threshold-insertion finish and `/6` sizing are
where most of the gain came from, especially on many-distinct inputs.

Correctness was checked against the 4 kit examples byte-for-byte plus
20 hand-built and fuzz cases (ties at the rank-10 cut, prefix ties,
3000-letter words, `constructor`, a real hash-collision pair, counts
above 65535 and at 131074, whitespace runs, empty input, grow-path
stress with a forced 16-slot table): 24/24 passed.

## License

MIT — see [LICENSE](LICENSE).
