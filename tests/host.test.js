'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const host = require('../lib/index');
const core = require('../lib/core');

const DATA_DIR = path.join(__dirname, '..', 'data');
const library = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'library.json'), 'utf8'));
const index = core.libraryIndex(library);

function tempProject(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agency-skills-host-'));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return root;
}

const REACT_FILES = {
  'package.json': JSON.stringify({ name: 'host-react-fixture', dependencies: { react: '^18.2.0', 'react-dom': '^18.2.0' } }),
  'src/App.jsx': 'export function App() { return <main>hello</main>; }\n',
};

function makeCtx(options = {}) {
  const sessions = options.sessions || [];
  const routes = [];
  const listeners = new Map();
  const disposers = [];
  const ctx = {
    logger: { info() {}, warn() {}, error() {} },
    webServer: {
      register(route) {
        routes.push(route);
        return () => {
          const i = routes.indexOf(route);
          if (i >= 0) routes.splice(i, 1);
        };
      },
    },
    effect(fn) {
      const dispose = fn();
      if (typeof dispose === 'function') disposers.push(dispose);
      return dispose;
    },
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(fn);
      return () => {
        const list = listeners.get(event) || [];
        const i = list.indexOf(fn);
        if (i >= 0) list.splice(i, 1);
      };
    },
    get(name) {
      if (name === 'sessions') return { list: () => sessions };
      if (name === 'workingDirectory') return { get: (session) => session && session.header && session.header.cwd };
      if (name === 'skills') return { list: async ({ cwd }) => core.listInstalled(cwd).map((slug) => ({ name: slug })) };
      return undefined;
    },
  };
  return {
    ctx,
    routes,
    emit(event, ...args) {
      if (event === 'session/created' && args[0] && args[0].header && !sessions.includes(args[0])) sessions.push(args[0]);
      const results = [];
      for (const fn of [...(listeners.get(event) || [])]) results.push(fn(...args));
      return results;
    },
    dispose() {
      for (const dispose of disposers.reverse()) dispose();
    },
    session(cwd, extra = {}) {
      return { header: { cwd, id: 'session-' + Math.random().toString(36).slice(2), createdAt: Date.now(), ...extra } };
    },
  };
}

async function startServer(ctxHarness) {
  const route = ctxHarness.routes.find((r) => r.path === '/agency-api');
  assert.ok(route, 'host must register the /agency-api route');
  const server = http.createServer((req, res) => route.handler(req, res));
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const base = 'http://127.0.0.1:' + address.port;
  async function request(pathname, options = {}) {
    const headers = { accept: 'application/json', ...(options.headers || {}) };
    let body;
    if (options.body !== undefined) {
      body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
      const hasContentType = Object.keys(headers).some((key) => key.toLowerCase() === 'content-type');
      if (!hasContentType) headers['content-type'] = 'application/json';
    }
    const res = await fetch(base + pathname, { method: options.method || (body !== undefined ? 'POST' : 'GET'), headers, body });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* keep raw text for assertions */ }
    return { status: res.status, headers: res.headers, data, text };
  }
  async function close() {
    await new Promise((resolve) => server.close(resolve));
  }
  return { server, base, request, close };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function makeSession(cwd, extra = {}) {
  return { header: { cwd, id: 'session-' + Math.random().toString(36).slice(2), createdAt: Date.now(), ...extra } };
}

async function waitFor(predicate, timeoutMs = 3000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return true;
    await sleep(20);
  }
  return predicate();
}

async function withHome(home, fn) {
  const previous = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  try {
    return await fn();
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
  }
}

