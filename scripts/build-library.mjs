// Rebuild data/library.json + data/divisions.json from local checkouts of both
// upstream skill repositories.
//
// Usage:
//   node scripts/build-library.mjs [path-to-agency-agents] [path-to-awesome-gamedev-agent-skills]
//
// The bundled data files are enough at runtime; this script is only for refreshing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(here, '..');
const repo = path.resolve(process.argv[2] || path.join(pluginRoot, '..', 'agency-agents'));
const gamedevRepo = path.resolve(process.argv[3] || path.join(pluginRoot, '..', 'awesome-gamedev-agent-skills'));
const outDir = path.join(pluginRoot, 'data');

const AGENCY_URL = 'https://github.com/msitarzewski/agency-agents';
const GAMEDEV_URL = 'https://github.com/gamedev-skills/awesome-gamedev-agent-skills';

const LABELS_ZH = {
  academic: '学术研究', design: '设计', engineering: '工程开发', finance: '财务',
  'game-development': '游戏开发', gis: '地理信息', healthcare: '医疗健康',
  marketing: '市场营销', 'paid-media': '付费媒体', product: '产品', 'project-management': '项目管理',
  research: '研究', sales: '销售', security: '安全', 'spatial-computing': '空间计算',
  specialized: '专业专项', support: '客户支持', testing: '测试',
};

// The upstream GameDev repository has 82 skills under skills/<group>/<slug>/ plus the
// router at router/. We keep every upstream slug unchanged (and they never collide
// with the agency-* namespace) so names referenced inside the skills stay valid.
const GAMEDEV_DIVISIONS = [
  { id: 'gamedev-godot', label: 'Godot', labelZh: 'Godot 引擎' },
  { id: 'gamedev-unity', label: 'Unity', labelZh: 'Unity 引擎' },
  { id: 'gamedev-unreal', label: 'Unreal Engine', labelZh: 'Unreal 引擎' },
  { id: 'gamedev-web', label: 'Web game engines', labelZh: 'Web 游戏引擎' },
  { id: 'gamedev-other', label: 'Other game engines', labelZh: '其他游戏引擎' },
  { id: 'gamedev-techniques', label: 'Game dev techniques', labelZh: '游戏通用技法' },
  { id: 'gamedev-genres', label: 'Game genres', labelZh: '游戏类型' },
  { id: 'gamedev-workflows', label: 'Game workflows', labelZh: '游戏工作流' },
];

const GAMEDEV_GROUPS = [
  { dir: 'router', special: true, division: 'gamedev-workflows', emoji: '🧭', aliases: ['游戏路由', '选择技能', '游戏开发'] },
  { dir: 'godot', division: 'gamedev-godot', emoji: '🎮', aliases: ['godot 游戏', '游戏引擎'] },
  { dir: 'unity', division: 'gamedev-unity', emoji: '🕹️', aliases: ['unity 游戏', '游戏引擎'] },
  { dir: 'unreal', division: 'gamedev-unreal', emoji: '🎬', aliases: ['虚幻引擎', 'ue 游戏'] },
  { dir: 'web-engines', division: 'gamedev-web', emoji: '🌐', aliases: ['网页游戏', 'web 游戏'] },
  { dir: 'other-engines', division: 'gamedev-other', emoji: '🧱', aliases: ['独立游戏', '游戏引擎'] },
  { dir: 'ebitengine', division: 'gamedev-other', emoji: '🧩', aliases: ['go 游戏', '独立游戏'] },
  { dir: 'disciplines', division: 'gamedev-techniques', emoji: '🧠', aliases: ['游戏开发技巧', '游戏开发'] },
  { dir: 'genres', division: 'gamedev-genres', emoji: '🎲', aliases: ['游戏类型', '游戏玩法'] },
  { dir: 'workflows', division: 'gamedev-workflows', emoji: '🚀', aliases: ['游戏工作流', '游戏发布', '游戏制作'] },
];

const GROUP_BY_DIR = new Map(GAMEDEV_GROUPS.map((g) => [g.dir, g]));

function slugify(value) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
}

