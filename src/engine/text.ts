// Проверка текстовых ответов: нормализация, транслитерация, Левенштейн, синонимы (ТЗ §8).

const TR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

export function normalize(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/&/g, ' and ')
    .replace(/[«»"'`’‘“”.,!?:;()[\]{}\-–—_/\\|*+#@]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function translit(s: string): string {
  return [...s].map((ch) => (ch in TR ? TR[ch] : ch)).join('')
    // упрощаем латиницу, чтобы «Kino»/«Кино», «Zemfira»/«Земфира» сходились
    .replace(/[jy]/g, 'i').replace(/w/g, 'v').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/c/g, 'k').replace(/q/g, 'k').replace(/x/g, 'ks').replace(/h/g, '');
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

function variants(s: string): string[] {
  const n = normalize(s);
  const noArticle = n.replace(/^(the|a|an) /, '');
  // «Название (feat. X)» / «Исполнитель & Y» — принимаем и основную часть
  const head = normalize(s.split(/\(|\bfeat\b|\bft\b|,| и | & | x /i)[0] || s);
  return [...new Set([n, noArticle, head].filter(Boolean))];
}

/** Похож ли ответ на правильный (предложение для ведущего; последнее слово за ним). */
export function fuzzyMatch(input: string | undefined | null, correct: string, aliases: string[] = []): boolean {
  if (!input || !normalize(input)) return false;
  const given = translit(normalize(input));
  for (const target of [correct, ...aliases]) {
    for (const v of variants(target)) {
      const t = translit(v);
      if (!t) continue;
      if (given === t) return true;
      const threshold = t.length <= 4 ? 0 : t.length <= 8 ? 1 : t.length <= 14 ? 2 : 3;
      if (levenshtein(given, t) <= threshold) return true;
      // частичный ответ на длинное название: «teen spirit» для «smells like teen spirit» — нет,
      // засчитываем только если ответ покрывает не меньше 80% символов
      if (t.includes(given) && given.length >= t.length * 0.8) return true;
    }
  }
  return false;
}
