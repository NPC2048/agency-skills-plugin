'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const core = require('../lib/core');

const DATA_DIR = path.join(__dirname, '..', 'data');
const library = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'library.json'), 'utf8'));
const divisions = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'divisions.json'), 'utf8'));
const index = core.libraryIndex(library);

function tempProject(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agency-skills-core-'));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return root;
}

function cleanup(root) {
  fs.rmSync(root, { recursive: true, force: true });
}

test('library has 366 unique, installable skills across two sources and 26 divisions', () => {
  assert.equal(library.count, 366);
  assert.equal(library.skills.length, 366);
  assert.equal(index.size, 366);
  assert.equal(divisions.length, 26);
  assert.equal(divisions.reduce((sum, d) => sum + d.count, 0), 366);
  assert.deepEqual(library.sources.map((s) => [s.id, s.count]), [['agency', 283], ['gamedev', 83]]);
  assert.equal(library.sources.find((s) => s.id === 'agency').license, 'MIT');
  assert.equal(library.sources.find((s) => s.id === 'gamedev').license, 'Apache-2.0');
  assert.equal(library.sources.find((s) => s.id === 'gamedev').commit, '2edd54a');
  const divisionIds = new Set(divisions.map((d) => d.id));
  const byDivision = new Map();
  let companionFiles = 0;
  for (const skill of library.skills) {
    assert.equal(core.isSafeSlug(skill.slug), true, skill.slug);
    assert.equal(divisionIds.has(skill.division), true, skill.division);
    assert.ok(skill.source === 'agency' || skill.source === 'gamedev', skill.slug);
    if (skill.source === 'agency') assert.equal(skill.slug, 'agency-' + skill.key, 'slug/key mismatch for ' + skill.slug);
    else assert.equal(skill.slug, skill.key, 'gamedev slugs stay unprefixed: ' + skill.slug);
    assert.ok(skill.name && skill.description && skill.emoji, 'missing metadata: ' + skill.slug);
    assert.ok(Array.isArray(skill.aliases), 'aliases must be an array: ' + skill.slug);
    const lines = skill.content.split(/\r?\n/);
    assert.equal(lines[0], '---');
    assert.match(lines[1], new RegExp('^name:\\s*[\'"]?' + skill.slug + '[\'"]?$'));
    assert.ok(skill.content.includes('\ndescription: '), 'missing description in ' + skill.slug);
    assert.ok(skill.content.length > 200, 'suspiciously short prompt: ' + skill.slug);
    byDivision.set(skill.division, (byDivision.get(skill.division) || 0) + 1);
    if (skill.source === 'gamedev') {
      assert.ok(Array.isArray(skill.companions), 'gamedev companions must be an array: ' + skill.slug);
      companionFiles += skill.companions.length;
      for (const companion of skill.companions) {
        assert.match(companion.path, /^[A-Za-z0-9._/-]+$/);
        assert.ok(companion.path !== 'SKILL.md' && !companion.path.split('/').includes('..'));
        assert.equal(typeof companion.content, 'string');
      }
    } else {
      assert.equal(skill.companions, undefined);
    }
  }
  assert.equal(companionFiles, 176);
  for (const division of divisions) assert.equal(byDivision.get(division.id), division.count, division.id);
  const gd = index.get('godot-gdscript');
  assert.equal(gd.source, 'gamedev');
  assert.ok(gd.companions.some((f) => f.path === 'references/annotations-and-typing.md'));
  assert.ok(gd.companions.some((f) => f.path === 'assets/check_scripts_compile.gd'));
  assert.ok(index.has('router'));
});