function unquote(v) {
  v = v.trim();
  if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) {
    return v.slice(1, -1).replace(/\\(["\\])/g, '$1').replace(/\\n/g, '\n');
  }
  return v;
}

function parseFrontmatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) throw new Error('missing frontmatter');
  const fields = {};
  let current = null;
  let block = null;
  for (const line of m[1].split(/\r?\n/)) {
    const pair = line.match(/^([A-Za-z0-9_-]+):\s?(.*)$/);
    if (pair) {
      current = pair[1];
      const value = pair[2].trim();
      if (value === '>' || value === '>-' || value === '|' || value === '|-') {
        fields[current] = '';
        block = value[0];
      } else {
        fields[current] = value;
        block = null;
      }
    } else if (current && /^[ \t]+\S/.test(line)) {
      const piece = line.trim();
      if (block === '>') fields[current] += (fields[current] ? ' ' : '') + piece;
      else if (block === '|') fields[current] += (fields[current] ? '\n' : '') + piece;
      else fields[current] += ' ' + piece;
    }
  }
  for (const k of Object.keys(fields)) fields[k] = unquote(fields[k]);
  return { fields, body: raw.slice(m[0].length) };
}

function walkAgency(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('.') || ent.name === 'node_modules') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkAgency(full, out);
    else if (ent.isFile() && ent.name.endsWith('.md') && ent.name.toUpperCase() !== 'README.MD') out.push(full);
  }
  return out;
}

/** All regular files under one skill directory, as sorted POSIX relative paths. */
function walkSkillFiles(dir, rel = '', out = []) {
  for (const ent of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const next = rel ? rel + '/' + ent.name : ent.name;
    const full = path.join(dir, next);
    if (ent.isSymbolicLink()) throw new Error(`symlinks are not allowed in skill assets: ${full}`);
    if (ent.isDirectory()) walkSkillFiles(dir, next, out);
    else if (ent.isFile()) out.push(next);
    else throw new Error(`unsupported skill asset: ${full}`);
  }
  return out;
}

function readTextAsset(file) {
  const buf = fs.readFileSync(file);
  if (buf.includes(0)) throw new Error(`binary companion files are not supported: ${file}`);
  const text = buf.toString('utf8');
  if (!Buffer.from(text, 'utf8').equals(buf)) throw new Error(`companion file is not valid UTF-8: ${file}`);
  return text;
}

function gitCommit(repoDir) {
  try {
    const head = fs.readFileSync(path.join(repoDir, '.git', 'HEAD'), 'utf8').trim();
    if (!head.startsWith('ref: ')) return head.slice(0, 7);
    const ref = head.slice(5).trim();
    const loose = path.join(repoDir, '.git', ref);
    if (fs.existsSync(loose)) return fs.readFileSync(loose, 'utf8').trim().slice(0, 7);
    const packed = path.join(repoDir, '.git', 'packed-refs');
    if (fs.existsSync(packed)) {
      for (const line of fs.readFileSync(packed, 'utf8').split(/\r?\n/)) {
        const [hash, name] = line.trim().split(/\s+/);
        if (name === ref && /^[0-9a-f]+$/i.test(hash || '')) return hash.slice(0, 7);
      }
    }
    return '';
  } catch { return ''; }
}

for (const [label, dir, marker] of [
  ['agency-agents', repo, 'divisions.json'],
  ['awesome-gamedev-agent-skills', gamedevRepo, 'skills'],
]) {
  if (!fs.existsSync(path.join(dir, marker))) throw new Error(`${label} checkout not found at ${dir} (missing ${marker})`);
}

const divisionsRaw = JSON.parse(fs.readFileSync(path.join(repo, 'divisions.json'), 'utf8'));
const aliases = JSON.parse(fs.readFileSync(path.join(outDir, 'aliases.json'), 'utf8'));
const gamedevAliasesPath = path.join(outDir, 'gamedev-aliases.json');
const gamedevAliases = fs.existsSync(gamedevAliasesPath) ? JSON.parse(fs.readFileSync(gamedevAliasesPath, 'utf8')) : {};
const generatedDir = path.join(repo, 'integrations', 'dsh');
const generatedSlugs = new Set(fs.readdirSync(generatedDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name));