test('HTTP API: library, project state, install/uninstall safety, settings and errors', async () => {
  const baseDir = tempProject();
  const home = path.join(baseDir, 'home');
  const project = tempProject(REACT_FILES);
  const harness = makeCtx();
  await withHome(home, async () => {
    host.apply(harness.ctx);
    const srv = await startServer(harness);
    try {
      let r = await srv.request('/agency-api/health');
      assert.equal(r.status, 200);
      assert.equal(r.data.ok, true);
      assert.equal(r.data.name, '@local/dsh-agency-skills');
      assert.equal(r.data.count, 366);
      assert.equal(r.data.stateFile, path.join(home, 'agency-skills', 'state.json'));
      assert.equal(r.headers.get('cache-control'), 'no-store');
      assert.equal(r.headers.get('x-content-type-options'), 'nosniff');

      r = await srv.request('/agency-api/library');
      assert.equal(r.status, 200);
      assert.equal(r.data.total, 366);
      assert.equal(r.data.skills.length, 366);
      assert.equal(r.data.divisions.length, 26);
      assert.deepEqual(r.data.sources.map((s) => [s.id, s.count]), [['agency', 283], ['gamedev', 83]]);
      assert.equal(r.data.maxAuto, 3);
      assert.equal('content' in r.data.skills[0], false, 'library listing must stay compact');
      const gdMeta = r.data.skills.find((s) => s.slug === 'godot-gdscript');
      assert.equal(gdMeta.source, 'gamedev');
      assert.equal(gdMeta.sourceLabel, 'GameDev 技能');
      assert.ok(gdMeta.companionCount > 0);

      r = await srv.request('/agency-api/skill?slug=agency-code-reviewer');
      assert.equal(r.status, 200);
      assert.equal(r.data.skill.slug, 'agency-code-reviewer');
      assert.match(r.data.skill.content, /^---\nname:/);
      assert.ok(r.data.skill.content.length > 1000);
      assert.deepEqual(r.data.skill.files, []);
      assert.equal('companions' in r.data.skill, false, 'detail must not resend companion file bodies');
      r = await srv.request('/agency-api/skill?slug=godot-gdscript');
      assert.equal(r.status, 200);
      assert.equal(r.data.skill.slug, 'godot-gdscript');
      assert.equal(r.data.skill.source, 'gamedev');
      assert.ok(r.data.skill.files.includes('references/annotations-and-typing.md'));
      assert.equal('companions' in r.data.skill, false);
      r = await srv.request('/agency-api/skill?slug=agency-not-real');
      assert.equal(r.status, 404);
      assert.equal(r.data.error.code, 'UNKNOWN_SKILL');
      r = await srv.request('/agency-api/skill?slug=../library.json');
      assert.equal(r.status, 404);

      // No live sessions and no hint -> no project, but settings and library totals still load.
      r = await srv.request('/agency-api/state');
      assert.equal(r.status, 200);
      assert.equal(r.data.project, null);
      assert.deepEqual(r.data.settings, { autoInstall: true, autoMax: 2 });
      assert.equal(r.data.total, 366);

      r = await srv.request('/agency-api/state?cwd=relative/path');
      assert.equal(r.status, 400);
      assert.equal(r.data.error.code, 'BAD_PROJECT_PATH');
      r = await srv.request('/agency-api/state?cwd=' + encodeURIComponent(path.join(baseDir, 'missing')));
      assert.equal(r.status, 404);
      assert.equal(r.data.error.code, 'PROJECT_NOT_FOUND');

      r = await srv.request('/agency-api/state?cwd=' + encodeURIComponent(project));
      assert.equal(r.status, 200);
      assert.equal(r.data.project.path, path.resolve(project));
      assert.equal(r.data.project.name, path.basename(project));
      assert.deepEqual(r.data.project.installed, []);
      assert.equal(r.data.project.recommendations[0].slug, 'agency-frontend-developer');
      assert.deepEqual(r.data.project.detected, []);

      // POST guard: custom header, JSON content type, same-origin.
      r = await srv.request('/agency-api/install', { body: { cwd: project, slug: 'agency-code-reviewer' } });
      // no custom header was supplied above -> rejected before touching the project
      assert.equal(r.status, 403);
      assert.equal(r.data.error.code, 'MISSING_CLIENT_HEADER');
      r = await srv.request('/agency-api/install', { body: { cwd: project, slug: 'agency-code-reviewer' }, headers: { 'x-agency-skills': '1', origin: 'http://evil.example' } });
      assert.equal(r.status, 403);
      assert.equal(r.data.error.code, 'BAD_ORIGIN');
      r = await srv.request('/agency-api/install', { body: JSON.stringify({ cwd: project, slug: 'agency-code-reviewer' }), headers: { 'x-agency-skills': '1', 'content-type': 'text/plain' } });
      assert.equal(r.status, 415);
      assert.equal(r.data.error.code, 'BAD_CONTENT_TYPE');
      r = await srv.request('/agency-api/install', { body: '{broken', headers: { 'x-agency-skills': '1' } });
      assert.equal(r.status, 400);
      assert.equal(r.data.error.code, 'BAD_JSON');
      r = await srv.request('/agency-api/install');
      assert.equal(r.status, 405);
      assert.equal(r.headers.get('allow'), 'POST');
      assert.equal(r.data.error.code, 'METHOD_NOT_ALLOWED');
      assert.equal(core.listInstalled(project).length, 0, 'rejected requests must not install anything');

      const post = (pathname, body, extraHeaders = {}) => srv.request(pathname, { body, headers: { 'x-agency-skills': '1', ...extraHeaders } });

      // install one
      r = await post('/agency-api/install', { cwd: project, slug: 'agency-code-reviewer' });
      assert.equal(r.status, 200);
      assert.equal(r.data.results[0].status, 'installed');
      assert.equal(r.data.results[0].path, core.skillFile(project, 'agency-code-reviewer'));
      assert.deepEqual(r.data.project.installed, ['agency-code-reviewer']);
      assert.deepEqual(r.data.project.detected, ['agency-code-reviewer']);
      assert.equal(r.data.project.installedCount, 1);
      assert.equal(r.data.settings.autoInstall, true);
      const installedPath = core.skillFile(project, 'agency-code-reviewer');
      assert.equal(fs.readFileSync(installedPath, 'utf8'), index.get('agency-code-reviewer').content);

      // idempotent install
      r = await post('/agency-api/install', { cwd: project, slug: 'agency-code-reviewer' });
      assert.equal(r.data.results[0].status, 'unchanged');

      // existing different file is never overwritten
      fs.writeFileSync(installedPath, '---\nname: agency-code-reviewer\n---\nmy handwritten version\n', 'utf8');
      r = await post('/agency-api/install', { cwd: project, slug: 'agency-code-reviewer' });
      assert.equal(r.status, 200);
      assert.equal(r.data.results[0].status, 'exists');
      assert.match(fs.readFileSync(installedPath, 'utf8'), /my handwritten version/);
      r = await post('/agency-api/uninstall', { cwd: project, slug: 'agency-code-reviewer' });
      assert.equal(r.status, 409);
      assert.equal(r.data.error.code, 'SKILL_REFUSED');
      assert.match(fs.readFileSync(installedPath, 'utf8'), /my handwritten version/, 'a modified file is never deleted');

      // batch validation is all-or-nothing before any write
      r = await post('/agency-api/install', { cwd: project, slugs: ['agency-frontend-developer', 'agency-not-real'] });
      assert.equal(r.status, 404);
      assert.equal(r.data.error.code, 'UNKNOWN_SKILL');
      assert.equal(fs.existsSync(core.skillFile(project, 'agency-frontend-developer')), false);
      r = await post('/agency-api/install', { cwd: project, slugs: [] });
      assert.equal(r.status, 400);
      assert.equal(r.data.error.code, 'BAD_SLUGS');
      r = await post('/agency-api/install', { cwd: project, slug: '../outside' });
      assert.equal(r.status, 400);
      assert.equal(r.data.error.code, 'BAD_SLUG');

      // batch success
      r = await post('/agency-api/install', { cwd: project, slugs: ['agency-frontend-developer', 'agency-ai-engineer'] });
      assert.equal(r.status, 200);
      assert.deepEqual(r.data.results.map((x) => x.status), ['installed', 'installed']);
      assert.deepEqual(r.data.project.installed, ['agency-ai-engineer', 'agency-code-reviewer', 'agency-frontend-developer']);

      // state reflects filesystem, not just state.json
      r = await srv.request('/agency-api/state?cwd=' + encodeURIComponent(project));
      assert.equal(r.data.project.installedCount, 3);
      assert.deepEqual(r.data.project.installed, ['agency-ai-engineer', 'agency-code-reviewer', 'agency-frontend-developer']);

      // settings
      r = await post('/agency-api/settings', { autoInstall: false, autoMax: 3 });
      assert.equal(r.status, 200);
      assert.deepEqual(r.data.settings, { autoInstall: false, autoMax: 3 });
      r = await post('/agency-api/settings', { autoMax: 9 });
      assert.equal(r.status, 400);
      assert.equal(r.data.error.code, 'BAD_SETTINGS');
      r = await srv.request('/agency-api/state?cwd=' + encodeURIComponent(project));
      assert.deepEqual(r.data.settings, { autoInstall: false, autoMax: 3 });
      const persisted = JSON.parse(fs.readFileSync(path.join(home, 'agency-skills', 'state.json'), 'utf8'));
      assert.deepEqual(persisted.settings, { autoInstall: false, autoMax: 3 });

      // Skills outside the bundled library are rejected even when they use the agency- prefix.
      const ownSkill = path.join(project, '.dsh', 'skills', 'agency-user-own-role', 'SKILL.md');
      fs.mkdirSync(path.dirname(ownSkill), { recursive: true });
      fs.writeFileSync(ownSkill, 'my own prompt\n', 'utf8');
      r = await post('/agency-api/uninstall', { cwd: project, slug: 'agency-user-own-role' });
      assert.equal(r.status, 404);
      assert.equal(r.data.error.code, 'UNKNOWN_SKILL');
      assert.equal(fs.readFileSync(ownSkill, 'utf8'), 'my own prompt\n');

      // uninstall
      // The earlier handwritten edit is intentionally refused above; restore the managed
      // content before exercising the normal uninstall path.
      fs.writeFileSync(installedPath, index.get('agency-code-reviewer').content, 'utf8');
      r = await post('/agency-api/uninstall', { cwd: project, slug: 'agency-code-reviewer' });
      assert.equal(r.status, 200);
      assert.equal(r.data.result.status, 'removed');
      assert.equal(fs.existsSync(installedPath), false);
      assert.deepEqual(r.data.project.installed, ['agency-ai-engineer', 'agency-frontend-developer']);
      r = await post('/agency-api/uninstall', { cwd: project, slug: 'agency-code-reviewer' });
      assert.equal(r.data.result.status, 'missing');
      r = await post('/agency-api/uninstall', { cwd: project, slug: 'bad slug' });
      assert.equal(r.status, 400);
      assert.equal(r.data.error.code, 'BAD_SLUG');
      r = await post('/agency-api/uninstall', { cwd: baseDir, slug: 'agency-code-reviewer' });
      assert.equal(r.data.result.status, 'missing');
      assert.equal(fs.existsSync(path.join(baseDir, '.dsh')), false, 'uninstall of a missing skill must not create directories');

      r = await srv.request('/agency-api/nope');
      assert.equal(r.status, 404);
      assert.equal(r.data.error.code, 'NOT_FOUND');
    } finally {
      await srv.close();
      harness.dispose();
    }
  });
  fs.rmSync(baseDir, { recursive: true, force: true });
  fs.rmSync(project, { recursive: true, force: true });
});