test('rank returns real prefixed slugs and sensible role order', () => {
  const fresh = core.rank([]);
  assert.equal(fresh[0].slug, 'agency-product-manager');
  assert.ok(fresh.some((r) => r.slug === 'agency-software-architect'));
  for (const r of fresh) assert.ok(index.has(r.slug), r.slug);

  const web = core.rank(['react', 'node', 'typescript', 'code']);
  assert.equal(web[0].slug, 'agency-frontend-developer');
  assert.ok(web.some((r) => r.slug === 'agency-codebase-onboarding-engineer'));
  assert.ok(web.some((r) => r.slug === 'agency-code-reviewer'));
  for (const r of web) assert.ok(index.has(r.slug), r.slug);

  const ai = core.rank(['python', 'ai', 'rag', 'data', 'data-viz', 'code']);
  assert.equal(ai[0].slug, 'agency-ai-engineer');
  assert.ok(ai.some((r) => r.slug === 'agency-rag-pipeline-engineer'));
  assert.ok(ai.some((r) => r.slug === 'agency-data-engineer'));

  const docs = core.rank(['docs']);
  assert.equal(docs[0].slug, 'agency-technical-writer');
  assert.ok(!docs.some((r) => r.slug === 'agency-codebase-onboarding-engineer'), 'pure docs must not get an engineering baseline');
});

test('GameDev engine signals are detected and auto-recommend the router plus engine reference', () => {
  const cases = [
    {
      name: 'Godot', files: { 'project.godot': 'config_version=5\n', 'player.gd': 'extends CharacterBody2D\n' },
      signal: 'godot', top: ['router', 'godot-gdscript'],
    },
    {
      name: 'Unity', files: { 'Assets/Scenes/Main.unity': '', 'ProjectSettings/ProjectVersion.txt': 'm_EditorVersion: 6000.0.0f1\n', 'Assets/Scripts/Player.cs': 'class Player {}\n' },
      signal: 'unity', top: ['router', 'unity-csharp-scripting'],
    },
    {
      name: 'Unreal', files: { 'Game.uproject': '{}' },
      signal: 'unreal', top: ['router', 'unreal-cpp-gameplay'],
    },
    {
      name: 'Roblox', files: { 'place.rbxl': '' },
      signal: 'roblox', top: ['router', 'roblox-luau'],
    },
    {
      name: 'Phaser', files: { 'package.json': JSON.stringify({ dependencies: { phaser: '^4.0.0' } }), 'src/main.js': 'console.log("game");\n' },
      signal: 'phaser', top: ['phaser-core', 'router'],
    },
    {
      name: 'PixiJS', files: { 'package.json': JSON.stringify({ dependencies: { 'pixi.js': '^8.0.0' } }), 'src/main.js': 'console.log("game");\n' },
      signal: 'pixi', top: ['pixijs-rendering', 'router'],
    },
    {
      name: 'three.js', files: { 'package.json': JSON.stringify({ dependencies: { three: '^0.180.0' } }), 'src/main.js': 'console.log("scene");\n' },
      signal: 'three', top: ['threejs-scene-setup', 'router'],
    },
    {
      name: 'Ebitengine', files: { 'go.mod': 'module game\nrequire github.com/hajimehoshi/ebiten/v2 v2.8.0\n', 'main.go': 'package main\n' },
      signal: 'ebitengine', top: ['router', 'ebitengine-game'],
    },
    {
      name: 'Bevy', files: { 'Cargo.toml': '[package]\nname="game"\n[dependencies]\nbevy = "0.17"\n', 'src/main.rs': 'fn main() {}\n' },
      signal: 'bevy', top: ['router', 'bevy-ecs'],
    },
    {
      name: 'Defold', files: { 'game.project': '[project]\ntitle = Demo\n' },
      signal: 'defold', top: ['router', 'defold-core'],
    },
    {
      name: 'LOVE', files: { 'conf.lua': 'function love.conf(t) end\n', 'main.lua': 'function love.load() end\n' },
      signal: 'love2d', top: ['router', 'love2d-core'],
    },
    {
      name: 'pygame', files: { 'requirements.txt': 'pygame-ce==2.5.3\n', 'main.py': 'import pygame\n' },
      signal: 'pygame', top: ['router', 'pygame-core'],
    },
  ];
  for (const item of cases) {
    const root = tempProject(item.files);
    try {
      const scan = core.scanProject(root);
      const ids = scan.signals.map((s) => s.id);
      assert.ok(ids.includes(item.signal), item.name + ' missing signal ' + item.signal + ' (got ' + ids.join(',') + ')');
      const ranked = core.rank(scan.signals);
      assert.deepEqual(ranked.slice(0, 2).map((r) => r.slug), item.top, item.name + ' top two');
      for (const rec of ranked) assert.ok(index.has(rec.slug), item.name + ' recommendation is not in library: ' + rec.slug);
    } finally {
      cleanup(root);
    }
  }
  const fresh = core.rank([]);
  assert.ok(fresh.every((r) => index.get(r.slug).source === 'agency'), 'empty projects keep the general Agency recommendations');

  // An actual inspected Godot project gets the full recommendation metadata.
  const godotRoot = tempProject({ 'project.godot': 'config_version=5\n', 'player.gd': 'extends CharacterBody2D\n' });
  try {
    const project = core.inspectProject(godotRoot, core.defaultState(), library);
    assert.deepEqual(project.recommendations.slice(0, 2).map((r) => r.slug), ['router', 'godot-gdscript']);
    assert.equal(project.recommendations[1].name, index.get('godot-gdscript').name);
    assert.ok(project.recommendations[0].reason.includes('Godot'));
  } finally {
    cleanup(godotRoot);
  }
});