const skills = [];
const used = new Set();
const agencyCounts = {};
for (const [division] of Object.entries(divisionsRaw.divisions)) {
  const dir = path.join(repo, division);
  if (!fs.existsSync(dir)) continue;
  for (const file of walkAgency(dir).sort()) {
    const raw = fs.readFileSync(file, 'utf8');
    const { fields } = parseFrontmatter(raw);
    const slug = 'agency-' + slugify(fields.name || '');
    if (!fields.name || slug === 'agency-') throw new Error(`bad name in ${file}`);
    if (used.has(slug)) throw new Error(`duplicate slug ${slug} (${file})`);
    if (!generatedSlugs.has(slug)) throw new Error(`no generated integration for ${slug} (${file})`);
    const generated = fs.readFileSync(path.join(generatedDir, slug, 'SKILL.md'), 'utf8');
    // The converted file is the exact artifact that was validated by the upstream converter.
    // We keep it verbatim and only add metadata for the browsing UI.
    const genFields = parseFrontmatter(generated).fields;
    if (genFields.name !== slug) throw new Error(`generated name mismatch for ${slug}`);
    used.add(slug);
    agencyCounts[division] = (agencyCounts[division] || 0) + 1;
    skills.push({
      slug,
      key: slug.slice('agency-'.length),
      name: fields.name,
      description: fields.description || genFields.description || '',
      division,
      emoji: fields.emoji || '',
      vibe: fields.vibe || '',
      aliases: aliases[slug.slice('agency-'.length)] || [],
      source: 'agency',
      content: generated,
    });
  }
}

const missing = [...generatedSlugs].filter((s) => !used.has(s));
if (missing.length) throw new Error(`generated skills without a source: ${missing.join(', ')}`);

// ---------------------------------------------------------------------------
// awesome-gamedev-agent-skills: original Agent Skills directories.
// We preserve SKILL.md verbatim and bundle companion files as text so the
// installed skill remains self-contained (references/scripts/assets).
// ---------------------------------------------------------------------------
const gamedevCounts = {};
const gamedevSeenDirs = new Set();
const gamedevSkillRoot = path.join(gamedevRepo, 'skills');