test('auto-install runs once for the open project and for each new root project; subagents are ignored', async () => {
  const baseDir = tempProject();
  const home = path.join(baseDir, 'home');
  const reactProject = tempProject(REACT_FILES);
  const docsProject = tempProject({
    'README.md': '# Docs fixture\n',
    'docs/guide.md': '# Guide\n\nHow to use the fixture.\n',
  });
  const miscProject = tempProject({ 'src/main.js': 'console.log("misc");\n' });
  try {
    await withHome(home, async () => {
      const session1 = makeSession(reactProject, { id: 'session-1' });
      // Create the context with the session already present, like an already-open workspace.
      let live = makeCtx({ sessions: [session1] });
      host.apply(live.ctx);
      try {
        const frontend = core.skillFile(reactProject, 'agency-frontend-developer');
        const onboard = core.skillFile(reactProject, 'agency-codebase-onboarding-engineer');
        assert.equal(await waitFor(() => fs.existsSync(frontend) && fs.existsSync(onboard)), true, 'startup should auto-install the top two roles for the open React project');
        assert.deepEqual(core.listInstalled(reactProject), ['agency-codebase-onboarding-engineer', 'agency-frontend-developer']);
        const stateFile = path.join(home, 'agency-skills', 'state.json');
        const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
        const entry = state.projects[core.projectKey(reactProject)];
        assert.equal(entry.initialized, true);
        assert.deepEqual(entry.autoInstalled, ['agency-frontend-developer', 'agency-codebase-onboarding-engineer']);
        assert.equal(typeof entry.initializedAt, 'number');

        // Editing an auto-installed skill and restarting must not reinstall/overwrite it: initialized is per project.
        fs.writeFileSync(frontend, fs.readFileSync(frontend, 'utf8') + '\n<!-- my note -->\n', 'utf8');
        const edited = fs.readFileSync(frontend, 'utf8');
        live.dispose();
        const restarted = makeCtx({ sessions: [session1] });
        host.apply(restarted.ctx);
        live = restarted;
        await sleep(220);
        assert.equal(fs.readFileSync(frontend, 'utf8'), edited);
        const afterRestart = JSON.parse(fs.readFileSync(stateFile, 'utf8')).projects[core.projectKey(reactProject)];
        assert.equal(afterRestart.initialized, true);
        assert.equal(afterRestart.initializedAt, entry.initializedAt);

        const srv = await startServer(live);
        try {
          const post = (pathname, body) => srv.request(pathname, { body, headers: { 'x-agency-skills': '1' } });
          // A new root session for a different project triggers auto-install for that project only.
          const returned = live.emit('session/created', makeSession(docsProject));
          assert.deepEqual(returned, [undefined], 'session/created listener must return undefined synchronously');
          assert.equal(await waitFor(() => core.listInstalled(docsProject).length > 0), true, 'new root session should auto-install for its project');
          assert.ok(core.listInstalled(docsProject).includes('agency-technical-writer'));
          assert.ok(core.listInstalled(docsProject).length <= 2);
          assert.equal(fs.readFileSync(frontend, 'utf8'), edited, 'other projects must not be touched');

          // Subagent sessions never trigger auto-install.
          live.emit('session/created', { header: { id: 'sub', cwd: miscProject, origin: 'subagent', parentSession: 'parent' } });
          live.emit('session/created', { header: { id: 'child', cwd: miscProject, parentSession: 'parent' } });
          await sleep(180);
          assert.deepEqual(core.listInstalled(miscProject), []);
          let stateNow = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
          assert.equal(stateNow.projects[core.projectKey(miscProject)], undefined);

          // Disabling auto-install stops future projects from being initialized.
          let r = await post('/agency-api/settings', { autoInstall: false });
          assert.equal(r.status, 200);
          assert.equal(r.data.settings.autoInstall, false);
          live.emit('session/created', makeSession(miscProject));
          await sleep(180);
          assert.deepEqual(core.listInstalled(miscProject), []);
          stateNow = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
          assert.equal(stateNow.projects[core.projectKey(miscProject)], undefined);
          assert.equal(stateNow.projects[core.projectKey(reactProject)].initialized, true);
          assert.equal(stateNow.projects[core.projectKey(docsProject)].initialized, true);

          // With no hint the panel follows the latest root session, even when auto-install is disabled.
          r = await srv.request('/agency-api/state');
          assert.equal(r.status, 200);
          assert.equal(r.data.project.path, path.resolve(miscProject));
        } finally {
          await srv.close();
        }
      } finally {
        live.dispose();
      }
    });
  } finally {
    fs.rmSync(baseDir, { recursive: true, force: true });
    fs.rmSync(reactProject, { recursive: true, force: true });
    fs.rmSync(docsProject, { recursive: true, force: true });
    fs.rmSync(miscProject, { recursive: true, force: true });
  }
});