test('first open of a Godot project auto-installs the router and engine skill with companion files', () => {
  const root = tempProject({ 'project.godot': 'config_version=5\n', 'player.gd': 'extends CharacterBody2D\n' });
  try {
    const state = core.defaultState();
    const result = core.prepareProjectOnce({ projectDir: root, state, libraryIndex: index });
    assert.equal(result.ran, true);
    assert.deepEqual(result.installed, ['router', 'godot-gdscript']);
    assert.equal(result.errors.length, 0);
    assert.equal(state.projects[core.projectKey(root)].initialized, true);
    assert.ok(fs.existsSync(core.skillFile(root, 'router')));
    assert.ok(fs.existsSync(core.skillFile(root, 'godot-gdscript')));
    assert.ok(fs.existsSync(path.join(path.dirname(core.skillFile(root, 'godot-gdscript')), 'references', 'annotations-and-typing.md')));
    assert.ok(fs.existsSync(path.join(path.dirname(core.skillFile(root, 'router')), 'references', 'routing-table.md')));
    assert.deepEqual(core.prepareProjectOnce({ projectDir: root, state, libraryIndex: index }), { ran: false, reason: 'already-initialized' });
  } finally {
    cleanup(root);
  }
});

test('scanProject detects React and pure-docs projects and inspectProject uses library metadata', () => {
  const webRoot = tempProject({
    'package.json': JSON.stringify({ name: 'web-fixture', dependencies: { react: '^18.2.0', 'react-dom': '^18.2.0' } }),
    'src/App.jsx': 'export function App() { return <main>hello</main>; }\n',
    'src/main.js': 'console.log("fixture");\n',
  });
  try {
    const scan = core.scanProject(webRoot);
    const ids = scan.signals.map((s) => s.id);
    for (const expected of ['node', 'react', 'frontend-source', 'code']) assert.ok(ids.includes(expected), 'missing signal ' + expected);
    assert.ok(scan.signals.every((s) => s.label && s.evidence));
    assert.equal(scan.stats.truncated, false);
    const project = core.inspectProject(webRoot, core.defaultState(), library);
    assert.equal(project.name, path.basename(webRoot));
    assert.equal(project.installedCount, 0);
    assert.equal(project.initialized, false);
    assert.equal(project.recommendations[0].slug, 'agency-frontend-developer');
    assert.equal(project.recommendations[0].name, index.get('agency-frontend-developer').name);
    assert.ok(project.recommendations[0].reason.includes('React'));
    assert.ok(project.recommendations.length <= 6);
  } finally {
    cleanup(webRoot);
  }

  const docsRoot = tempProject({
    'README.md': '# Fixture\n\nA small project overview.\n',
    'docs/guide.md': '# Guide\n\nHow to use the fixture.\n',
  });
  try {
    const scan = core.scanProject(docsRoot);
    assert.deepEqual(scan.signals.map((s) => s.id), ['docs']);
    const project = core.inspectProject(docsRoot, core.defaultState(), library);
    assert.equal(project.recommendations[0].slug, 'agency-technical-writer');
  } finally {
    cleanup(docsRoot);
  }
});

