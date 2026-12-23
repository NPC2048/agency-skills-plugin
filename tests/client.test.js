'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const CLIENT_PATH = path.join(__dirname, '..', 'lib', 'client.js');
const source = fs.readFileSync(CLIENT_PATH, 'utf8');

function loadClient() {
  let definition = null;
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(def) { definition = def; },
      },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: CLIENT_PATH });
  assert.ok(definition, 'client must register itself through window.__ModuleLoader__.load');
  assert.equal(definition.id, '@local/dsh-agency-skills');
  assert.equal(typeof definition.factory, 'function');
  const fakeReact = {
    createElement() { return null; },
    useState() { return [undefined, () => {}]; },
    useEffect() {},
    useMemo(fn) { return fn(); },
    useRef(value) { return { current: value }; },
    useCallback(fn) { return fn; },
  };
  const required = [];
  const plugin = definition.factory((name) => {
    required.push(name);
    if (name === 'react') return fakeReact;
    throw new Error('unexpected require: ' + name);
  });
  return { sandbox, plugin, required };
}

test('client registers through the module loader without importing harness packages', () => {
  const { plugin, required } = loadClient();
  assert.deepEqual(required, ['react'], 'the only runtime dependency should come from the host module table');
  assert.equal(plugin.name, 'agency-skills');
  assert.deepEqual(Array.from(plugin.inject), ['slots', 'layout']);
  assert.equal(typeof plugin.apply, 'function');
  assert.equal(plugin.internals.API_PREFIX, '/agency-api');
  assert.equal(plugin.internals.PANEL_KEY, 'agency-skills');
  assert.equal(plugin.internals.STORAGE_KEY, 'dsh-agency-skills.project');
  for (const name of ['AgencySkillsPanel', 'SidebarIcon', 'SkillCard', 'Icon', 'Toggle']) {
    assert.equal(typeof plugin.internals[name], 'function', name);
  }
  assert.equal(source.includes('require("@deepseek-ai/') || source.includes("require('@deepseek-ai/"), false);
});

test('apply registers one main panel and one matching sidebar entry', () => {
  const { plugin } = loadClient();
  const registrations = [];
  const injectCalls = [];
  const ctx = {
    slots: {
      inject(slotName, generator) {
        injectCalls.push(slotName);
        // The real slot registry consumes an iterable returned from this generator.
        const iterator = generator();
        let step = iterator.next();
        while (!step.done) {
          // register() was called before yield; its return value is passed back into the generator.
          step = iterator.next(undefined);
        }
      },
      register(meta, component) {
        registrations.push({ meta, component });
        return () => {};
      },
    },
  };
  plugin.apply(ctx);
  assert.deepEqual(injectCalls, ['main', 'sidebar.panellist']);
  assert.equal(registrations.length, 2);

  const main = registrations.find((r) => r.meta.name === 'main');
  const sidebar = registrations.find((r) => r.meta.name === 'sidebar.panellist');
  assert.ok(main && sidebar);
  assert.equal(main.meta.key, 'agency-skills');
  assert.equal(main.component, plugin.internals.AgencySkillsPanel);
  assert.equal(sidebar.meta.id, 'agency-skills');
  assert.equal(sidebar.meta.id, main.meta.key);
  assert.equal(sidebar.meta.order, 20);
  assert.equal(sidebar.meta.label, '技能库');
  assert.equal(sidebar.component, plugin.internals.SidebarIcon);
});

test('pure UI helpers: prompt stripping, absolute paths, macOS top clearance', () => {
  const { sandbox, plugin } = loadClient();
  const { promptBody, isAbsoluteInput, hostTopClearance } = plugin.internals;

  assert.equal(promptBody('---\nname: agency-x\ndescription: y\n---\n\n# Role\nBody.\n'), '# Role\nBody.');
  assert.equal(promptBody('---\r\nname: agency-x\r\n---\r\n\r\n# Role\r\nBody.\r\n'), '# Role\r\nBody.');
  assert.equal(promptBody('# No frontmatter\n\nText.'), '# No frontmatter\n\nText.');
  assert.equal(promptBody(''), '');
  assert.equal(promptBody(null), '');

  assert.equal(isAbsoluteInput('C:\\work\\project'), true);
  assert.equal(isAbsoluteInput('C:/work/project'), true);
  assert.equal(isAbsoluteInput('  D:\\x  '), true);
  assert.equal(isAbsoluteInput('/home/me/project'), true);
  assert.equal(isAbsoluteInput('\\\\server\\share\\project'), true);
  for (const bad of ['', '   ', 'relative\\project', 'project', 'C:relative', '\\\\server', null, undefined, 42]) {
    assert.equal(isAbsoluteInput(bad), false, 'expected not absolute: ' + String(bad));
  }

  assert.equal(hostTopClearance(), 0, 'no document means no clearance');
  sandbox.document = { documentElement: { getAttribute: (name) => (name === 'data-platform' ? 'darwin' : null) } };
  assert.equal(hostTopClearance(), 'var(--dsh-frame-top-clearance, 48px)');
  sandbox.document = { documentElement: { getAttribute: (name) => (name === 'data-platform' ? 'win32' : null) } };
  assert.equal(hostTopClearance(), 0);
});