test('HTTP API installs and removes GameDev skills with companion files', async () => {
  const baseDir = tempProject();
  const home = path.join(baseDir, 'home');
  const project = tempProject({ 'README.md': '# Game fixture\n' });
  const skill = index.get('godot-gdscript');
  const dir = path.dirname(core.skillFile(project, skill.slug));
  const refRel = 'references/annotations-and-typing.md';
  const refPath = path.join(dir, ...refRel.split('/'));
  try {
    await withHome(home, async () => {
      const harness = makeCtx();
      host.apply(harness.ctx);
      const srv = await startServer(harness);
      try {
        const post = (pathname, body) => srv.request(pathname, { body, headers: { 'x-agency-skills': '1' } });
        let r = await post('/agency-api/install', { cwd: project, slug: 'godot-gdscript' });
        assert.equal(r.status, 200);
        assert.deepEqual(r.data.results.map((x) => x.status), ['installed']);
        assert.ok(fs.existsSync(refPath));
        for (const companion of skill.companions) {
          assert.equal(fs.readFileSync(path.join(dir, ...companion.path.split('/')), 'utf8'), companion.content);
        }
        assert.deepEqual(r.data.project.installed, ['godot-gdscript']);
        assert.deepEqual(r.data.project.detected, ['godot-gdscript']);

        r = await post('/agency-api/install', { cwd: project, slug: 'godot-gdscript' });
        assert.deepEqual(r.data.results.map((x) => x.status), ['unchanged']);

        const originalRef = fs.readFileSync(refPath, 'utf8');
        fs.appendFileSync(refPath, '\nlocal notes\n', 'utf8');
        r = await post('/agency-api/install', { cwd: project, slug: 'godot-gdscript' });
        assert.deepEqual(r.data.results.map((x) => x.status), ['exists']);
        assert.ok(r.data.results[0].conflicts.includes(refRel));
        assert.match(fs.readFileSync(refPath, 'utf8'), /local notes/);
        r = await post('/agency-api/uninstall', { cwd: project, slug: 'godot-gdscript' });
        assert.equal(r.status, 409);
        assert.equal(r.data.error.code, 'SKILL_REFUSED');
        assert.equal(fs.existsSync(core.skillFile(project, 'godot-gdscript')), true);

        fs.writeFileSync(refPath, originalRef, 'utf8');
        r = await post('/agency-api/uninstall', { cwd: project, slug: 'godot-gdscript' });
        assert.equal(r.status, 200);
        assert.equal(r.data.result.status, 'removed');
        assert.equal(fs.existsSync(dir), false);
        assert.deepEqual(r.data.project.installed, []);
      } finally {
        await srv.close();
        harness.dispose();
      }
    });
  } finally {
    fs.rmSync(baseDir, { recursive: true, force: true });
    fs.rmSync(project, { recursive: true, force: true });
  }
});

