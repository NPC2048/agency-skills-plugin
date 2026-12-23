'use strict';

/**
 * Pure, dependency-free core for @local/dsh-agency-skills.
 *
 * Everything here is synchronous file/JSON work with no DSH or Electron imports,
 * so it can be exercised directly from Node tests. The host half (lib/index.js)
 * only wires HTTP routes and session events to these functions.
 */

const fs = require('node:fs');
const path = require('node:path');

// Bundled slugs are either agency-* or the original GameDev Agent Skills names
// (for example godot-gdscript). All are lowercase ASCII path segments.
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PREFIX = 'agency-';
const DEFAULT_SETTINGS = Object.freeze({ autoInstall: true, autoMax: 2 });
const MAX_AUTO = 3;
const DEFAULT_LIMIT = 6;
const MAX_SCAN_FILES = 8000;
const MAX_SCAN_DEPTH = 8;
const SCAN_IGNORED = new Set([
  'node_modules', '.git', '.hg', '.svn', '.dsh', 'dist', 'build', 'out', 'coverage',
  '.next', '.nuxt', '.svelte-kit', 'target', 'vendor', '.venv', 'venv', 'env',
  '__pycache__', '.idea', '.vscode', '.cache', '.turbo', '.parcel-cache', '.gradle',
]);

const SIGNAL_LABELS = Object.freeze({
  node: 'Node.js 项目', python: 'Python 项目', go: 'Go 模块', rust: 'Rust（Cargo）',
  java: 'Java / Kotlin 工程', dotnet: '.NET 工程', ruby: 'Ruby 项目', php: 'PHP 项目',
  react: 'React / Next.js', vue: 'Vue / Nuxt', svelte: 'Svelte / SvelteKit', astro: 'Astro',
  angular: 'Angular', 'frontend-source': 'HTML / CSS / 前端源码',
  'backend-node': 'Node.js 服务端框架', 'backend-python': 'Python Web 框架',
  typescript: 'TypeScript', electron: 'Electron / Tauri 桌面应用',
  'mobile-flutter': 'Flutter 工程', 'mobile-native': 'iOS / Android 原生工程',
  'mobile-react-native': 'React Native / Expo', 'mini-program': '微信小程序',
  'test-automation': '自动化测试框架', 'api-testing': '接口测试工具',
  docker: 'Docker / Compose', infra: 'IaC（Terraform / Pulumi 等）', k8s: 'Kubernetes / Helm 配置',
  ci: 'CI 工作流', 'sql-db': '数据库 / ORM 依赖', ai: 'AI / LLM 依赖', rag: 'RAG / 向量检索',
  mcp: 'MCP SDK', data: '数据工程（Notebook / 数据管道）', 'data-viz': '数据分析可视化库',
  gis: 'GIS 数据或地理空间库', webgis: 'Web GIS 库', solidity: 'Solidity 智能合约',
  unity: 'Unity 工程', 'unity-editor': 'Unity Editor 工具代码', unreal: 'Unreal 工程',
  godot: 'Godot 工程', roblox: 'Roblox 工程', blender: 'Blender 插件工程',
  phaser: 'Phaser 游戏引擎', pixi: 'PixiJS 游戏渲染', three: 'three.js / Web 3D',
  ebitengine: 'Ebitengine / Go 游戏', bevy: 'Bevy / Rust 游戏', defold: 'Defold 工程',
  love2d: 'LÖVE / Lua 游戏', pygame: 'pygame / Python 游戏',
  embedded: '嵌入式 / 固件工程', 'design-files': '设计源文件', marketing: '营销 / 增长素材',
  docs: '文档项目', code: '项目源码', fresh: '空白项目',
});

/**
 * Scoring rules. Each rule fires at most once; if several `when` signals are
 * present it still contributes `weight` once. Several rules may target the
 * same role, in which case weights add up.
 */
const RULES = [
  // Languages / generic implementation fallback (lower than a named specialist).
  { slug: 'senior-developer', weight: 6, when: ['node', 'python', 'go', 'rust', 'java', 'dotnet', 'ruby', 'php'] },

  // Web front end.
  { slug: 'frontend-developer', weight: 12, when: ['react', 'vue', 'svelte', 'astro', 'angular', 'frontend-source'] },
  { slug: 'ui-designer', weight: 4, when: ['react', 'vue', 'svelte', 'astro', 'angular', 'frontend-source'] },
  { slug: 'ux-architect', weight: 3, when: ['react', 'vue', 'svelte', 'astro', 'angular', 'frontend-source'] },
  { slug: 'accessibility-auditor', weight: 4, when: ['react', 'vue', 'svelte', 'astro', 'angular', 'frontend-source'] },

  // Web back end.
  { slug: 'backend-architect', weight: 12, when: ['backend-node', 'backend-python'] },
  { slug: 'api-platform-engineer', weight: 4, when: ['backend-node', 'backend-python'] },
  { slug: 'api-tester', weight: 5, when: ['api-testing'] },

  // Testing.
  { slug: 'test-automation-engineer', weight: 11, when: ['test-automation'] },

  // Data / storage.
  { slug: 'database-optimizer', weight: 9, when: ['sql-db'] },
  { slug: 'database-reliability-engineer', weight: 3, when: ['sql-db'] },
  { slug: 'data-engineer', weight: 11, when: ['data'] },
  { slug: 'data-visualization-engineer', weight: 9, when: ['data-viz'] },
  { slug: 'statistician', weight: 4, when: ['data'] },

  // AI.
  { slug: 'ai-engineer', weight: 12, when: ['ai'] },
  { slug: 'ai-engineer', weight: 2, when: ['rag'] },
  { slug: 'rag-pipeline-engineer', weight: 13, when: ['rag'] },
  { slug: 'prompt-engineer', weight: 4, when: ['ai'] },
  { slug: 'mcp-builder', weight: 13, when: ['mcp'] },

  // Infrastructure.
  { slug: 'devops-automator', weight: 9, when: ['docker', 'infra', 'ci', 'k8s'] },
  { slug: 'infrastructure-maintainer', weight: 6, when: ['infra'] },
  { slug: 'cloud-security-architect', weight: 4, when: ['infra'] },
  { slug: 'platform-engineer', weight: 7, when: ['k8s'] },
  { slug: 'sre-site-reliability-engineer', weight: 6, when: ['k8s'] },
  { slug: 'sre-site-reliability-engineer', weight: 3, when: ['docker'] },

  // Desktop / mobile / embedded.
  { slug: 'desktop-app-engineer', weight: 13, when: ['electron'] },
  { slug: 'mobile-app-builder', weight: 12, when: ['mobile-flutter', 'mobile-native', 'mobile-react-native'] },
  { slug: 'mobile-release-engineer', weight: 3, when: ['mobile-flutter', 'mobile-native', 'mobile-react-native'] },
  { slug: 'wechat-mini-program-developer', weight: 13, when: ['mini-program'] },
  { slug: 'embedded-firmware-engineer', weight: 13, when: ['embedded'] },

  // Games / 3D.
  { slug: 'unity-architect', weight: 13, when: ['unity'] },
  { slug: 'unity-editor-tool-developer', weight: 7, when: ['unity-editor'] },
  { slug: 'unity-multiplayer-engineer', weight: 4, when: ['unity-editor'] },
  { slug: 'unreal-systems-engineer', weight: 13, when: ['unreal'] },
  { slug: 'godot-gameplay-scripter', weight: 13, when: ['godot'] },
  { slug: 'roblox-systems-scripter', weight: 12, when: ['roblox'] },
  { slug: 'roblox-experience-designer', weight: 4, when: ['roblox'] },
  { slug: 'blender-add-on-engineer', weight: 13, when: ['blender'] },
  { slug: 'game-designer', weight: 3, when: ['unity', 'unreal', 'godot', 'roblox'] },

  // GIS.
  { slug: 'gis-analyst', weight: 12, when: ['gis'] },
  { slug: 'spatial-data-engineer', weight: 7, when: ['gis'] },
  { slug: 'web-gis-developer', weight: 13, when: ['webgis'] },

  // Web3.
  { slug: 'solidity-smart-contract-engineer', weight: 12, when: ['solidity'] },
  { slug: 'blockchain-security-auditor', weight: 5, when: ['solidity'] },

  // Design.
  { slug: 'ui-designer', weight: 11, when: ['design-files'] },
  { slug: 'ux-researcher', weight: 4, when: ['design-files'] },

  // Growth / content.
  { slug: 'growth-hacker', weight: 10, when: ['marketing'] },
  { slug: 'content-creator', weight: 9, when: ['marketing'] },
  { slug: 'seo-specialist', weight: 8, when: ['marketing'] },

  // Docs.
  { slug: 'technical-writer', weight: 11, when: ['docs'] },
];