test('client styles use host theme tokens and include responsive rules', () => {
  assert.ok(source.includes('var(--dsw-alias-bg-base)'));
  assert.ok(source.includes('var(--dsw-alias-label-primary)'));
  assert.ok(source.includes('var(--dsw-alias-brand-primary)'));
  assert.ok(source.includes('@media (max-width: 720px)'));
  assert.ok(source.includes('@media (max-width: 420px)'));
  assert.ok(source.includes('prefers-reduced-motion'));
  assert.ok(source.includes('aria-modal'));
  assert.ok(source.includes('role: \'switch\'') || source.includes('role: "switch"'));
  assert.ok(source.includes('Escape'));
  assert.ok(source.includes('localStorage'));
});

test('search uses word boundaries, rejects old false positives, and ranks roles', () => {
  const { plugin } = loadClient();
  const library = require('../data/library.json');
  const divisions = new Map(require('../data/divisions.json').map((d) => [d.id, d]));
  const score = plugin.internals.searchScore;
  const hits = (token) => library.skills
    .map((s) => ({ slug: s.slug, score: score(s, [token], divisions) }))
    .filter((h) => h.score >= 0)
    .sort((a, b) => b.score - a.score);

  const ai = hits('ai');
  for (const falsePositive of ['agency-geographer', 'agency-historian', 'agency-statistician']) {
    assert.equal(ai.some((h) => h.slug === falsePositive), false, falsePositive + ' should not match AI');
  }
  assert.equal(ai[0].slug, 'agency-ai-engineer', 'exact AI role should rank first');
  const react = hits('react');
  assert.equal(react[0].slug, 'agency-frontend-developer', 'exact title/slug/alias match ranks first');
  assert.ok(react.some((h) => h.slug === 'threejs-scene-setup'), 'explicit React mention in a description is still a hit');
  assert.ok(react.findIndex((h) => h.slug === 'agency-frontend-developer') < react.findIndex((h) => h.slug === 'threejs-scene-setup'));
  assert.ok(score(library.skills.find((s) => s.slug === 'agency-ui-designer'), ['界面'], divisions) >= 0);
  assert.equal(score(library.skills.find((s) => s.slug === 'agency-frontend-developer'), ['react', '不存在'], divisions), -1);
});

test('search covers GameDev names, Chinese aliases and source labels', () => {
  const { plugin } = loadClient();
  const library = require('../data/library.json');
  const divisions = new Map(require('../data/divisions.json').map((d) => [d.id, d]));
  const score = plugin.internals.searchScore;
  const skill = (slug) => library.skills.find((s) => s.slug === slug);
  assert.ok(score(skill('godot-gdscript'), ['godot'], divisions) >= 0);
  assert.ok(score(skill('godot-gdscript'), ['gdscript'], divisions) >= 0);
  assert.ok(score(skill('save-systems'), ['存档'], divisions) >= 0);
  assert.ok(score(skill('game-loop'), ['做游戏'], divisions) >= 0);
  assert.ok(score(skill('router'), ['游戏开发'], divisions) >= 0);
  assert.ok(score(skill('godot-gdscript'), ['不存在'], divisions) === -1);
  assert.equal(library.skills.filter((s) => s.source === 'gamedev').length, 83);
});

test('client exposes source and companion-file metadata in the UI source', () => {
  assert.ok(source.includes('sourceFilter'));
  assert.ok(source.includes('as-source-filters'));
  assert.ok(source.includes('sourceLabel'));
  assert.ok(source.includes('companionCount'));
  assert.ok(source.includes('references、scripts、assets'));
  assert.ok(source.includes('Agency Agents 与 GameDev Skills'));
});

test('manual project override is session-scoped and UI includes accessibility safeguards', () => {
  assert.equal(source.includes('localStorage.setItem'), false);
  assert.equal(source.includes('localStorage.removeItem'), false);
  assert.ok(source.includes("document.addEventListener('keydown', onKeyDown, true)"));
  assert.ok(source.includes('focusin'));
  assert.ok(source.includes('as-project-needed'));
  assert.ok(source.includes('aria-disabled'));
  assert.ok(source.includes('truncatedFiles'));
  assert.ok(source.includes('truncatedDepth'));
  assert.ok(source.includes('as-auto-status'));
  assert.ok(source.includes('aria-live'));
});
