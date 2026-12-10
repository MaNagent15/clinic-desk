// A3 rule check: keyword red flags from red-flags.json, before the LLM.
// Plain JavaScript with no imports: the build script copies it into the n8n Code node.
// Used by tests/run-rules.mjs to test the rules alone.

function normalizeText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[ۀة]/g, 'ه')
    .replace(/[ً-ْٰ]/g, '')                                   // Arabic diacritics
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))                 // Persian digits
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))                 // Arabic digits
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, ' ');
}

function escapeRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

// Persian words take attached endings (تبم، زخمش، ...); English words need a clean end.
const FA_SUFFIX = '(?:م|ت|ش|مان|تان|شان|ی|ها|های|هایم|ام|اش|ه)?';   // ه: spoken «است» (شدیده)
const NOT_LETTER = '[^\\p{L}\\p{N}]';

function keywordRegex(kw, lang) {
  const parts = normalizeText(kw).trim().split(/[\s‌]+/).map(escapeRegex);
  const body = parts.join('[\\s\\u200c]*');
  const end = lang === 'fa' ? FA_SUFFIX + '(?=' + NOT_LETTER + '|$)' : '(?=' + NOT_LETTER + '|$)';
  return new RegExp('(?<=' + NOT_LETTER + '|^)' + body + end, 'gu');
}

// A keyword is negated when a negation sits right next to it:
// Persian: within the next 2 words (تب ندارم، ورم نیست) or just before it (بدون تب).
// English: within the 3 words before it (no fever, don't have a fever).
const FA_NEG_AFTER = /^[\s‌]*(?:[^\s]+[\s‌]+)?(?:ندارم|ندارد|نداره|نداشتم|نداشت|نیست|نیستم|نشده|نشد|نکرده|نکردم|نه)(?=[^\p{L}]|$)/u;
// Not "نمی...": in «پایم ورم کرده نمی‌توانم راه بروم» it negates the next verb, not the sign.
const FA_NEG_BEFORE = /(?:بدون|هیچ|نه)[\s‌]*$/u;
const EN_NEG_BEFORE = /(?:^|[^\p{L}])(?:no|not|don't|dont|doesn't|didn't|without|never|denies|haven't|hasn't|isn't|aren't|wasn't)(?:[\s,]+[\p{L}']+){0,2}[\s,]*$/u;

function isNegated(text, start, end, lang) {
  if (lang === 'fa') {
    return FA_NEG_AFTER.test(text.slice(end, end + 30)) || FA_NEG_BEFORE.test(text.slice(Math.max(0, start - 12), start));
  }
  return EN_NEG_BEFORE.test(text.slice(Math.max(0, start - 40), start));
}

const PRIORITY_ORDER = ['P1', 'P2', 'P3', 'P4'];
function higherPriority(a, b) {
  if (!a) return b; if (!b) return a;
  return PRIORITY_ORDER.indexOf(a) <= PRIORITY_ORDER.indexOf(b) ? a : b;
}

// Returns { hits: [{id, priority, keyword, negated}], rule_hits: [ids], priority: 'P1'|'P2'|null }
function checkRules(rawText, redFlags) {
  const text = normalizeText(rawText);
  const hits = [];
  for (const rule of redFlags.rules) {
    for (const lang of ['fa', 'en']) {
      for (const kw of rule[lang] || []) {
        const re = keywordRegex(kw, lang);
        let m;
        while ((m = re.exec(text)) !== null) {
          hits.push({ id: rule.id, priority: rule.priority, keyword: kw,
                      negated: isNegated(text, m.index, m.index + m[0].length, lang) });
        }
      }
    }
  }
  const live = hits.filter(h => !h.negated);
  const ids = [...new Set(live.map(h => h.id))];
  const priority = live.reduce((p, h) => higherPriority(p, h.priority), null);
  return { hits, rule_hits: ids, priority };
}

if (typeof module !== 'undefined') module.exports = { checkRules, normalizeText, higherPriority, PRIORITY_ORDER };