test('a new Godot project auto-installs the router and engine reference with companions', async () => {
  const baseDir = tempProject();
  const home = path.join(baseDir, 'home');
  const project = tempProject({ 'project.godot': 'config_version=5\n', 'player.gd': 'extends CharacterBody2D\n' });
  try {
    await withHome(home, async () => {
      const harness = makeCtx();
      host.apply(harness.ctx);
      const srv = await startServer(harness);
      try {
        harness.emit('session/created', harness.session(project));
        const stateFile = path.join(home, 'agency-skills', 'state.json');
        assert.equal(await waitFor(() => fs.existsSync(stateFile)), true);
        const stateNow = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
        assert.deepEqual(stateNow.projects[core.projectKey(project)].autoInstalled, ['router', 'godot-gdscript']);
        assert.ok(fs.existsSync(core.skillFile(project, 'router')));
        assert.ok(fs.existsSync(core.skillFile(project, 'godot-gdscript')));
        assert.ok(fs.existsSync(path.join(path.dirname(core.skillFile(project, 'router')), 'references', 'routing-table.md')));
        assert.ok(fs.existsSync(path.join(path.dirname(core.skillFile(project, 'godot-gdscript')), 'references', 'annotations-and-typing.md')));
        const r = await srv.request('/agency-api/state?cwd=' + encodeURIComponent(project));
        assert.equal(r.status, 200);
        assert.deepEqual(r.data.project.installed.slice().sort(), ['godot-gdscript', 'router']);
        assert.deepEqual(r.data.project.recommendations.slice(0, 2).map((x) => x.slug), ['router', 'godot-gdscript']);
      } finally {
        await srv.close();
        harness.dispose();
      }
    });
  } finally {
    fs.rmSync(baseDir, { recursive: true, force: true });
    fs.rmSync(project, { recursive: true, force: true });
  }
});

