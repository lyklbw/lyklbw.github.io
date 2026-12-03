import { parseFrontmatter } from './frontmatter';

// 公开文章：构建时自动扫描 src/blogs 下的所有 md，读取顶部 frontmatter 生成列表。
// 加新公开文章 = 放一个命名正确（<分类>/<slug>.<zh|en>.md）、带 frontmatter 的 md 文件即可。
// 分类(category)取自所在文件夹名。
const publicModules = import.meta.glob('/src/blogs/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export const CATEGORIES = {
  tech: { zh: '技术', en: 'Tech' },
  life: { zh: '生活', en: 'Life' },
  reading: { zh: '阅读', en: 'Reading' },
};

export function buildBlogList(modules) {
  const map = new Map();
  for (const [path, raw] of Object.entries(modules)) {
    const m = /\/blogs\/([^/]+)\/([^/]+)\.(zh|en)\.md$/.exec(path);
    if (!m) continue;
    const [, category, slug] = m;
    const { data } = parseFrontmatter(raw);
    const key = `${category}/${slug}`;
    const entry = map.get(key) || { category, slug, date: '', title: { zh: '', en: '' } };
    if (data.title_zh) entry.title.zh = data.title_zh;
    if (data.title_en) entry.title.en = data.title_en;
    if (data.date) entry.date = data.date;
    if (data.hidden === 'true') entry.hidden = true;
    map.set(key, entry);
  }
  return [...map.values()];
}

// frontmatter 写 `hidden: true` 的文章（没写完的草稿）：线上不出现在列表里；
// 本地 dev 预览照常显示，标题前加 🚧，方便继续写。
const DRAFT_MARK = '🚧 ';
export const publicPosts = buildBlogList(publicModules)
  .filter((p) => !p.hidden || import.meta.env.DEV)
  .map((p) => (p.hidden
    ? { ...p, title: { zh: DRAFT_MARK + (p.title.zh || p.title.en), en: DRAFT_MARK + (p.title.en || p.title.zh) } }
    : p));

function parseDate(date) {
  const [y, m, d] = String(date || '').split('-').map(Number);
  return { y: y || 0, m: m || 0, d: d || 0 };
}

export function sortByDateDesc(posts) {
  const key = (p) => { const { y, m, d } = parseDate(p.date); return y * 10000 + m * 100 + d; };
  return [...posts].sort((a, b) => key(b) - key(a));
}

const MONTHS_EN = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.', 'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.'];

// en: "Nov. 6, 2025"；zh: "2025.11.6"
export function formatDate(date, isZh) {
  const { y, m, d } = parseDate(date);
  if (!y || !m) return date || '';
  if (isZh) return d ? `${y}.${m}.${d}` : `${y}.${m}`;
  return d ? `${MONTHS_EN[m - 1]} ${d}, ${y}` : `${MONTHS_EN[m - 1]} ${y}`;
}