// GameDev Agent Skills use their original upstream slugs (no agency- prefix).
// A game project gets the router plus the strongest engine-specific reference,
// followed by the general Agency roles already above.
const GAME_ENGINE_SIGNALS = ['unity', 'unreal', 'godot', 'roblox', 'phaser', 'pixi', 'three', 'ebitengine', 'bevy', 'defold', 'love2d', 'pygame'];
const GAMEDEV_RULES = [
  { slug: 'router', weight: 18, when: ['unity', 'unreal', 'godot', 'roblox', 'ebitengine', 'bevy', 'defold', 'love2d', 'pygame'] },
  { slug: 'router', weight: 14, when: ['phaser', 'pixi'] },
  { slug: 'router', weight: 13, when: ['three'] },

  // Godot 4.
  { slug: 'godot-gdscript', weight: 17, when: ['godot'] },
  { slug: 'godot-nodes-scenes', weight: 14, when: ['godot'] },
  { slug: 'godot-physics', weight: 6, when: ['godot'] },
  { slug: 'godot-2d-movement', weight: 5, when: ['godot'] },
  { slug: 'godot-animation', weight: 5, when: ['godot'] },
  { slug: 'godot-ui-control', weight: 4, when: ['godot'] },
  { slug: 'godot-shaders', weight: 4, when: ['godot'] },
  { slug: 'godot-resources', weight: 4, when: ['godot'] },
  { slug: 'godot-signals-groups', weight: 4, when: ['godot'] },
  { slug: 'godot-gdscript-headless-testing', weight: 3, when: ['godot'] },
  { slug: 'godot-audio', weight: 3, when: ['godot'] },
  { slug: 'godot-tilemap', weight: 3, when: ['godot'] },
  { slug: 'godot-export', weight: 3, when: ['godot'] },
  { slug: 'godot-3d-essentials', weight: 3, when: ['godot'] },
  { slug: 'godot-multiplayer', weight: 2, when: ['godot'] },

  // Unity.
  { slug: 'unity-csharp-scripting', weight: 17, when: ['unity'] },
  { slug: 'unity-physics', weight: 8, when: ['unity'] },
  { slug: 'unity-input-system', weight: 5, when: ['unity'] },
  { slug: 'unity-animation', weight: 5, when: ['unity'] },
  { slug: 'unity-scriptableobjects', weight: 5, when: ['unity'] },
  { slug: 'unity-tilemap-2d', weight: 4, when: ['unity'] },
  { slug: 'unity-navmesh', weight: 4, when: ['unity'] },
  { slug: 'unity-build-pipeline', weight: 4, when: ['unity'] },
  { slug: 'unity-build-size', weight: 3, when: ['unity'] },

  // Unreal Engine.
  { slug: 'unreal-cpp-gameplay', weight: 17, when: ['unreal'] },
  { slug: 'unreal-blueprints', weight: 14, when: ['unreal'] },
  { slug: 'unreal-enhanced-input', weight: 5, when: ['unreal'] },
  { slug: 'unreal-behavior-trees', weight: 5, when: ['unreal'] },
  { slug: 'unreal-niagara', weight: 4, when: ['unreal'] },
  { slug: 'unreal-packaging', weight: 4, when: ['unreal'] },

  // Roblox.
  { slug: 'roblox-luau', weight: 17, when: ['roblox'] },
  { slug: 'roblox-studio-workflow', weight: 7, when: ['roblox'] },
  { slug: 'roblox-characters', weight: 5, when: ['roblox'] },
  { slug: 'roblox-physics', weight: 4, when: ['roblox'] },
  { slug: 'roblox-ui', weight: 4, when: ['roblox'] },
  { slug: 'roblox-datastores', weight: 4, when: ['roblox'] },
  { slug: 'roblox-networking', weight: 4, when: ['roblox'] },
  { slug: 'roblox-simulator-economy', weight: 3, when: ['roblox'] },

  // Web game engines.
  { slug: 'phaser-core', weight: 17, when: ['phaser'] },
  { slug: 'phaser-arcade-physics', weight: 8, when: ['phaser'] },
  { slug: 'pixijs-rendering', weight: 17, when: ['pixi'] },
  { slug: 'threejs-scene-setup', weight: 17, when: ['three'] },
  { slug: 'threejs-gltf-loading', weight: 5, when: ['three'] },
  { slug: 'threejs-materials-lighting', weight: 5, when: ['three'] },
  { slug: 'web-game-playtest', weight: 5, when: ['phaser', 'pixi', 'three'] },

  // Other engines.
  { slug: 'ebitengine-game', weight: 17, when: ['ebitengine'] },
  { slug: 'bevy-ecs', weight: 17, when: ['bevy'] },
  { slug: 'defold-core', weight: 17, when: ['defold'] },
  { slug: 'love2d-core', weight: 17, when: ['love2d'] },
  { slug: 'pygame-core', weight: 17, when: ['pygame'] },

  // Engine-neutral starting points: useful in the top six, but below the
  // engine's primary reference and the Agency baseline.
  { slug: 'game-loop', weight: 4, when: GAME_ENGINE_SIGNALS },
  { slug: 'game-feel', weight: 3, when: GAME_ENGINE_SIGNALS },
  { slug: 'game-ui-ux', weight: 3, when: GAME_ENGINE_SIGNALS },
  { slug: 'save-systems', weight: 3, when: GAME_ENGINE_SIGNALS },
  { slug: 'level-design', weight: 2, when: GAME_ENGINE_SIGNALS },
  { slug: 'performance-optimization', weight: 2, when: GAME_ENGINE_SIGNALS },
  { slug: 'game-visuals', weight: 2, when: GAME_ENGINE_SIGNALS },
  { slug: 'create-game-assets', weight: 2, when: GAME_ENGINE_SIGNALS },
  { slug: 'camera-systems', weight: 2, when: GAME_ENGINE_SIGNALS },
  { slug: 'input-systems', weight: 2, when: GAME_ENGINE_SIGNALS },
  { slug: 'audio-design', weight: 2, when: GAME_ENGINE_SIGNALS },
  { slug: 'procedural-gen', weight: 2, when: GAME_ENGINE_SIGNALS },
  { slug: 'game-ai', weight: 2, when: GAME_ENGINE_SIGNALS },
];