test('installSkill is atomic and non-destructive; uninstall removes only its own file', () => {
  const root = tempProject({ 'README.md': '# Demo\n' });
  try {
    const skill = index.get('agency-code-reviewer');
    const dest = core.skillFile(root, skill.slug);
    assert.throws(() => core.installSkill(root, { slug: '../escape', content: skill.content }));
    assert.throws(() => core.installSkill(root, { slug: skill.slug, content: '' }));
    assert.throws(() => core.installSkill(root, { slug: skill.slug, content: 'no frontmatter' }));

    const first = core.installSkill(root, skill);
    assert.equal(first.status, 'installed');
    assert.equal(first.path, dest);
    assert.equal(fs.readFileSync(dest, 'utf8'), skill.content);
    assert.deepEqual(core.listInstalled(root), [skill.slug]);

    const second = core.installSkill(root, skill);
    assert.equal(second.status, 'unchanged');

    fs.writeFileSync(dest, '---\nname: agency-code-reviewer\n---\nmy custom edits\n', 'utf8');
    const conflict = core.installSkill(root, skill);
    assert.equal(conflict.status, 'exists');
    assert.match(fs.readFileSync(dest, 'utf8'), /my custom edits/);
    assert.throws(
      () => core.uninstallSkill(root, skill.slug, skill.content),
      (err) => err.code === 'SKILL_REFUSED' && err.status === 409,
      'a modified SKILL.md must not be deleted',
    );
    assert.match(fs.readFileSync(dest, 'utf8'), /my custom edits/);

    const forced = core.installSkill(root, skill, { force: true });
    assert.equal(forced.status, 'installed');
    assert.equal(fs.readFileSync(dest, 'utf8'), skill.content);

    const removed = core.uninstallSkill(root, skill.slug, skill.content);
    assert.equal(removed.status, 'removed');
    assert.equal(fs.existsSync(dest), false);
    assert.equal(fs.existsSync(path.dirname(dest)), false);
    assert.equal(core.uninstallSkill(root, skill.slug, skill.content).status, 'missing');

    // Companion files belong to the user: remove SKILL.md but keep the directory.
    core.installSkill(root, skill);
    fs.writeFileSync(path.join(path.dirname(dest), 'notes.md'), 'keep me', 'utf8');
    assert.equal(core.uninstallSkill(root, skill.slug, skill.content).status, 'partial');
    assert.equal(fs.existsSync(dest), false);
    assert.equal(fs.readFileSync(path.join(path.dirname(dest), 'notes.md'), 'utf8'), 'keep me');
    assert.throws(() => core.uninstallSkill(root, '../outside', skill.content));
  } finally {
    cleanup(root);
  }
});

