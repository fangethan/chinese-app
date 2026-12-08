# Dictionary data licence

`cedict.json` is an adaptation of **CC-CEDICT** (MDBG, https://www.mdbg.net/chinese/dictionary?page=cc-cedict),
licensed under **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)**:
https://creativecommons.org/licenses/by-sa/4.0/

This adaptation is shared under the same licence (CC BY-SA 4.0). It is **not** covered by the MIT licence of the
app's source code.

## Changes

Made by `scripts/build-dictionaries.mjs` from the `cedict-json` package (release 2025-12-13):

- Removed glosses that only point elsewhere ("variant of …", "old variant of …", "used in …", "see …",
  "surname …", "CL: …", "abbr. for …", "erhua variant of …"); entries left with no gloss were dropped.
- Rewrote `u:` in pinyin as `ü`.
- Stored as compact JSON arrays `[simplified, traditional, pinyin, "gloss/gloss"]`.