const FRESH_RULES = [
  { slug: 'product-manager', weight: 10, when: ['fresh'] },
  { slug: 'software-architect', weight: 8, when: ['fresh'] },
  { slug: 'rapid-prototyper', weight: 6, when: ['fresh'] },
];

// A project made only of prose/assets is not a codebase; don't push engineering onboarding onto it.
const NON_ENGINEERING_SIGNALS = new Set(['docs', 'marketing', 'design-files', 'fresh']);

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function isAbsolutePath(p) {
  return typeof p === 'string' && p.length > 0 && path.isAbsolute(p.trim());
}

function resolveProjectPath(p) {
  if (typeof p !== 'string') throw new Error('项目路径必须是字符串');
  const trimmed = p.trim();
  if (!trimmed) throw new Error('项目路径不能为空');
  if (trimmed.includes('\0')) throw new Error('项目路径包含非法字符');
  return path.resolve(trimmed);
}

function isSafeSlug(slug) {
  return typeof slug === 'string' && SLUG_RE.test(slug);
}

function skillFile(projectDir, slug) {
  if (!isSafeSlug(slug)) throw new Error('无效的 skill slug');
  return path.join(path.resolve(projectDir), '.dsh', 'skills', slug, 'SKILL.md');
}

function skillDirectory(projectDir, slug) {
  if (!isSafeSlug(slug)) throw new Error('无效的 skill slug');
  return path.join(path.resolve(projectDir), '.dsh', 'skills', slug);
}

function assertDirectory(projectDir) {
  let stat;
  try { stat = fs.statSync(projectDir); } catch { throw new Error('项目目录不存在：' + projectDir); }
  if (!stat.isDirectory()) throw new Error('项目路径不是目录：' + projectDir);
}

function skillRefusal(message) {
  const err = new Error(message);
  err.code = 'SKILL_REFUSED';
  err.status = 409;
  return err;
}

function isWithin(parent, candidate) {
  const rel = path.relative(parent, candidate);
  return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep));
}

/**
 * Walk the three path components this plugin manages one at a time. Existing
 * components must be ordinary directories whose real path stays under the
 * project's real root. This rejects symlinks, Windows junctions and any other
 * reparse point before reading or writing a managed file.
 */
function managedSkillDirectory(projectDir, slug, create) {
  const root = path.resolve(projectDir);
  const realRoot = fs.realpathSync(root);
  let current = root;
  for (const part of ['.dsh', 'skills', slug]) {
    current = path.join(current, part);
    let stat;
    try {
      stat = fs.lstatSync(current);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      if (!create) return { exists: false, dir: path.join(root, '.dsh', 'skills', slug) };
      fs.mkdirSync(current);
      stat = fs.lstatSync(current);
    }
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw skillRefusal('拒绝使用符号链接、联接或非普通目录：' + current);
    }
    if (!isWithin(realRoot, fs.realpathSync(current))) {
      throw skillRefusal('技能目录超出了项目范围：' + current);
    }
  }
  return { exists: true, dir: current };
}

function libraryIndex(library) {
  const map = new Map();
  for (const skill of library.skills || []) map.set(skill.slug, skill);
  return map;
}

// ---------------------------------------------------------------------------
// Project scan -> signals
// ---------------------------------------------------------------------------

function walkProject(root) {
  const relFiles = [];
  const extCounts = Object.create(null);
  let fileCount = 0;
  let truncatedFiles = false;
  let truncatedDepth = false;
  function visit(dir, rel, depth) {
    if (fileCount >= MAX_SCAN_FILES) { truncatedFiles = true; return; }
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const ent of entries) {
      if (fileCount >= MAX_SCAN_FILES) { truncatedFiles = true; return; }
      const name = ent.name;
      const relPath = rel ? rel + '/' + name : name;
      if (ent.isDirectory()) {
        if (SCAN_IGNORED.has(name) || name.toLowerCase() === 'node_modules') continue;
        if (depth >= MAX_SCAN_DEPTH) { truncatedDepth = true; continue; }
        visit(path.join(dir, name), relPath, depth + 1);
      } else if (ent.isFile()) {
        fileCount += 1;
        const lower = relPath.toLowerCase();
        relFiles.push(lower);
        const ext = path.extname(name).toLowerCase();
        if (ext) extCounts[ext] = (extCounts[ext] || 0) + 1;
      }
    }
  }
  visit(root, '', 1);
  return { relFiles, extCounts, fileCount, truncatedFiles, truncatedDepth, truncated: truncatedFiles || truncatedDepth };
}

const FRONTEND_EXTS = new Set(['.html', '.htm', '.css', '.scss', '.sass', '.less', '.jsx', '.tsx', '.vue', '.svelte']);
const CODE_EXTS = new Set([
  '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.vue', '.svelte', '.py', '.go', '.rs', '.java',
  '.kt', '.kts', '.cs', '.fs', '.vb', '.c', '.cc', '.cpp', '.cxx', '.h', '.hpp', '.swift', '.m', '.mm',
  '.rb', '.php', '.sh', '.bash', '.zsh', '.ps1', '.sol', '.gd', '.lua', '.luau', '.ino', '.scala',
  '.dart', '.ex', '.exs', '.erl', '.clj', '.hs', '.ml', '.r', '.html', '.htm', '.css', '.scss',
  '.sass', '.less', '.sql', '.ipynb', '.wxml', '.tsx', '.zig', '.nim', '.v',
]);
const GIS_EXTS = new Set(['.shp', '.geojson', '.gpkg', '.kml', '.kmz', '.qgz', '.qgs', '.tif', '.tiff', '.dem', '.gdb', '.wtk', '.prj']);
const DESIGN_EXTS = new Set(['.fig', '.sketch', '.penpot', '.xd']);