test('batch install reports partial failures while keeping successful writes', async () => {
  const baseDir = tempProject();
  const home = path.join(baseDir, 'home');
  const project = tempProject(REACT_FILES);
  const blocker = path.join(project, '.dsh', 'skills', 'agency-ai-engineer');
  fs.mkdirSync(path.dirname(blocker), { recursive: true });
  fs.writeFileSync(blocker, 'not a directory\n', 'utf8');
  try {
    await withHome(home, async () => {
      const harness = makeCtx();
      host.apply(harness.ctx);
      const srv = await startServer(harness);
      try {
        const r = await srv.request('/agency-api/install', {
          body: { cwd: project, slugs: ['agency-code-reviewer', 'agency-ai-engineer'] },
          headers: { 'x-agency-skills': '1' },
        });
        assert.equal(r.status, 200);
        assert.equal(r.data.ok, true);
        assert.deepEqual(r.data.results.map((x) => x.status), ['installed', 'error']);
        assert.equal(r.data.results[0].slug, 'agency-code-reviewer');
        assert.equal(r.data.results[1].slug, 'agency-ai-engineer');
        assert.match(r.data.results[1].message, /不是|目录|SKILL_REFUSED/);
        assert.deepEqual(r.data.project.installed, ['agency-code-reviewer']);
        assert.equal(fs.readFileSync(blocker, 'utf8'), 'not a directory\n');
      } finally {
        await srv.close();
        harness.dispose();
      }
    });
  } finally {
    fs.rmSync(baseDir, { recursive: true, force: true });
    fs.rmSync(project, { recursive: true, force: true });
  }
});

