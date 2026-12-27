# Dictionary data licence

`cedict.dict` (JSON) is an adaptation of **CC-CEDICT** (MDBG, https://www.mdbg.net/chinese/dictionary?page=cc-cedict),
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

# Cantonese dictionary data licence

`cccanto.dict` (JSON) and `canto-readings.json` are adaptations of **CC-Canto** and the **CC-CEDICT Cantonese readings**,
copyright (c) 2015-16 Pleco Software Incorporated (https://cantonese.org/download.html: `cccanto-170202.zip` and
`cccedict-canto-readings-150923.zip`), licensed under **Creative Commons Attribution-ShareAlike 3.0 (CC BY-SA 3.0)**:
https://creativecommons.org/licenses/by-sa/3.0/

These adaptations are shared under the same licence (CC BY-SA 3.0), not the app's MIT licence.

## Changes

Made by `scripts/build-cantonese-dict.mjs` (run it on the unzipped downloads):

- `cccanto.dict`: every CC-Canto entry with a gloss, as `[traditional, simplified, pinyin, jyutping, "gloss/gloss"]`
  (pinyin lower-cased; trailing `# …` source notes removed).
- `canto-readings.json`: only the readings of words `to-jyutping` doesn't know and would read differently, as
  `{ traditional: jyutping }`; readings with typing mistakes were dropped.

# Everyday words data licence

`everyday.dict` (JSON) is made from sentences written and translated by people on **Tatoeba** (https://tatoeba.org,
CC BY 2.0 FR: https://creativecommons.org/licenses/by/2.0/fr/) and the words in `cedict.dict`, and is shared under
CC BY-SA 4.0 like that file.

## Changes

Made by `scripts/build-everyday-words.mjs`. No sentence is included, only:

- `answers`: for an English word, the one or two Chinese words its sentences are translated with most.
- `uses`: how many Chinese sentences use a word, up to 30.
