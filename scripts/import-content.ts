/**
 * Импорт контента из таблиц (xlsx или CSV-выгрузки листа) в public/content/*.json.
 *
 *   npm run import                 — читает content-src/ и перезаписывает public/content/
 *   npm run import -- --src DIR    — другая папка с таблицами
 *   npm run import:check           — ничего не пишет, сравнивает результат с текущими JSON
 *
 * Имена файлов (xlsx или csv с тем же началом имени):
 *   «Русские песни», «Зарубежные песни» (листы «Зарубежные песни» и «Запас»),
 *   «События — основная колода», «Блиц — банк вопросов», «Реплики комментатора»,
 *   «Что было раньше — банк 300» (лист «Ведущий — 300»), «Видео» (необязательно).
 * Импортируются только строки «Утверждено» и без флажка «Год проверить».
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as XLSX from 'xlsx';

const args = process.argv.slice(2);
const CHECK = args.includes('--check');
const SRC = path.resolve(args.includes('--src') ? args[args.indexOf('--src') + 1] : 'content-src');
const OUT = path.resolve('public/content');

const warnings: string[] = [];
const warn = (m: string) => warnings.push(m);
type Row = Record<string, any>;

/** Находит файл по началу имени (xlsx/xls/csv). */
function findFile(prefix: string): string | null {
  if (!fs.existsSync(SRC)) return null;
  const f = fs.readdirSync(SRC).find((n) => n.normalize('NFC').startsWith(prefix) && /\.(xlsx|xls|csv)$/i.test(n));
  return f ? path.join(SRC, f) : null;
}

/** Строки листа как объекты по заголовку. Для CSV лист один — берётся он. */
function readSheet(file: string, sheet?: string): Row[] {
  const wb = XLSX.read(fs.readFileSync(file), { type: 'buffer', raw: false });
  const name = sheet && wb.SheetNames.includes(sheet) ? sheet : file.toLowerCase().endsWith('.csv') || !sheet ? wb.SheetNames[0] : null;
  if (!name) throw new Error(`${path.basename(file)}: нет листа «${sheet}»`);
  return XLSX.utils.sheet_to_json<Row>(wb.Sheets[name], { defval: '' }).map((r, i) => ({ ...r, __row: i + 2 }));
}

const str = (v: any) => String(v ?? '').trim();
const bool = (v: any) => v === true || /^(true|да|1|x|✓|☑)$/i.test(str(v));
const int = (v: any) => (str(v) === '' ? NaN : Number(str(v)));
const approved = (r: Row) => str(r['Статус']) === 'Утверждено' && !bool(r['Год проверить']);
/** Кодирование как у urllib.parse.quote: ' ( ) ! * тоже кодируются. */
const quote = (t: string) => encodeURIComponent(t).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const isTrack = (u: string) => /open\.spotify\.com\/(intl-[a-z]+\/)?track\//.test(u);

// ---------- Песни ----------
function songRow(r: Row, id: string, lang: 'ru' | 'foreign', extra: Row = {}) {
  const year = int(r['Год']);
  if (!Number.isInteger(year)) { warn(`${id}: нет года`); return null; }
  // Пустая ссылка → поиск Spotify по «название исполнитель» (раздел 14: цепочка запасных ссылок).
  const url = str(r['Spotify']) || `https://open.spotify.com/search/${quote(`${str(r['Песня'])} ${str(r['Исполнитель'])}`)}`;
  const s: Row = {
    id, kind: 'song', title: str(r['Песня']), artist: str(r['Исполнитель']), year,
    spotifyUrl: url, lang, tier: int(r['Эшелон']) || 2, explicit: bool(r['Мат (только 18+)']), yearVerified: true,
  };
  if (lang === 'foreign') {
    if (str(r['Категория'])) s.category = str(r['Категория']);
    Object.assign(s, extra);
    if (str(r['Чем известна'])) s.fact = str(r['Чем известна']);
  }
  return s;
}