test('managed installs and uninstalls refuse junctions and user-owned skills', () => {
  const root = tempProject({ 'README.md': '# Demo\n' });
  const outside = tempProject({ 'keep.txt': 'outside\n' });
  const skill = index.get('agency-code-reviewer');
  const skillsDir = path.join(root, '.dsh', 'skills');
  const linkedDir = path.join(skillsDir, skill.slug);
  try {
    // A user-created skill in the managed namespace is never removed.
    const own = path.join(skillsDir, 'agency-user-own-role', 'SKILL.md');
    fs.mkdirSync(path.dirname(own), { recursive: true });
    fs.writeFileSync(own, 'my own role\n', 'utf8');
    assert.throws(
      () => core.uninstallSkill(root, 'agency-user-own-role', skill.content),
      (err) => err.code === 'SKILL_REFUSED',
    );
    assert.equal(fs.readFileSync(own, 'utf8'), 'my own role\n');

    // A junction as the slug directory must neither be followed for writing nor removed.
    fs.mkdirSync(skillsDir, { recursive: true });
    fs.symlinkSync(outside, linkedDir, process.platform === 'win32' ? 'junction' : 'dir');
    assert.throws(
      () => core.installSkill(root, skill),
      (err) => err.code === 'SKILL_REFUSED',
    );
    assert.equal(fs.existsSync(path.join(outside, 'SKILL.md')), false, 'install must not escape through a junction');
    assert.throws(
      () => core.uninstallSkill(root, skill.slug, skill.content),
      (err) => err.code === 'SKILL_REFUSED',
    );
    assert.equal(fs.existsSync(outside), true);
  } finally {
    try { fs.unlinkSync(linkedDir); } catch { /* link may not have been created */ }
    cleanup(root);
    cleanup(outside);
  }
});

test('gamedev installs copy companion files, repair missing files, and protect modified companions', () => {
  const root = tempProject({ 'README.md': '# Game\n' });
  const skill = index.get('godot-gdscript');
  const dir = path.dirname(core.skillFile(root, skill.slug));
  const refRel = 'references/annotations-and-typing.md';
  const refContent = skill.companions.find((f) => f.path === refRel).content;
  try {
    const first = core.installSkill(root, skill);
    assert.equal(first.status, 'installed');
    for (const companion of skill.companions) {
      assert.equal(fs.readFileSync(path.join(dir, ...companion.path.split('/')), 'utf8'), companion.content);
    }
    assert.ok(core.listInstalled(root).includes(skill.slug));
    assert.equal(core.installSkill(root, skill).status, 'unchanged');

    // A missing companion can be restored from the bundled copy.
    fs.unlinkSync(path.join(dir, ...refRel.split('/')));
    assert.equal(core.installSkill(root, skill).status, 'installed');
    assert.equal(fs.readFileSync(path.join(dir, ...refRel.split('/')), 'utf8'), refContent);

    // A modified companion blocks the non-destructive install and the whole uninstall.
    fs.writeFileSync(path.join(dir, ...refRel.split('/')), 'my local custom notes\n', 'utf8');
    const conflict = core.installSkill(root, skill);
    assert.equal(conflict.status, 'exists');
    assert.ok(conflict.conflicts.includes(refRel));
    assert.equal(fs.readFileSync(path.join(dir, ...refRel.split('/')), 'utf8'), 'my local custom notes\n');
    assert.throws(
      () => core.uninstallSkill(root, skill),
      (err) => err.code === 'SKILL_REFUSED' && /references|annotations/.test(err.message),
    );
    assert.equal(fs.existsSync(core.skillFile(root, skill.slug)), true, 'a refusal must not delete the primary file');
    assert.equal(fs.readFileSync(path.join(dir, ...refRel.split('/')), 'utf8'), 'my local custom notes\n');

    // force replaces modified managed files but keeps unknown user files.
    fs.writeFileSync(path.join(dir, 'notes.md'), 'my own notes\n', 'utf8');
    const forced = core.installSkill(root, skill, { force: true });
    assert.equal(forced.status, 'installed');
    assert.equal(fs.readFileSync(path.join(dir, ...refRel.split('/')), 'utf8'), refContent);
    assert.equal(fs.readFileSync(path.join(dir, 'notes.md'), 'utf8'), 'my own notes\n');

    const removed = core.uninstallSkill(root, skill);
    assert.equal(removed.status, 'partial');
    assert.equal(removed.removedFiles, skill.companions.length + 1);
    assert.equal(fs.existsSync(core.skillFile(root, skill.slug)), false);
    assert.equal(fs.existsSync(path.join(dir, 'notes.md')), true);
    assert.equal(fs.existsSync(path.join(dir, 'references')), false, 'empty managed companion folders are removed');
  } finally {
    cleanup(root);
  }
});

