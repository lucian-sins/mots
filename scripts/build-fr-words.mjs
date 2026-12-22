// Builds src/data/fr-words.ts: a flat, sorted list of French word forms (lowercase, one per line),
// expanded from the Dicollecte / Grammalecte Hunspell dictionary (MPL-2.0),
// gzipped and stored as a base64 string so every bundler (Vite, Vitest, Vercel) ships it as plain code.
//
//   node scripts/build-fr-words.mjs            # downloads fr.dic + fr.aff, writes src/data/fr-words.ts
//   node scripts/build-fr-words.mjs <dir>      # uses <dir>/fr.dic and <dir>/fr.aff instead
//
// Run it from anywhere; it only writes src/data/fr-words.ts. Downloaded files are treated as data only.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const BASE = "https://raw.githubusercontent.com/LibreOffice/dictionaries/master/fr_FR/dictionaries";
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data", "fr-words.ts");

async function source() {
  const dir = process.argv[2] ?? mkdtempSync(join(tmpdir(), "fr-dict-"));
  if (!process.argv[2]) {
    for (const name of ["fr.aff", "fr.dic"]) {
      const res = await fetch(`${BASE}/${name}`);
      if (!res.ok) throw new Error(`download ${name}: ${res.status}`);
      writeFileSync(join(dir, name), Buffer.from(await res.arrayBuffer()));
    }
  }
  return { aff: readFileSync(join(dir, "fr.aff"), "utf8"), dic: readFileSync(join(dir, "fr.dic"), "utf8") };
}

/** Two-character flags ("FLAG long"). */
const flagsOf = (s) => (s ? s.match(/../g) ?? [] : []);

function parseAff(text) {
  const rules = new Map(); // flag → { type, cross, entries[] }
  const special = {};
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].trim().split(/\s+/);
    const key = parts[0];
    if (key === "NEEDAFFIX" || key === "FORBIDDENWORD" || key === "CIRCUMFIX") special[key] = parts[1];
    if (key !== "SFX" && key !== "PFX") continue;
    const [, flag, a, b, c] = parts;
    if (/^[YN]$/.test(a) && /^\d+$/.test(b) && parts.length <= 4) {
      rules.set(flag, { type: key, cross: a === "Y", entries: [] });
      continue;
    }
    const rule = rules.get(flag);
    if (!rule) continue;
    const strip = a === "0" ? "" : a;
    const [addRaw, cont = ""] = b.split("/");
    const add = addRaw === "0" ? "" : addRaw;
    const cond = c === "." ? null : new RegExp(key === "SFX" ? `${c}$` : `^${c}`, "u");
    rule.entries.push({ strip, add, cont: flagsOf(cont), cond });
  }
  return { rules, special };
}

function applyRule(word, rule, entry) {
  if (entry.cond && !entry.cond.test(word)) return null;
  if (rule.type === "SFX") {
    if (!word.endsWith(entry.strip)) return null;
    return word.slice(0, word.length - entry.strip.length) + entry.add;
  }
  if (!word.startsWith(entry.strip)) return null;
  return entry.add + word.slice(entry.strip.length);
}

const { aff, dic } = await source();
const { rules, special } = parseAff(aff);
const words = new Set();
// Two-letter entries in the dictionary include unit symbols and abbreviations (ab, aj, bq...):
// keep only real French words of that length.
const SHORT = new Set("a à y en on un te me se ne ce de le la il tu je si où ou et au du eh ah oh ai as va ma ta sa ni nu os ré ô ça mi do fa sol la si lu vu eu su pu dû mû né ex us ci là ha hé hi ho hu ouf".split(" "));
const keep = (w) => {
  const f = w.toLowerCase().replace(/[’ʼ]/g, "'").normalize("NFC");
  if (!/^[a-zàâäáãçéèêëíîïñóôöõúùûüÿœæ'-]+$/.test(f) || f.endsWith("'") || f.endsWith("-") || f.startsWith("-") || f.length > 40) return;
  if (f.length <= 2 && !SHORT.has(f)) return;
  words.add(f);
};

for (const line of dic.split(/\r?\n/).slice(1)) {
  if (!line || line.startsWith("#")) continue;
  const [head] = line.split(/\s+/);
  const slash = head.indexOf("/");
  const base = slash < 0 ? head : head.slice(0, slash);
  const flags = flagsOf(slash < 0 ? "" : head.slice(slash + 1));
  if (flags.includes(special.FORBIDDENWORD)) continue;
  const needsAffix = flags.includes(special.NEEDAFFIX);
  if (!needsAffix) keep(base);
  // Level 1: suffixes and prefixes of the base; level 2: the continuation flags of what they produced.
  const expand = (word, fl, depth, allowPrefix) => {
    const sufs = [];
    for (const f of fl) {
      const rule = rules.get(f);
      if (!rule || rule.type !== "SFX") continue;
      for (const e of rule.entries) {
        const w = applyRule(word, rule, e);
        if (w === null) continue;
        sufs.push({ w, cont: e.cont, cross: rule.cross });
      }
    }
    const results = [];
    for (const s of sufs) {
      results.push(s.w);
      if (depth < 2 && s.cont.length) results.push(...expand(s.w, s.cont, depth + 1, allowPrefix));
    }
    if (allowPrefix) {
      for (const f of fl) {
        const rule = rules.get(f);
        if (!rule || rule.type !== "PFX") continue;
        for (const e of rule.entries) {
          if (e.add.endsWith("'")) continue; // elisions are split by the tokenizer, not stored
          const w = applyRule(word, rule, e);
          if (w === null) continue;
          results.push(w);
          if (rule.cross) for (const s of sufs) {
            if (!s.cross) continue;
            const pw = applyRule(s.w, rule, e);
            if (pw !== null) results.push(pw);
          }
        }
      }
    }
    return results;
  };
  for (const w of expand(base, flags, 1, true)) keep(w);
}

const sorted = [...words].sort();
const gz = gzipSync(Buffer.from(sorted.join("\n"), "utf8"), { level: 9 });
writeFileSync(out, `// Generated by scripts/build-fr-words.mjs from the Dicollecte French dictionary (MPL-2.0). Do not edit.\n// ${sorted.length} lowercase word forms, one per line, gzipped, base64.\nexport default "${gz.toString("base64")}";\n`);
console.log(`${sorted.length} words, ${(gz.length / 1024 / 1024).toFixed(2)} MiB gzipped → ${out}`);