function importSongs() {
  const out: Row[] = [];
  const ru = findFile('Русские песни');
  if (ru) {
    for (const r of readSheet(ru, 'Русские песни')) if (approved(r)) { const s = songRow(r, `ru-${r.__row}`, 'ru'); if (s) out.push(s); }
  } else warn('Нет таблицы «Русские песни»');
  const en = findFile('Зарубежные песни');
  if (en) {
    for (const r of readSheet(en, 'Зарубежные песни')) if (approved(r)) { const s = songRow(r, `en-${r.__row}`, 'foreign'); if (s) out.push(s); }
    if (en.toLowerCase().endsWith('.xlsx')) {
      for (const r of readSheet(en, 'Запас')) if (approved(r)) { const s = songRow(r, `enz-${r.__row}`, 'foreign', { reserve: true }); if (s) out.push(s); }
    }
  } else warn('Нет таблицы «Зарубежные песни»');
  const zap = findFile('Запас');
  if (zap) for (const r of readSheet(zap)) if (approved(r)) { const s = songRow(r, `enz-${r.__row}`, 'foreign', { reserve: true }); if (s) out.push(s); }
  // дубликаты
  const seen = new Map<string, string>();
  for (const s of out) {
    const k = `${s.artist}|${s.title}`.toLowerCase();
    if (seen.has(k)) warn(`Дубликат песни: ${s.artist} — ${s.title} (${seen.get(k)}, ${s.id})`);
    else seen.set(k, s.id);
  }
  const tracks = out.filter((s) => isTrack(s.spotifyUrl)).length;
  console.log(`  песни: ${out.length} (прямых ссылок на трек: ${tracks})`);
  return out;
}

// ---------- События ----------
const THEMES: Record<string, string> = { 'Поп-культура': 'pop', 'Спорт': 'sport', 'История': 'history' };
function importEvents() {
  const f = findFile('События');
  if (!f) { warn('Нет таблицы «События — основная колода»'); return []; }
  const out: Row[] = [];
  for (const r of readSheet(f, 'События')) {
    if (!approved(r)) continue;
    const id = str(r['ID']);
    const year = int(r['Год']);
    if (!Number.isInteger(year) || year < 1900) { warn(`${id}: год ${str(r['Год'])} — нужен 1900 или позже, строка пропущена`); continue; }
    const theme = THEMES[str(r['Тема'])];
    if (!theme) warn(`${id}: неизвестная тема «${str(r['Тема'])}», ставлю pop`);
    out.push({ id, kind: 'event', text: str(r['Событие (текст карточки)'] ?? r['Событие']), year, theme: theme ?? 'pop', subtheme: str(r['Подтема']), yearVerified: true });
  }
  console.log(`  события: ${out.length}`);
  return out;
}