test('failed state saves do not publish memory changes and auto-install retries', async () => {
  const baseDir = tempProject();
  const home = path.join(baseDir, 'home');
  const project = tempProject(REACT_FILES);
  const stateFile = path.join(home, 'agency-skills', 'state.json');
  const originalSaveState = core.saveState;
  try {
    await withHome(home, async () => {
      const harness = makeCtx();
      host.apply(harness.ctx);
      const srv = await startServer(harness);
      try {
        // A failed settings save must leave both the live state and disk unchanged.
        core.saveState = function failSave() { throw new Error('simulated disk full'); };
        let r = await srv.request('/agency-api/settings', {
          body: { autoMax: 3 }, headers: { 'x-agency-skills': '1' },
        });
        assert.equal(r.status, 500);
        assert.equal(r.data.error.code, 'INTERNAL_ERROR');
        r = await srv.request('/agency-api/state?cwd=' + encodeURIComponent(project));
        assert.equal(r.status, 200);
        assert.deepEqual(r.data.settings, { autoInstall: true, autoMax: 2 });
        assert.equal(fs.existsSync(stateFile), false);

        // The auto-install writes happen before the failed state save; they must not
        // be published as initialized, and a later root session must retry them.
        harness.emit('session/created', makeSession(project));
        assert.equal(await waitFor(() => core.listInstalled(project).length >= 2), true);
        await sleep(150);
        assert.equal(fs.existsSync(stateFile), false);
        r = await srv.request('/agency-api/state?cwd=' + encodeURIComponent(project));
        assert.equal(r.data.project.initialized, false);
        assert.equal(r.data.project.autoInstalled.length, 0);

        core.saveState = originalSaveState;
        harness.emit('session/created', makeSession(project));
        assert.equal(await waitFor(() => fs.existsSync(stateFile)), true);
        const persisted = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
        const entry = persisted.projects[core.projectKey(project)];
        assert.equal(entry.initialized, true);
        assert.deepEqual(entry.errors, []);
        assert.deepEqual(persisted.settings, { autoInstall: true, autoMax: 2 });
        assert.equal(typeof entry.initializedAt, 'number');
        r = await srv.request('/agency-api/state?cwd=' + encodeURIComponent(project));
        assert.equal(r.data.project.initialized, true);
      } finally {
        core.saveState = originalSaveState;
        await srv.close();
        harness.dispose();
      }
    });
  } finally {
    core.saveState = originalSaveState;
    fs.rmSync(baseDir, { recursive: true, force: true });
    fs.rmSync(project, { recursive: true, force: true });
  }
});