function scanProject(projectDir) {
  const root = path.resolve(projectDir);
  assertDirectory(root);
  const walked = walkProject(root);
  const relFiles = walked.relFiles;
  const extCounts = walked.extCounts;
  const topDirs = [];
  const topFiles = new Set();
  try {
    for (const ent of fs.readdirSync(root, { withFileTypes: true })) {
      if (ent.isDirectory()) topDirs.push(ent.name.toLowerCase());
      else if (ent.isFile()) topFiles.add(ent.name.toLowerCase());
    }
  } catch { /* assertDirectory already succeeded; a transient list failure yields no top-level evidence */ }
  const topDirSet = new Set(topDirs);

  const signals = new Map();
  function add(id, evidence) {
    if (!SIGNAL_LABELS[id]) return;
    const cur = signals.get(id);
    if (!cur) signals.set(id, { id, label: SIGNAL_LABELS[id], evidence: evidence || '' });
    else if (!cur.evidence && evidence) cur.evidence = evidence;
  }
  const hasExt = (...exts) => exts.some((e) => (extCounts[e] || 0) > 0);
  const anyFile = (re) => relFiles.some((f) => re.test(f));
  const readText = (rel, cap = 300000) => {
    try {
      const full = path.join(root, rel);
      if (fs.statSync(full).size > cap) return '';
      return fs.readFileSync(full, 'utf8');
    } catch { return ''; }
  };
  const readJson = (rel) => { try { return JSON.parse(readText(rel)); } catch { return null; } };

  // package.json & JS/TS dependencies.
  let deps = new Set();
  let pkg = null;
  if (topFiles.has('package.json')) {
    pkg = readJson('package.json');
    add('node', 'package.json');
    if (pkg && typeof pkg === 'object') {
      for (const key of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
        if (pkg[key] && typeof pkg[key] === 'object') for (const name of Object.keys(pkg[key])) deps.add(name.toLowerCase());
      }
    }
  }
  const hasDep = (...names) => names.some((n) => deps.has(n));
  const hasDepRe = (re) => [...deps].some((n) => re.test(n));
  const depEvidence = (names) => [...names].filter((n) => deps.has(n)).slice(0, 3).join(', ');

  // Python manifests: a small lowercase text blob is enough for library detection.
  const pyFiles = ['requirements.txt', 'requirements-dev.txt', 'pyproject.toml', 'setup.py', 'setup.cfg', 'Pipfile'];
  let pyText = '';
  for (const f of pyFiles) if (topFiles.has(f)) pyText += '\n' + readText(f).toLowerCase();
  const hasPyRe = (re) => re.test(pyText);
  const isPython = pyFiles.some((f) => topFiles.has(f)) || hasExt('.py') || topFiles.has('manage.py');
  if (isPython) add('python', pyFiles.find((f) => topFiles.has(f)) || '.py 源码');

  const goMod = topFiles.has('go.mod') || hasExt('.go');
  if (goMod) add('go', 'go.mod');
  if (topFiles.has('cargo.toml') || hasExt('.rs')) add('rust', 'Cargo.toml');
  if (topFiles.has('pom.xml') || topFiles.has('build.gradle') || topFiles.has('build.gradle.kts') || hasExt('.java', '.kt', '.kts')) add('java', 'JVM 工程');
  if (topFiles.has('composer.json') || hasExt('.php')) add('php', 'composer.json');
  if (topFiles.has('gemfile') || hasExt('.rb')) add('ruby', 'Gemfile');
  if (hasExt('.cs', '.csproj', '.fsproj', '.sln')) add('dotnet', '.NET 工程');

  // JS/TS front end frameworks.
  const reactDeps = ['react', 'react-dom', 'next', 'gatsby', 'remix', '@remix-run/react', 'preact'];
  const vueDeps = ['vue', 'nuxt', '@vue/runtime-dom'];
  const svelteDeps = ['svelte', '@sveltejs/kit'];
  const astroDeps = ['astro'];
  const angularDeps = ['@angular/core'];
  if (hasDep(...reactDeps)) add('react', depEvidence(reactDeps));
  if (hasDep(...vueDeps)) add('vue', depEvidence(vueDeps));
  if (hasDep(...svelteDeps)) add('svelte', depEvidence(svelteDeps));
  if (hasDep(...astroDeps)) add('astro', depEvidence(astroDeps));
  if (hasDep(...angularDeps)) add('angular', depEvidence(angularDeps));
  // A backend-only JS repo can still ship a stylesheet; only call it frontend source
  // when a real markup/component file exists, not merely a lone CSS file.
  if (hasExt('.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte')) add('frontend-source', '前端源码文件');

  const backendNode = ['express', 'fastify', 'koa', '@nestjs/core', '@nestjs/common', 'hono', 'restify', '@hapi/hapi', 'h3', 'nitropack', 'socket.io', 'adonisjs', '@adonisjs/core', 'sails'];
  if (hasDep(...backendNode) || hasDepRe(/^@nestjs\//)) add('backend-node', depEvidence(backendNode) || [...deps].find((n) => /^@nestjs\//.test(n)) || 'Node 服务端框架');
  if (isPython) {
    const pyWeb = /\b(django|flask|fastapi|starlette|tornado|aiohttp|sanic|quart|bottle)\b/;
    if (hasPyRe(pyWeb) || topFiles.has('manage.py')) add('backend-python', 'Python Web 依赖');
  }
  if (topFiles.has('tsconfig.json') || hasExt('.ts', '.tsx', '.mts', '.cts')) add('typescript', 'TypeScript');

  // Testing.
  const testDeps = ['vitest', 'jest', 'mocha', 'ava', 'jasmine', 'tape', 'playwright', '@playwright/test', 'cypress', 'nightwatch', 'testcafe', 'pytest', 'nose2', 'tox', 'nox', 'unittest'];
  // pytest/unittest only count when actually listed as a dependency or configured.
  if (hasDep(...testDeps) || hasPyRe(/\b(pytest|nose2|tox|nox|robotframework)\b/)) add('test-automation', depEvidence(testDeps) || 'Python 测试框架');
  const apiTestDeps = ['supertest', 'newman', 'pactum', 'dredd', 'karate'];
  if (hasDep(...apiTestDeps) || hasPyRe(/\b(pytest-httpserver|requests-mock|responses|httpx)\b/)) add('api-testing', depEvidence(apiTestDeps) || 'Python 接口测试依赖');

  // Databases.
  const dbDeps = ['prisma', '@prisma/client', 'drizzle-orm', 'typeorm', 'sequelize', 'knex', 'pg', 'mysql', 'mysql2', 'sqlite3', 'better-sqlite3', 'mongodb', 'mongoose', 'redis', 'ioredis', 'sqlalchemy', 'psycopg2', 'psycopg2-binary', 'pymysql', 'peewee', 'alembic', 'diesel', 'sqlx', 'sea-orm', 'gorm', 'hibernate-core'];
  if (hasDep(...dbDeps) || hasExt('.sql') || hasPyRe(/\b(sqlalchemy|psycopg2|psycopg2-binary|pymysql|peewee|alembic|asyncpg|tortoise-orm|django-orm)\b/) || anyFile(/(^|\/)(migrations|migrate)\//)) {
    add('sql-db', depEvidence(dbDeps) || '.sql / 迁移脚本');
  }

  // AI / RAG / MCP.
  const aiDeps = ['openai', '@anthropic-ai/sdk', '@google/generative-ai', '@google/genai', 'ai', 'cohere-ai', 'ollama', 'transformers', '@xenova/transformers', '@huggingface/inference', 'replicate', 'groq-sdk', 'mistralai', '@mistralai/mistralai', 'langchain', '@langchain/core', 'llamaindex'];
  const aiPy = /\b(openai|anthropic|transformers|torch|tensorflow|keras|jax|flax|vllm|sentence-transformers|huggingface-hub|diffusers|litellm|google-generativeai|google-genai|cohere|mistralai|ollama|llama-cpp-python|accelerate|peft|trl)\b/;
  const ragDeps = ['langchain', '@langchain/core', '@langchain/openai', '@langchain/community', 'llamaindex', '@llamaindex/core', 'chromadb', '@chroma-core/default-embed', 'pinecone', '@pinecone-database/pinecone', 'faiss-node', '@qdrant/js-client-rest', 'weaviate-ts-client', '@weaviate/client', 'vectra', '@upstash/vector', 'chroma-client', 'vectorstore'];
  const ragPy = /\b(langchain|langchain-community|langchain-core|langchain-openai|llama-index|llama_index|chromadb|faiss-cpu|faiss-gpu|faiss|pinecone-client|pinecone|qdrant-client|weaviate-client|milvus|pymilvus|pgvector|sentence-transformers|txtai|haystack-ai|farm-haystack)\b/;
  const ragHit = hasDep(...ragDeps) || hasDepRe(/^@langchain\//) || hasPyRe(ragPy);
  if (hasDep(...aiDeps) || hasDepRe(/^@langchain\//) || hasPyRe(aiPy) || hasPyRe(ragPy) || ragHit) {
    add('ai', depEvidence(aiDeps) || 'AI / LLM 依赖');
  }
  if (ragHit) add('rag', depEvidence(ragDeps) || 'RAG / 向量检索依赖');
  if (hasDep('@modelcontextprotocol/sdk', 'mcp', 'fastmcp') || hasPyRe(/\b(mcp|fastmcp)\b/)) add('mcp', 'MCP SDK');
  if (topFiles.has('.mcp.json') || topFiles.has('mcp.json')) add('mcp', '.mcp.json');

  // Data / notebooks / visualisation.
  const dataDeps = ['pandas', 'numpy', 'polars', 'pyspark', 'dask', 'duckdb', 'pyarrow', 'apache-airflow', 'airflow', 'prefect', 'dagster', 'dbt-core', 'dbt-postgres', 'sqlmesh', 'great-expectations', 'dbt', '@duckdb/node-api', '@duckdb/node-bindings'];
  if (hasExt('.ipynb', '.parquet', '.arrow', '.avro', '.feather') || topFiles.has('dbt_project.yml') || topFiles.has('dbt_project.yaml') || hasPyRe(/\b(pandas|numpy|polars|pyspark|dask|duckdb|pyarrow|apache-airflow|airflow|prefect|dagster|dbt-core)\b/) || hasDep(...dataDeps) || anyFile(/(^|\/)(dags|notebooks)\/.+\.(py|ipynb)$/)) {
    add('data', '数据 / Notebook 文件');
  }
  const vizDeps = ['chart.js', 'echarts', 'd3', 'recharts', 'plotly.js', 'plotly.js-dist-min', 'highcharts', 'apexcharts', '@nivo/core', 'vega', 'vega-lite', 'victory', 'bokeh', 'matplotlib', 'plotly', 'seaborn', 'altair', 'streamlit', 'dash', 'gradio', 'superset'];
  if (hasDep(...vizDeps) || hasExt('.pbix', '.twb', '.twbx', '.tableau') || hasPyRe(/\b(matplotlib|plotly|seaborn|altair|bokeh|streamlit|dash|gradio|superset)\b/)) add('data-viz', '可视化依赖');

  // GIS.
  const gisDeps = ['geopandas', 'shapely', 'rasterio', 'fiona', 'pyproj', 'gdal', 'osgeo', 'arcgis', 'arcpy', 'folium', 'cartopy', 'contextily', 'whitebox', 'leaflet', 'maplibre-gl', 'mapbox-gl', 'openlayers', 'ol', '@arcgis/core', 'esri-leaflet', 'proj4', 'cesium', '@cesium/engine', 'deck.gl', '@deck.gl/core'];
  const webgisDeps = ['leaflet', 'maplibre-gl', 'mapbox-gl', 'openlayers', 'ol', '@arcgis/core', 'esri-leaflet', 'proj4', 'cesium', '@cesium/engine', 'deck.gl', 'folium'];
  if (hasDep(...gisDeps) || [...GIS_EXTS].some((e) => (extCounts[e] || 0) > 0) || hasPyRe(/\b(geopandas|shapely|rasterio|fiona|pyproj|gdal|osgeo|arcgis|arcpy|folium|cartopy|contextily|whitebox)\b/)) {
    add('gis', 'GIS 数据 / 地理空间依赖');
  }
  if (hasDep(...webgisDeps) || hasPyRe(/\b(folium)\b/)) add('webgis', 'Web GIS 库');

  // Solidity.
  if (hasExt('.sol') || topFiles.has('foundry.toml') || topFiles.has('hardhat.config.js') || topFiles.has('hardhat.config.ts') || hasDep('hardhat', '@nomicfoundation/hardhat-toolbox', '@openzeppelin/contracts')) add('solidity', '.sol / 合约工具链');

  // Infrastructure.
  if (topFiles.has('dockerfile') || topFiles.has('containerfile') || topFiles.has('docker-compose.yml') || topFiles.has('docker-compose.yaml') || topFiles.has('compose.yml') || topFiles.has('compose.yaml') || anyFile(/(^|\/)(dockerfile|containerfile|docker-compose\.ya?ml|compose\.ya?ml)$/)) {
    add('docker', 'Dockerfile / Compose');
  }
  if (hasExt('.tf', '.tofu', '.bicep', '.tfvars') || topFiles.has('serverless.yml') || topFiles.has('serverless.yaml') || topFiles.has('template.yaml') || hasDep('aws-cdk', 'aws-cdk-lib', 'sst') || hasDepRe(/^@pulumi\//) || hasDepRe(/^@aws-cdk\//)) {
    add('infra', 'IaC 配置 / 云部署依赖');
  }
  if (topDirSet.has('k8s') || topDirSet.has('kubernetes') || topDirSet.has('helm') || anyFile(/(^|\/)(chart\.yaml|kustomization\.ya?ml|helmfile\.ya?ml)$/)) {
    add('k8s', 'Kubernetes / Helm 配置');
  }
  if (anyFile(/^\.github\/workflows\/.+\.ya?ml$/) || topFiles.has('.gitlab-ci.yml') || topFiles.has('azure-pipelines.yml') || topFiles.has('jenkinsfile') || anyFile(/^\.circleci\/config\.ya?ml$/)) add('ci', 'CI 工作流');

  // Desktop / mobile / mini program.
  if (hasDep('electron', '@tauri-apps/api', '@tauri-apps/cli', 'nw', 'react-native', 'expo')) {
    if (hasDep('electron', '@tauri-apps/api', '@tauri-apps/cli', 'nw')) add('electron', depEvidence(['electron', '@tauri-apps/api', '@tauri-apps/cli', 'nw']));
    if (hasDep('react-native', 'expo')) add('mobile-react-native', depEvidence(['react-native', 'expo']));
  }
  if (anyFile(/(^|\/)src-tauri\/tauri\.conf\.json$/) || anyFile(/(^|\/)tauri\.conf\.json$/)) add('electron', 'tauri.conf.json');
  const pubspec = topFiles.has('pubspec.yaml') ? readText('pubspec.yaml').toLowerCase() : '';
  if (pubspec && /\bflutter\b/.test(pubspec)) add('mobile-flutter', 'pubspec.yaml');
  if (hasExt('.swift') || topDirs.some((d) => d.endsWith('.xcodeproj')) || anyFile(/(^|\/)androidmanifest\.xml$/) || anyFile(/(^|\/)androidapp\/build\.gradle(\.kts)?$/)) add('mobile-native', 'Swift / Android 工程');
  if (hasExt('.wxml', '.wxs') || (topFiles.has('project.config.json') && anyFile(/(^|\/)app\.json$/))) add('mini-program', '微信小程序工程');

  // Engines / embedded.
  if (hasDep('phaser')) add('phaser', depEvidence(['phaser']));
  if (hasDep('pixi.js')) add('pixi', depEvidence(['pixi.js']));
  if (hasDep('three')) add('three', depEvidence(['three']));
  if (hasPyRe(/\bpygame(?:-ce)?\b/)) add('pygame', 'pygame 依赖');
  const goModText = topFiles.has('go.mod') ? readText('go.mod').toLowerCase() : '';
  if (goModText.includes('github.com/hajimehoshi/ebiten')) add('ebitengine', 'go.mod · Ebitengine');
  const cargoText = topFiles.has('cargo.toml') ? readText('cargo.toml').toLowerCase() : '';
  if (/\bbevy\b/.test(cargoText)) add('bevy', 'Cargo.toml · Bevy');
  if (topFiles.has('game.project')) add('defold', 'game.project');
  if (topFiles.has('conf.lua') || (topFiles.has('main.lua') && /\blove\.[a-z]/i.test(readText('main.lua', 100000)))) add('love2d', 'conf.lua / main.lua');
  const unityHit = hasExt('.unity') || (topDirSet.has('assets') && topDirSet.has('projectsettings')) || anyFile(/(^|\/)projectsettings\/projectversion\.txt$/);
  if (unityHit) add('unity', 'Unity 工程文件');
  if (unityHit && anyFile(/\/editor\/.+\.cs$/)) add('unity-editor', 'Unity Editor 目录');
  if (hasExt('.uproject', '.uplugin') || anyFile(/\.uproject$/)) add('unreal', '.uproject');
  if (topFiles.has('project.godot') || hasExt('.tscn', '.gdshader', '.gd')) add('godot', 'project.godot / .tscn / .gd');
  if (hasExt('.rbxl', '.rbxlx', '.rbxm', '.rbxmx') || anyFile(/(^|\/)default\.project\.json$/) || topFiles.has('rokit.toml')) add('roblox', 'Roblox 工程文件');
  if (topFiles.has('blender_manifest.toml')) add('blender', 'blender_manifest.toml');
  if (topFiles.has('platformio.ini') || hasExt('.ino', '.ld') || anyFile(/(^|\/)(prj\.conf|sdkconfig|sdkconfig\.defaults|idf_component\.yml|platformio\.ini)$/) || topDirs.some((d) => d === 'firmware' || d === 'embedded')) add('embedded', '平台固件配置 / .ino');

  // Design files.
  if ([...DESIGN_EXTS].some((e) => (extCounts[e] || 0) > 0)) add('design-files', '设计源文件');
  if (topFiles.has('design-tokens.json') || topFiles.has('design-tokens.yaml')) add('design-files', 'design tokens');

  // Marketing / growth directories or classic planning docs at the top level.
  if (topDirSet.has('marketing') || topDirSet.has('seo') || [...topFiles].some((f) => /^(marketing|campaign|seo|keyword|content)[-_]?(plan|calendar|brief|audit|report|strategy|research)/.test(f))) {
    add('marketing', '营销 / 增长素材');
  }

  // Source / docs summary signals.
  const hasCode = Object.keys(extCounts).some((e) => CODE_EXTS.has(e) && (extCounts[e] || 0) > 0);
  if (hasCode) add('code', '源码文件');
  const hasMarkdown = (extCounts['.md'] || 0) + (extCounts['.mdx'] || 0) > 0;
  if (hasMarkdown && !hasCode && signals.size === 0) add('docs', 'Markdown 文档');
  if (signals.size === 0) add('fresh', '尚未识别到工程信号');

  return {
    signals: [...signals.values()],
    stats: {
      files: walked.fileCount, truncated: walked.truncated,
      truncatedFiles: walked.truncatedFiles, truncatedDepth: walked.truncatedDepth,
    },
  };
}

// ---------------------------------------------------------------------------
// Recommendation scoring
// ---------------------------------------------------------------------------

/**
 * @param {Array<{id:string,label?:string}>|Set<string>} signals
 * Rule targets are written without the `agency-` prefix and normalized here, so every
 * returned `slug` is a real skill directory name from the library.
 * @returns {Array<{slug:string,score:number,reason:string,reasons:string[]}>} sorted desc
 */
function rank(signals) {
  const active = new Set();
  const labels = new Map();
  for (const s of signals || []) {
    const id = typeof s === 'string' ? s : s && s.id;
    if (!id) continue;
    active.add(id);
    labels.set(id, (typeof s === 'object' && s.label) || SIGNAL_LABELS[id] || id);
  }
  const scores = new Map();
  const reasons = new Map();
  const addScore = (slug, weight, matchedIds, alreadyFull = false) => {
    const full = alreadyFull ? slug : (slug.startsWith(PREFIX) ? slug : PREFIX + slug);
    scores.set(full, (scores.get(full) || 0) + weight);
    if (!reasons.has(full)) reasons.set(full, []);
    for (const id of matchedIds) {
      const label = labels.get(id) || SIGNAL_LABELS[id] || id;
      if (!reasons.get(full).includes(label)) reasons.get(full).push(label);
    }
  };

  if (active.size === 0 || (active.size === 1 && active.has('fresh'))) {
    for (const r of FRESH_RULES) addScore(r.slug, r.weight, ['fresh']);
  } else {
    for (const rule of RULES) {
      const matched = rule.when.filter((id) => active.has(id));
      if (matched.length) addScore(rule.slug, rule.weight, matched);
    }
    for (const rule of GAMEDEV_RULES) {
      const matched = rule.when.filter((id) => active.has(id));
      if (matched.length) addScore(rule.slug, rule.weight, matched, true);
    }
    // Engineering baseline: only for projects that look like code/engineering, not pure docs/marketing/design.
    if (active.has('code') || [...active].some((id) => !NON_ENGINEERING_SIGNALS.has(id))) {
      const baselineSignals = active.has('code') ? ['code'] : [...active].filter((id) => !NON_ENGINEERING_SIGNALS.has(id)).slice(0, 1);
      addScore('codebase-onboarding-engineer', 8, baselineSignals);
      if (active.has('code')) addScore('code-reviewer', 5, ['code']);
    }
  }

  return [...scores.entries()]
    .map(([slug, score]) => {
      const rs = reasons.get(slug) || [];
      return { slug, score, reason: rs.slice(0, 2).join(' · '), reasons: rs };
    })
    .sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug));
}

/**
 * Turn a project directory into metadata + ranked recommendations. Installed
 * slug list comes from project `.dsh/skills` only (the scope this plugin manages).
 */
function inspectProject(projectDir, state, library, options = {}) {
  const root = path.resolve(projectDir);
  const scan = scanProject(root);
  const recs = rank(scan.signals)
    .slice(0, options.limit || DEFAULT_LIMIT)
    .map((r) => {
      const skill = (library.skills || []).find((s) => s.slug === r.slug);
      return skill ? { slug: r.slug, name: skill.name, division: skill.division, emoji: skill.emoji, reason: r.reason, score: r.score } : null;
    })
    .filter(Boolean);
  // The panel only manages roles from the bundled library. Other agency-* skills
  // may belong to the user and must not show up as plugin-installed roles.
  const installed = listInstalled(root, options.libraryIndex || libraryIndex(library));
  const st = state && state.projects ? state.projects[projectKey(root)] : null;
  return {
    path: root,
    name: path.basename(root) || root,
    exists: true,
    installed,
    installedCount: installed.length,
    signals: scan.signals,
    recommendations: recs,
    initialized: !!(st && st.initialized),
    autoInstalled: (st && st.autoInstalled) || [],
    initializedAt: (st && st.initializedAt) || null,
    truncated: scan.stats.truncated,
    truncatedFiles: scan.stats.truncatedFiles,
    truncatedDepth: scan.stats.truncatedDepth,
    skippedExisting: (st && st.skippedExisting) || [],
    errors: (st && st.errors) || [],
  };
}

// ---------------------------------------------------------------------------
// Installation
// ---------------------------------------------------------------------------

function listInstalled(projectDir, allowedSlugs = null) {
  const dir = path.join(path.resolve(projectDir), '.dsh', 'skills');
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  const out = [];
  for (const ent of entries) {
    if (!ent.isDirectory() || !isSafeSlug(ent.name)) continue;
    if (allowedSlugs && !allowedSlugs.has(ent.name)) continue;
    try { if (fs.lstatSync(path.join(dir, ent.name, 'SKILL.md')).isFile()) out.push(ent.name); } catch { /* not an installed skill */ }
  }
  return out.sort();
}

function assertSkillFrontmatter(skill) {
  const fm = skill.content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!fm) throw new Error('skill frontmatter 无效：' + skill.slug);
  const nameMatch = fm[1].match(/^name:\s*(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\r\n#]+?))\s*$/m);
  const name = nameMatch ? String(nameMatch[1] || nameMatch[2] || nameMatch[3] || '').trim() : '';
  if (name !== skill.slug) throw new Error('skill frontmatter 无效：' + skill.slug);
}

/**
 * Validate and flatten one skill's files. The primary SKILL.md is represented by
 * `content`; GameDev skills also carry companion files (references, scripts, assets).
 */
function expectedSkillFiles(skill) {
  if (!skill || !isSafeSlug(skill.slug)) throw new Error('无效的 skill 条目');
  if (typeof skill.content !== 'string' || !skill.content.trim()) throw new Error('skill 内容为空：' + skill.slug);
  const entries = [{ path: 'SKILL.md', parts: ['SKILL.md'], content: skill.content }];
  const seen = new Set(['skill.md']);
  const companions = Array.isArray(skill.companions) ? skill.companions : [];
  for (const companion of companions) {
    if (!companion || typeof companion !== 'object') throw new Error('无效的附带文件条目：' + skill.slug);
    const rel = companion.path;
    if (typeof rel !== 'string' || !rel || rel.length > 300 || rel.includes('\\') || rel.includes('\0') || rel.startsWith('/')) {
      throw new Error('无效的附带文件路径：' + String(rel));
    }
    const parts = rel.split('/');
    if (parts.length > 20) throw new Error('附带文件目录过深：' + rel);
    for (const part of parts) {
      if (!part || part === '.' || part === '..' || part.length > 120 || !/^[A-Za-z0-9._-]+$/.test(part)
        || part.endsWith('.') || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(part)) {
        throw new Error('无效的附带文件路径：' + rel);
      }
    }
    const key = rel.toLowerCase();
    if (seen.has(key)) throw new Error('重复的附带文件路径：' + rel);
    if (typeof companion.content !== 'string') throw new Error('附带文件内容无效：' + rel);
    seen.add(key);
    entries.push({ path: rel, parts, content: companion.content });
  }
  return entries;
}

/** Walk managed subdirectories one component at a time, rejecting symlinks/junctions. */
function managedChildDirectory(realRoot, baseDir, parts, create) {
  let current = baseDir;
  for (const part of parts) {
    current = path.join(current, part);
    let stat;
    try {
      stat = fs.lstatSync(current);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      if (!create) return { exists: false, dir: current };
      fs.mkdirSync(current);
      stat = fs.lstatSync(current);
    }
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw skillRefusal('拒绝使用符号链接、联接或非普通目录：' + current);
    }
    if (!isWithin(realRoot, fs.realpathSync(current))) throw skillRefusal('技能目录超出了项目范围：' + current);
  }
  return { exists: true, dir: current };
}

/**
 * Install one skill into <project>/.dsh/skills/<slug>/ (SKILL.md plus any bundled
 * companion files). It never overwrites a different existing file unless `force`
 * is explicitly requested. Identical content is a no-op success.
 * @returns {{slug:string,status:'installed'|'unchanged'|'exists',path:string,conflicts?:string[]}}
 */
function installSkill(projectDir, skill, options = {}) {
  if (!skill || typeof skill !== 'object') throw new Error('无效的 skill 条目');
  assertSkillFrontmatter(skill);
  const entries = expectedSkillFiles(skill);
  const root = path.resolve(projectDir);
  assertDirectory(root);
  const dest = skillFile(root, skill.slug);
  const managed = managedSkillDirectory(root, skill.slug, true);
  const realRoot = fs.realpathSync(root);
  const plan = [];
  const conflicts = [];
  for (const entry of entries) {
    const parent = managedChildDirectory(realRoot, managed.dir, entry.parts.slice(0, -1), false);
    const target = path.join(managed.dir, ...entry.parts);
    if (!parent.exists) { plan.push({ entry, target, state: 'missing' }); continue; }
    let stat;
    try { stat = fs.lstatSync(target); } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      plan.push({ entry, target, state: 'missing' });
      continue;
    }
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw skillRefusal('技能目标不是普通文件，已拒绝安装：' + target);
    }
    if (fs.readFileSync(target, 'utf8') === entry.content) plan.push({ entry, target, state: 'same' });
    else {
      plan.push({ entry, target, state: 'different' });
      conflicts.push(entry.path);
    }
  }
  if (conflicts.length && !options.force) {
    return { slug: skill.slug, status: 'exists', path: dest, conflicts };
  }
  const toWrite = plan.filter((item) => item.state === 'missing' || (item.state === 'different' && options.force));
  if (!toWrite.length) return { slug: skill.slug, status: 'unchanged', path: dest };

  for (const item of toWrite) {
    const parent = managedChildDirectory(realRoot, managed.dir, item.entry.parts.slice(0, -1), true);
    const base = item.entry.parts[item.entry.parts.length - 1];
    const suffix = process.pid + '.' + Date.now() + '.' + Math.random().toString(36).slice(2);
    const tmp = path.join(parent.dir, '.agency-tmp-' + suffix);
    fs.writeFileSync(tmp, item.entry.content, { encoding: 'utf8', flag: 'wx' });
    try {
      if (item.state === 'different') {
        // Keep the old file recoverable until the replacement rename succeeds.
        const backup = path.join(parent.dir, '.agency-bak-' + suffix);
        fs.renameSync(item.target, backup);
        try {
          fs.renameSync(tmp, item.target);
        } catch (err) {
          try { fs.renameSync(backup, item.target); } catch { /* best effort */ }
          throw err;
        }
        try { fs.unlinkSync(backup); } catch { /* a leftover backup is preserved, never treated as ours */ }
      } else {
        fs.renameSync(tmp, item.target);
      }
    } catch (err) {
      try { fs.unlinkSync(tmp); } catch { /* best effort */ }
      throw err;
    }
  }
  return { slug: skill.slug, status: 'installed', path: dest };
}

/**
 * Remove the files this plugin installed for a skill. The caller may pass the
 * complete skill object (preferred, including companions) or the legacy
 * (slug, expectedContent) pair. Every bundled file that still exists must match
 * byte-for-byte; a modified file refuses the whole uninstall. Unknown files are
 * preserved and directories are removed only when empty.
 * @returns {{slug:string,status:'removed'|'missing'|'partial',path:string,removedFiles:number}}
 */
function uninstallSkill(projectDir, skillOrSlug, legacyExpectedContent) {
  const skill = skillOrSlug && typeof skillOrSlug === 'object'
    ? skillOrSlug
    : { slug: skillOrSlug, content: legacyExpectedContent };
  if (!isSafeSlug(skill.slug)) throw new Error('无效的 skill slug');
  if (typeof skill.content !== 'string' || !skill.content) throw skillRefusal('卸载校验缺少内置技能内容，已拒绝');
  const slug = skill.slug;
  const entries = expectedSkillFiles(skill);
  const root = path.resolve(projectDir);
  assertDirectory(root);
  const managed = managedSkillDirectory(root, slug, false);
  const dest = path.join(managed.dir, 'SKILL.md');
  if (!managed.exists) return { slug, status: 'missing', path: dest, removedFiles: 0 };
  const realRoot = fs.realpathSync(root);
  const toRemove = [];
  const parents = new Set();
  for (const entry of entries) {
    const parent = managedChildDirectory(realRoot, managed.dir, entry.parts.slice(0, -1), false);
    if (!parent.exists) continue;
    const target = path.join(managed.dir, ...entry.parts);
    for (let n = 1; n < entry.parts.length; n += 1) parents.add(path.join(managed.dir, ...entry.parts.slice(0, n)));
    let stat;
    try { stat = fs.lstatSync(target); } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      continue;
    }
    if (stat.isSymbolicLink() || !stat.isFile()) throw skillRefusal('技能目标不是普通文件，已拒绝卸载：' + target);
    if (fs.readFileSync(target, 'utf8') !== entry.content) {
      throw skillRefusal('技能文件已被修改或不是由本插件安装的版本，已拒绝卸载：' + entry.path);
    }
    toRemove.push(target);
  }
  let removedFiles = 0;
  for (const target of toRemove) {
    try { fs.unlinkSync(target); removedFiles += 1; } catch (err) { if (err.code !== 'ENOENT') throw err; }
  }
  const dirs = [...parents].sort((a, b) => b.split(path.sep).length - a.split(path.sep).length);
  for (const dir of dirs) {
    try { fs.rmdirSync(dir); } catch (err) {
      if (err.code !== 'ENOTEMPTY' && err.code !== 'EEXIST' && err.code !== 'ENOENT') throw err;
    }
  }
  let leftover = false;
  try { fs.rmdirSync(managed.dir); } catch (err) {
    if (err.code === 'ENOENT') { /* already gone */ }
    else if (err.code === 'ENOTEMPTY' || err.code === 'EEXIST') leftover = true;
    else throw err;
  }
  if (!leftover && !fs.existsSync(managed.dir)) {
    return { slug, status: removedFiles > 0 ? 'removed' : 'missing', path: dest, removedFiles };
  }
  return { slug, status: 'partial', path: dest, removedFiles };
}

// ---------------------------------------------------------------------------
// Persistent settings / first-time project initialization state
// ---------------------------------------------------------------------------

function defaultState() {
  return { version: 1, settings: { ...DEFAULT_SETTINGS }, projects: {} };
}

function clampAutoMax(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return DEFAULT_SETTINGS.autoMax;
  return Math.max(1, Math.min(MAX_AUTO, Math.round(n)));
}

function normalizeState(raw) {
  const out = defaultState();
  if (!raw || typeof raw !== 'object') return out;
  if (raw.settings && typeof raw.settings === 'object') {
    if (typeof raw.settings.autoInstall === 'boolean') out.settings.autoInstall = raw.settings.autoInstall;
    if (raw.settings.autoMax !== undefined) out.settings.autoMax = clampAutoMax(raw.settings.autoMax);
  }
  if (raw.projects && typeof raw.projects === 'object') {
    for (const [key, p] of Object.entries(raw.projects)) {
      if (!p || typeof p !== 'object') continue;
      out.projects[key] = {
        initialized: !!p.initialized,
        initializedAt: typeof p.initializedAt === 'number' ? p.initializedAt : null,
        path: typeof p.path === 'string' ? p.path : key,
        autoInstalled: Array.isArray(p.autoInstalled) ? p.autoInstalled.filter(isSafeSlug) : [],
        skippedExisting: Array.isArray(p.skippedExisting) ? p.skippedExisting.filter(isSafeSlug) : [],
        errors: Array.isArray(p.errors) ? p.errors.filter((e) => e && typeof e.slug === 'string').map((e) => ({ slug: e.slug, message: String(e.message || '') })) : [],
      };
    }
  }
  return out;
}

function loadState(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return defaultState();
    // A corrupt state file should not break the host plugin. Keep a copy for inspection.
    try { fs.copyFileSync(file, file + '.corrupt-' + Date.now()); } catch { /* ignore */ }
    return defaultState();
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    try { fs.copyFileSync(file, file + '.corrupt-' + Date.now()); } catch { /* ignore */ }
    return defaultState();
  }
  const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!isPlain(parsed) || !isPlain(parsed.settings) || !isPlain(parsed.projects)) {
    try { fs.copyFileSync(file, file + '.corrupt-' + Date.now()); } catch { /* ignore */ }
    return defaultState();
  }
  return normalizeState(parsed);
}