// ---------- Блиц ----------
const LEVELS: Record<string, string> = { 'Лёгкий': 'easy', 'Легкий': 'easy', 'Средний': 'medium', 'Сложный': 'hard' };
const TYPES: Record<string, string> = { 'Порядок': 'order', 'Год': 'year', 'Что / где': 'where' };
const splitList = (v: any) => str(v).split(';').map((x) => x.trim().replace(/^'/, '')).filter(Boolean);
function importBlitz() {
  const f = findFile('Блиц');
  if (!f) { warn('Нет таблицы «Блиц — банк вопросов»'); return []; }
  const out: Row[] = [];
  for (const r of readSheet(f, 'Вопросы')) {
    if (!approved(r)) continue;
    const id = str(r['ID']);
    const type = TYPES[str(r['Тип'])];
    if (!type) { warn(`${id}: неизвестный тип «${str(r['Тип'])}»`); continue; }
    const q: Row = { id, type, direction: str(r['Направление']), level: LEVELS[str(r['Сложность'])] ?? 'medium' };
    if (str(r['Чем каверзный'])) q.tricky = str(r['Чем каверзный']);
    const keys = splitList(r['Ключи для исключения карточек']);
    if (keys.length) q.excludeKeys = keys;
    q.text = str(r['Вопрос']);
    const ans = str(r['Правильный ответ']);
    if (type === 'order') {
      // «Б → А → В (2004, 2005, 2006)»: годы идут в порядке ответа.
      const m = ans.match(/^([АБВ])\s*→\s*([АБВ])\s*→\s*([АБВ])\s*\(([^)]*)\)/);
      const years = m ? m[4].split(/[,;]/).map((x) => Number(x.trim())) : [];
      if (!m || years.length !== 3 || years.some((y) => !Number.isInteger(y))) { warn(`${id}: не разобран ответ «${ans}»`); continue; }
      const byLetter: Record<string, number> = { [m[1]]: years[0], [m[2]]: years[1], [m[3]]: years[2] };
      q.items = (['А', 'Б', 'В'] as const).map((L) => ({ text: str(r[`Пункт ${L}`]), year: byLetter[L] }));
      if (new Set(years).size < 3) warn(`${id}: одинаковые годы в «Порядке»`);
    } else if (type === 'year') {
      q.year = int(ans);
      if (!Number.isInteger(q.year)) { warn(`${id}: год ответа «${ans}»`); continue; }
    } else {
      q.answer = ans.replace(/^'/, ''); // апостроф — признак «текст» в таблице
      const al = splitList(r['Другие варианты ответа']);
      if (al.length) q.aliases = al;
    }
    out.push(q);
  }
  console.log(`  блиц: ${out.length}`);
  return out;
}

// ---------- Реплики комментатора ----------
const MODES: Record<string, string> = { 'Классический': 'classic', '18+': '18+', '18+ с матом': '18+mat' };
function importCommentator() {
  const f = findFile('Реплики');
  if (!f) { warn('Нет таблицы «Реплики комментатора»'); return []; }
  const voice = path.resolve('public/voice');
  const out: Row[] = [];
  for (const r of readSheet(f, 'Реплики')) {
    if (str(r['Статус']) !== 'Утверждено') continue;
    const id = str(r['ID']);
    const mode = MODES[str(r['Режим'])];
    if (!mode) { warn(`${id}: неизвестный режим «${str(r['Режим'])}»`); continue; }
    const audio = `voice/${id}.mp3`;
    if (!fs.existsSync(path.join(voice, `${id}.mp3`))) warn(`${id}: нет файла ${audio} — будет голос браузера`);
    out.push({ id, key: str(r['Ключ']), mode, text: str(r['Реплика']), audio, reference: str(r['Отсылка']) || null });
  }
  console.log(`  реплики: ${out.length}`);
  return out;
}

// ---------- Что было раньше? ----------
const QR_TYPES: Record<string, string> = { 'Трек Spotify': 'spotify_track' };
function qrType(v: string, url: string) {
  if (QR_TYPES[v]) return QR_TYPES[v];
  if (v.startsWith('Поиск Spotify')) return 'spotify_search';
  if (v.startsWith('Поиск Яндекс')) return 'yandex_search';
  return isTrack(url) ? 'spotify_track' : url.includes('yandex') ? 'yandex_search' : 'spotify_search';
}
function importBeforeAfter(songs: Row[], events: Row[]) {
  const f = findFile('Что было раньше');
  if (!f) { warn('Нет таблицы «Что было раньше — банк 300»'); return []; }
  const out: Row[] = [];
  const songIds = new Set(songs.map((s) => s.id));
  const usedSongs = new Map<string, string>();
  const eventTexts = new Set(events.map((e) => e.text.toLowerCase()));
  for (const r of readSheet(f, 'Ведущий — 300')) {
    const n = int(r['№']);
    if (!Number.isInteger(n)) continue;
    const id = String(n);
    const fmt = str(r['Формат']).startsWith('Песня') ? 'song_event' : 'event_event';
    const ya = int(r['Год А']); const yb = int(r['Год Б']);
    if (ya === yb) { warn(`Пара ${id}: годы А и Б совпадают`); continue; }
    const a: Row = { kind: fmt === 'song_event' ? 'song' : 'event', text: str(r['Вариант А']), year: ya };
    const b: Row = { kind: 'event', text: str(r['Вариант Б']), year: yb };
    if (fmt === 'song_event') {
      const url = str(r['Ссылка для QR']);
      if (!url) warn(`Пара ${id}: у песни нет ссылки для QR`);
      a.qrUrl = url;
      a.qrType = qrType(str(r['Тип ссылки для QR']), url);
      const line = int(r['Строка в колоде песен']);
      if (Number.isInteger(line)) {
        a.songId = `ru-${line}`;
        if (!songIds.has(a.songId)) warn(`Пара ${id}: песни ${a.songId} нет в колоде`);
        if (usedSongs.has(a.songId)) warn(`Пара ${id}: песня ${a.songId} уже есть в паре ${usedSongs.get(a.songId)}`);
        usedSongs.set(a.songId, id);
      }
    }
    for (const side of [a, b]) if (side.kind === 'event' && eventTexts.has(side.text.toLowerCase())) warn(`Пара ${id}: событие «${side.text}» есть и в основной колоде`);
    const section = n <= 200 ? 'base' : n <= 250 ? 'extra' : 'final';
    out.push({ id, format: fmt, a, b, theme: str(r['Тема события']), section, hostComment: str(r['Комментарий ведущему']) });
  }
  console.log(`  «Что было раньше?»: ${out.length}`);
  return out;
}

// ---------- Видео ----------
function importVideos() {
  const f = findFile('Видео');
  if (!f) return [];
  const out: Row[] = [];
  for (const r of readSheet(f)) {
    if (!approved(r)) continue;
    const raw = str(r['YouTube-ссылка или id'] || r['YouTube'] || r['YouTube-ссылка']);
    const m = raw.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/);
    const youtubeId = m ? m[1] : raw;
    const v: Row = { id: str(r['ID']), kind: 'video', youtubeId, year: int(r['Год']), caption: str(r['Подпись']), yearVerified: true };
    if (str(r['Начало (с)'])) v.start = int(r['Начало (с)']);
    if (str(r['Конец (с)'])) v.end = int(r['Конец (с)']);
    out.push(v);
  }
  console.log(`  видео: ${out.length}`);
  return out;
}

// ---------- Запуск ----------
console.log(`Таблицы: ${SRC}`);
const songs = importSongs();
const events = importEvents();
const files: Record<string, unknown> = {
  'songs.json': songs,
  'events.json': events,
  'blitz.json': importBlitz(),
  'commentator.json': importCommentator(),
  'before-after.json': importBeforeAfter(songs, events),
  'videos.json': importVideos(),
};

let diff = 0;
for (const [name, data] of Object.entries(files)) {
  if ((data as unknown[]).length === 0 && name !== 'videos.json') { console.log(`  ${name}: таблицы нет — файл не трогаю`); continue; }
  const text = JSON.stringify(data, null, 2) + '\n';
  const target = path.join(OUT, name);
  const old = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
  const same = old && JSON.stringify(JSON.parse(old)) === JSON.stringify(data);
  if (CHECK) {
    if (!same) { diff++; console.log(`  ✗ ${name} отличается от текущего`); } else console.log(`  ✓ ${name} совпадает`);
  } else if (!same) fs.writeFileSync(target, text);
}
if (warnings.length) {
  console.log(`\nПредупреждения (${warnings.length}):`);
  for (const w of warnings.slice(0, 60)) console.log('  - ' + w);
  if (warnings.length > 60) console.log(`  … и ещё ${warnings.length - 60}`);
}
if (CHECK && diff) process.exit(1);
