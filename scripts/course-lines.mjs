import fs from 'node:fs';
import path from 'node:path';

/**
 * Every course line with an id, from the built lesson JSON (plain Node can't import the app's courseLines): id → text.
 * Accepted answers are left out on purpose: their ids come from the app filling in slots ({food} …), and they have no
 * English to compare; the native-editor review covers them.
 */
export function courseLines(lang) {
  const lines = new Map();
  for (const f of fs.readdirSync('src/content/course').filter((n) => n.startsWith(`${lang}-`) && n.endsWith('.json'))) {
    const stage = JSON.parse(fs.readFileSync(path.join('src/content/course', f), 'utf8'));
    const add = (x) => { if (x?.id && x.text && !lines.has(x.id)) lines.set(x.id, x.text); };
    for (const u of stage.units) [...u.items, ...(u.phrases ?? []), ...(u.dialogue ?? [])].forEach(add);
    for (const st of stage.stories ?? []) [...st.sentences, ...st.questions].forEach(add);
  }
  return lines;
}