test('gamedev install refuses a junction used as a companion directory', () => {
  const root = tempProject({ 'README.md': '# Game\n' });
  const outside = tempProject({ 'keep.txt': 'outside\n' });
  const skill = index.get('godot-gdscript');
  const dir = path.dirname(core.skillFile(root, skill.slug));
  const junction = path.join(dir, 'references');
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.symlinkSync(outside, junction, process.platform === 'win32' ? 'junction' : 'dir');
    assert.throws(() => core.installSkill(root, skill), (err) => err.code === 'SKILL_REFUSED');
    assert.equal(fs.existsSync(path.join(outside, 'annotations-and-typing.md')), false);
  } finally {
    try { fs.unlinkSync(junction); } catch { /* link may not exist */ }
    cleanup(root);
    cleanup(outside);
  }
});

test('scanning separates depth truncation from file-count truncation and ignores lone CSS as frontend', () => {
  const cssRoot = tempProject({ 'package.json': JSON.stringify({ name: 'api', dependencies: { express: '^4.0.0' } }), 'server.js': 'module.exports = 1;\n', 'public/site.css': 'body { color: red; }\n' });
  const deepRoot = tempProject();
  try {
    const scan = core.scanProject(cssRoot);
    const ids = scan.signals.map((s) => s.id);
    assert.equal(ids.includes('frontend-source'), false, 'a stylesheet alone is not frontend source');
    assert.equal(ids.includes('code'), true);
    let cur = deepRoot;
    for (let i = 0; i < 9; i += 1) {
      cur = path.join(cur, 'd' + i);
      fs.mkdirSync(cur);
    }
    fs.writeFileSync(path.join(cur, 'deep.txt'), 'deep\n', 'utf8');
    const deep = core.scanProject(deepRoot);
    assert.equal(deep.stats.truncated, true);
    assert.equal(deep.stats.truncatedFiles, false);
    assert.equal(deep.stats.truncatedDepth, true);
    assert.equal(deep.stats.files, 0);
  } finally {
    cleanup(cssRoot);
    cleanup(deepRoot);
  }
});

test('malformed state objects are backed up instead of silently accepted', () => {
  const root = tempProject();
  const stateFile = path.join(root, 'state.json');
  try {
    fs.writeFileSync(stateFile, JSON.stringify({ settings: [], projects: null }), 'utf8');
    assert.deepEqual(core.loadState(stateFile), core.defaultState());
    assert.equal(fs.readdirSync(root).some((f) => f.startsWith('state.json.corrupt-')), true);
  } finally {
    cleanup(root);
  }
});