for (const group of GAMEDEV_GROUPS) {
  let dirs = [];
  if (group.special) {
    const dir = path.join(gamedevRepo, group.dir);
    if (fs.existsSync(path.join(dir, 'SKILL.md'))) dirs = [dir];
  } else {
    const groupDir = path.join(gamedevSkillRoot, group.dir);
    if (fs.existsSync(groupDir)) {
      dirs = fs.readdirSync(groupDir, { withFileTypes: true })
        .filter((e) => e.isDirectory() && fs.existsSync(path.join(groupDir, e.name, 'SKILL.md')))
        .map((e) => path.join(groupDir, e.name))
        .sort((a, b) => a.localeCompare(b));
    }
  }
  for (const dir of dirs) {
    gamedevSeenDirs.add(dir);
    const slug = path.basename(dir);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error(`unsafe gamedev slug: ${slug}`);
    if (used.has(slug)) throw new Error(`duplicate slug across libraries: ${slug}`);
    const raw = fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8');
    const { fields } = parseFrontmatter(raw);
    if (fields.name !== slug) throw new Error(`gamedev frontmatter name mismatch: ${fields.name} in ${dir}`);
    if (!fields.description) throw new Error(`gamedev skill is missing description: ${dir}`);
    const heading = raw.match(/^#\s+(.+)$/m);
    const name = (heading ? heading[1] : slug).trim().replace(/`/g, '');
    const files = walkSkillFiles(dir).sort();
    if (files[0] !== 'SKILL.md') throw new Error(`SKILL.md must be the first file entry: ${dir}`);
    const companions = [];
    for (const rel of files) {
      if (rel === 'SKILL.md') continue;
      if (!/^[A-Za-z0-9._/-]+$/.test(rel) || rel.split('/').some((part) => !part || part === '.' || part === '..')) {
        throw new Error(`unsupported gamedev companion path: ${rel} in ${dir}`);
      }
      companions.push({ path: rel, content: readTextAsset(path.join(dir, rel)) });
    }
    const aliasList = Array.isArray(gamedevAliases[slug]) ? gamedevAliases[slug] : [];
    const mergedAliases = [...new Set([...aliasList, ...group.aliases])];
    used.add(slug);
    gamedevCounts[group.division] = (gamedevCounts[group.division] || 0) + 1;
    skills.push({
      slug,
      key: slug,
      name,
      description: fields.description,
      division: group.division,
      emoji: group.emoji,
      vibe: '',
      aliases: mergedAliases,
      source: 'gamedev',
      content: raw,
      companions,
    });
  }
}

// Catch a new upstream group/folder that this mapping does not know about yet.
const allGamedevDirs = [];
if (fs.existsSync(path.join(gamedevRepo, 'router', 'SKILL.md'))) allGamedevDirs.push(path.join(gamedevRepo, 'router'));
for (const ent of fs.readdirSync(gamedevSkillRoot, { withFileTypes: true })) {
  if (!ent.isDirectory()) continue;
  const groupDir = path.join(gamedevSkillRoot, ent.name);
  for (const child of fs.readdirSync(groupDir, { withFileTypes: true })) {
    if (child.isDirectory() && fs.existsSync(path.join(groupDir, child.name, 'SKILL.md'))) allGamedevDirs.push(path.join(groupDir, child.name));
  }
}
const unseen = allGamedevDirs.filter((d) => !gamedevSeenDirs.has(d)).map((d) => path.relative(gamedevRepo, d));
if (unseen.length) throw new Error(`unmapped gamedev skill directories: ${unseen.join(', ')}`);
if (!skills.some((s) => s.source === 'gamedev')) throw new Error('no gamedev skills were found');

const agencyCount = skills.filter((s) => s.source === 'agency').length;
const gamedevCount = skills.filter((s) => s.source === 'gamedev').length;
const agencyCommit = gitCommit(repo);
const gamedevCommit = gitCommit(gamedevRepo);
const sources = [
  {
    id: 'agency', name: 'Agency Agents', label: 'Agency', labelZh: 'Agency 角色',
    url: AGENCY_URL, license: 'MIT', commit: agencyCommit, count: agencyCount,
  },
  {
    id: 'gamedev', name: 'GameDev Agent Skills', label: 'GameDev', labelZh: 'GameDev 技能',
    url: GAMEDEV_URL, license: 'Apache-2.0', commit: gamedevCommit, count: gamedevCount,
  },
];

const divisions = Object.entries(divisionsRaw.divisions).filter(([id]) => agencyCounts[id]).map(([id, meta]) => ({
  id, label: meta.label, labelZh: LABELS_ZH[id] || meta.label, count: agencyCounts[id], source: 'agency',
})).concat(GAMEDEV_DIVISIONS.filter((d) => gamedevCounts[d.id]).map((d) => ({
  id: d.id, label: d.label, labelZh: d.labelZh, count: gamedevCounts[d.id], source: 'gamedev',
})));

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'library.json'), JSON.stringify({
  source: AGENCY_URL,
  sourceCommit: agencyCommit,
  format: 'DSH SKILL.md + Agent Skills (with original companion files)',
  count: skills.length,
  generatedAt: new Date().toISOString(),
  sources,
  skills,
}), 'utf8');
fs.writeFileSync(path.join(outDir, 'divisions.json'), JSON.stringify(divisions, null, 2), 'utf8');
const companionCount = skills.reduce((n, s) => n + (s.companions ? s.companions.length : 0), 0);
console.log(JSON.stringify({
  count: skills.length, agency: agencyCount, gamedev: gamedevCount,
  divisions: divisions.length, companionFiles: companionCount,
  agencyCommit, gamedevCommit, bytes: fs.statSync(path.join(outDir, 'library.json')).size,
}));