function saveState(file, state) {
  const normalized = normalizeState(state);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp-' + process.pid + '-' + Date.now();
  fs.writeFileSync(tmp, JSON.stringify(normalized, null, 2), 'utf8');
  try { fs.renameSync(tmp, file); } catch (err) {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    throw err;
  }
}

function projectKey(projectDir) {
  const resolved = path.resolve(projectDir);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function updateSettings(state, patch) {
  const next = normalizeState(state);
  if (patch && typeof patch === 'object') {
    if (typeof patch.autoInstall === 'boolean') next.settings.autoInstall = patch.autoInstall;
    if (patch.autoMax !== undefined) {
      const n = Number(patch.autoMax);
      if (!Number.isInteger(n) || n < 1 || n > MAX_AUTO) throw new Error(`autoMax 必须是 1–${MAX_AUTO} 的整数`);
      next.settings.autoMax = n;
    }
  }
  return next;
}

/**
 * First-time auto-install for a project. Mutates `state`; caller persists it.
 * Idempotent per normalized project path. Respects the autoInstall switch.
 *
 * @returns {{ran:boolean, reason?:string, installed?:string[], skipped?:string[], errors?:Array<{slug:string,message:string}>, recommendations?:Array}}
 */
function prepareProjectOnce({ projectDir, state, libraryIndex: idx, now = Date.now }) {
  if (!state || !state.settings) throw new Error('缺少 state');
  if (!state.settings.autoInstall) return { ran: false, reason: 'disabled' };
  let root;
  try { root = path.resolve(projectDir); assertDirectory(root); } catch (err) {
    return { ran: false, reason: 'missing-directory', message: err.message };
  }
  const key = projectKey(root);
  if (state.projects[key] && state.projects[key].initialized) return { ran: false, reason: 'already-initialized' };
  const scan = scanProject(root);
  const ranked = rank(scan.signals);
  const max = clampAutoMax(state.settings.autoMax);
  const recs = ranked.slice(0, max).filter((r) => idx.has(r.slug));
  const installed = [];
  const skipped = [];
  const errors = [];
  for (const rec of recs) {
    try {
      const res = installSkill(root, idx.get(rec.slug));
      if (res.status === 'installed' || res.status === 'unchanged') installed.push(rec.slug);
      else if (res.status === 'exists') skipped.push(rec.slug);
    } catch (err) {
      errors.push({ slug: rec.slug, message: String((err && err.message) || err) });
    }
  }
  state.projects[key] = {
    initialized: errors.length === 0,
    initializedAt: errors.length === 0 ? (typeof now === 'function' ? now() : now) : null,
    path: root,
    autoInstalled: installed,
    skippedExisting: skipped,
    errors,
  };
  return { ran: true, installed, skipped, errors, recommendations: recs, signals: scan.signals };
}

module.exports = {
  SLUG_RE, PREFIX, DEFAULT_SETTINGS, MAX_AUTO,
  SIGNAL_LABELS, RULES, GAMEDEV_RULES, FRESH_RULES,
  isSafeSlug, isAbsolutePath, resolveProjectPath, libraryIndex,
  skillFile, skillDirectory, listInstalled, installSkill, uninstallSkill,
  scanProject, rank, inspectProject,
  defaultState, normalizeState, loadState, saveState, projectKey, updateSettings,
  prepareProjectOnce, assertDirectory,
};