test('prepareProjectOnce installs top roles once, respects settings, and never overwrites', () => {
  const root = tempProject({
    'package.json': JSON.stringify({ name: 'react-fixture', dependencies: { react: '^18.2.0', 'react-dom': '^18.2.0' } }),
    'src/App.jsx': 'export function App() { return <main>hi</main>; }\n',
  });
  try {
    const state = core.defaultState();
    const result = core.prepareProjectOnce({ projectDir: root, state, libraryIndex: index, now: 123456 });
    assert.equal(result.ran, true);
    assert.equal(result.installed.length, 2);
    assert.deepEqual(result.installed, ['agency-frontend-developer', 'agency-codebase-onboarding-engineer']);
    assert.deepEqual(core.listInstalled(root), [...result.installed].sort());
    const key = core.projectKey(root);
    assert.equal(state.projects[key].initialized, true);
    assert.equal(state.projects[key].initializedAt, 123456);
    assert.deepEqual(state.projects[key].autoInstalled, result.installed);

    const second = core.prepareProjectOnce({ projectDir: root, state, libraryIndex: index, now: 999 });
    assert.deepEqual(second, { ran: false, reason: 'already-initialized' });
    assert.equal(state.projects[key].initializedAt, 123456);

    // A customised file is recorded as skipped, not replaced, and the project is still initialized.
    const root2 = tempProject({
      'package.json': JSON.stringify({ name: 'react-fixture-2', dependencies: { react: '^18.2.0' } }),
      'src/App.jsx': 'export default function App() { return <div />; }\n',
      '.dsh/skills/agency-frontend-developer/SKILL.md': '---\nname: agency-frontend-developer\n---\nhandwritten prompt\n',
    });
    try {
      const state2 = core.defaultState();
      const res2 = core.prepareProjectOnce({ projectDir: root2, state: state2, libraryIndex: index });
      assert.equal(res2.ran, true);
      assert.deepEqual(res2.skipped, ['agency-frontend-developer']);
      assert.deepEqual(res2.installed, ['agency-codebase-onboarding-engineer']);
      assert.match(fs.readFileSync(core.skillFile(root2, 'agency-frontend-developer'), 'utf8'), /handwritten prompt/);
      assert.equal(state2.projects[core.projectKey(root2)].initialized, true);
    } finally {
      cleanup(root2);
    }

    const root3 = tempProject({ 'src/a.js': 'console.log(1);\n' });
    try {
      const disabled = core.defaultState();
      disabled.settings.autoInstall = false;
      assert.deepEqual(core.prepareProjectOnce({ projectDir: root3, state: disabled, libraryIndex: index }), { ran: false, reason: 'disabled' });
      assert.equal(core.listInstalled(root3).length, 0);
      assert.equal(disabled.projects[core.projectKey(root3)], undefined);

      const limited = core.defaultState();
      limited.settings.autoMax = 1;
      const one = core.prepareProjectOnce({ projectDir: root3, state: limited, libraryIndex: index });
      assert.equal(one.installed.length, 1);
    } finally {
      cleanup(root3);
    }

    // A write error leaves the project uninitialized so the next run can retry it.
    const root4 = tempProject({ 'src/a.js': 'console.log(1);\n' });
    try {
      const state4 = core.defaultState();
      const key4 = core.projectKey(root4);
      fs.mkdirSync(path.join(root4, '.dsh'), { recursive: true });
      fs.writeFileSync(path.join(root4, '.dsh', 'skills'), 'not a directory', 'utf8');
      const failed = core.prepareProjectOnce({ projectDir: root4, state: state4, libraryIndex: index });
      assert.equal(failed.ran, true);
      assert.ok(failed.errors.length > 0);
      assert.equal(state4.projects[key4].initialized, false);
      assert.equal(state4.projects[key4].initializedAt, null);
    } finally {
      cleanup(root4);
    }
  } finally {
    cleanup(root);
  }
});

test('state round-trips through disk and settings are validated', () => {
  const root = tempProject({ 'package.json': '{}' });
  const stateFile = path.join(root, 'state.json');
  try {
    const state = core.defaultState();
    state.settings.autoMax = 3;
    state.settings.autoInstall = false;
    core.saveState(stateFile, state);
    const loaded = core.loadState(stateFile);
    assert.deepEqual(loaded, state);
    assert.throws(() => core.updateSettings(state, { autoMax: 0 }));
    assert.throws(() => core.updateSettings(state, { autoMax: 4 }));
    assert.throws(() => core.updateSettings(state, { autoMax: 1.5 }));
    const next = core.updateSettings(state, { autoInstall: true, autoMax: 2 });
    assert.deepEqual(next.settings, { autoInstall: true, autoMax: 2 });
    assert.deepEqual(state.settings, { autoInstall: false, autoMax: 3 }, 'input state must not be mutated');

    fs.writeFileSync(stateFile, '{not json', 'utf8');
    assert.deepEqual(core.loadState(stateFile), core.defaultState());
    assert.equal(fs.readdirSync(root).some((f) => f.startsWith('state.json.corrupt-')), true);
    assert.equal(core.loadState(path.join(root, 'missing', 'state.json')).settings.autoInstall, true);
  } finally {
    cleanup(root);
  }
});
