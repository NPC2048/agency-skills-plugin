'use strict';

/**
 * Host half of @local/dsh-agency-skills.
 *
 * - Same-origin JSON API under /agency-api (the client panel uses fetch()).
 * - Auto-installs matching skills once for a project when a root session is created.
 * - No build step and no imports from DSH internals; Node built-ins only.
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const core = require('./core');

const PREFIX = '/agency-api';
const NAME = '@local/dsh-agency-skills';
const MAX_BODY_BYTES = 64 * 1024;
const MAX_SLUGS_PER_REQUEST = 64;

function logWarn(ctx, message) {
  try {
    const logger = ctx && ctx.logger;
    if (logger && typeof logger.warn === 'function') logger.warn(message);
    else if (typeof logger === 'function') logger(message);
  } catch { /* logging must never break a request */ }
}

function logInfo(ctx, message) {
  try {
    const logger = ctx && ctx.logger;
    if (logger && typeof logger.info === 'function') logger.info(message);
  } catch { /* ignore */ }
}

function httpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function readJsonFile(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function loadLibrary() {
  const dataDir = path.join(__dirname, '..', 'data');
  const library = readJsonFile(path.join(dataDir, 'library.json'));
  const divisions = readJsonFile(path.join(dataDir, 'divisions.json'));
  if (!library || !Array.isArray(library.skills)) throw new Error('内置技能库数据损坏');
  return { library, divisions };
}

function defaultStateFile() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
  return path.join(home, 'agency-skills', 'state.json');
}

function sendJson(res, status, payload, extraHeaders) {
  if (res.writableEnded) return;
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...(extraHeaders || {}),
  });
  res.end(body);
}

async function readJsonBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > MAX_BODY_BYTES) throw httpError(413, 'BODY_TOO_LARGE', '请求体过大');
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  let parsed;
  try { parsed = JSON.parse(raw); } catch { throw httpError(400, 'BAD_JSON', '请求体不是合法的 JSON'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw httpError(400, 'BAD_BODY', '请求体必须是 JSON 对象');
  return parsed;
}

/** Reject cross-site simple POSTs; same-origin fetch from the panel always carries the custom header. */
function assertTrustedPost(req) {
  if (req.headers['x-agency-skills'] !== '1') throw httpError(403, 'MISSING_CLIENT_HEADER', '缺少 x-agency-skills 请求头');
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('application/json')) throw httpError(415, 'BAD_CONTENT_TYPE', 'Content-Type 必须是 application/json');
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin && origin !== 'null' && host) {
    let originHost = null;
    try { originHost = new URL(origin).host; } catch { /* invalid origin -> reject */ }
    if (originHost !== host) throw httpError(403, 'BAD_ORIGIN', '不接受跨站请求');
  }
}

function requireProjectDir(value) {
  if (!core.isAbsolutePath(value)) throw httpError(400, 'BAD_PROJECT_PATH', '项目路径必须是绝对路径');
  let resolved;
  try { resolved = core.resolveProjectPath(value); } catch (err) { throw httpError(400, 'BAD_PROJECT_PATH', err.message); }
  try { core.assertDirectory(resolved); } catch (err) { throw httpError(404, 'PROJECT_NOT_FOUND', err.message); }
  return resolved;
}

function compactSkill(skill, sourceMap) {
  const sourceId = skill.source || (String(skill.slug).startsWith('agency-') ? 'agency' : 'gamedev');
  const source = sourceMap && sourceMap.get(sourceId);
  return {
    slug: skill.slug, key: skill.key, name: skill.name, description: skill.description,
    division: skill.division, emoji: skill.emoji, vibe: skill.vibe, aliases: skill.aliases || [],
    source: sourceId, sourceLabel: source ? (source.labelZh || source.label || source.name) : sourceId,
    companionCount: Array.isArray(skill.companions) ? skill.companions.length : 0,
  };
}

/** The detail endpoint only needs the prompt text; companion bodies stay out of the response. */
function publicSkill(skill) {
  const { companions, ...rest } = skill;
  return { ...rest, files: (companions || []).map((file) => file.path) };
}

/**
 * Resolve the project a panel should show by default: the latest root session's
 * committed working directory, or the most recently seen new project.
 */
function resolveActiveCwd(ctx, hint) {
  if (hint) return hint;
  let sessions = [];
  try {
    const service = typeof ctx.get === 'function' ? ctx.get('sessions') : ctx.sessions;
    if (service && typeof service.list === 'function') sessions = service.list() || [];
  } catch { /* sessions is optional for this panel */ }
  let wd = null;
  try { wd = typeof ctx.get === 'function' ? ctx.get('workingDirectory') : null; } catch { /* ignore */ }
  for (let i = sessions.length - 1; i >= 0; i -= 1) {
    const session = sessions[i];
    const header = session && session.header;
    if (!header || header.origin || header.parentSession) continue;
    let cwd = null;
    try { if (wd && typeof wd.get === 'function') cwd = wd.get(session); } catch { /* fall back to header */ }
    if (!cwd && typeof header.cwd === 'string') cwd = header.cwd;
    if (typeof cwd === 'string' && cwd && core.isAbsolutePath(cwd)) {
      try { if (fs.statSync(cwd).isDirectory()) return cwd; } catch { /* skip vanished project */ }
    }
  }
  return null;
}

exports.name = 'agency-skills';
exports.inject = ['webServer'];

exports.apply = function apply(ctx) {
  const { library, divisions } = loadLibrary();
  const index = core.libraryIndex(library);
  if (index.size !== library.skills.length) throw new Error('内置技能库存在重复 slug');
  const stateFile = defaultStateFile();
  let state = core.loadState(stateFile);
  let lastAutoCwd = null;
  const timers = new Set();

  const sourceMap = new Map((library.sources || []).map((source) => [source.id, source]));
  const meta = library.skills.map((skill) => compactSkill(skill, sourceMap));
  const divisionCounts = divisions.map((d) => ({ ...d }));

  function scheduleAuto(cwd) {
    // Never throw from session/created: the event is synchronous and an exception vetoes creation.
    const timer = setTimeout(() => {
      timers.delete(timer);
      runAuto(cwd).catch((err) => logWarn(ctx, '[agency-skills] 自动安装失败: ' + ((err && err.message) || err)));
    }, 60);
    if (typeof timer.unref === 'function') timer.unref();
    timers.add(timer);
  }

  async function runAuto(cwd) {
    if (!state.settings.autoInstall) return;
    const root = path.resolve(cwd);
    const key = core.projectKey(root);
    if (state.projects[key] && state.projects[key].initialized) return;
    // Work on a clone so a failed save never leaves a half-mutated in-memory state.
    const draft = core.normalizeState(state);
    const result = core.prepareProjectOnce({ projectDir: root, state: draft, libraryIndex: index });
    if (!result || !result.ran) return;
    // Persist the clone before publishing it. If the write fails the live state is
    // unchanged, so a later session creation can safely retry the same project.
    core.saveState(stateFile, draft);
    state = draft;
    if ((result.installed || []).length || (result.errors || []).length) {
      logInfo(ctx, '[agency-skills] ' + root + ' → auto installed: ' + (result.installed || []).join(', ') + (result.errors && result.errors.length ? ' | errors: ' + JSON.stringify(result.errors) : ''));
    }
  }

  async function projectPayload(cwd) {
    if (!cwd) return { project: null, settings: state.settings, total: library.count, maxAuto: core.MAX_AUTO };
    const root = requireProjectDir(cwd);
    const project = core.inspectProject(root, state, library);
    // Cross-check with the live DSH skill catalog when it is available. This is informational:
    // the filesystem is still the source of truth for what this panel manages.
    try {
      const skills = typeof ctx.get === 'function' ? ctx.get('skills') : ctx.skills;
      if (skills && typeof skills.list === 'function') {
        const list = await skills.list({ cwd: root });
        if (Array.isArray(list)) {
          const names = new Set(list.map((s) => s && s.name));
          project.detected = project.installed.filter((slug) => names.has(slug));
        }
      }
    } catch (err) {
      logWarn(ctx, '[agency-skills] 技能目录核对不可用: ' + ((err && err.message) || err));
    }
    return { project, settings: state.settings, total: library.count, maxAuto: core.MAX_AUTO };
  }

  async function handle(req, res) {
    const method = String(req.method || 'GET').toUpperCase();
    let url;
    try { url = new URL(req.url || '/', 'http://localhost'); } catch { throw httpError(400, 'BAD_URL', '无效的请求地址'); }
    const pathname = url.pathname;
    let sub = pathname.startsWith(PREFIX) ? pathname.slice(PREFIX.length) : pathname;
    if (sub.length > 1 && sub.endsWith('/')) sub = sub.slice(0, -1);
    if (sub === '') sub = '/';

    if (method === 'GET' && sub === '/health') {
      sendJson(res, 200, { ok: true, name: NAME, count: library.count, stateFile });
      return;
    }

    if (method === 'GET' && sub === '/library') {
      sendJson(res, 200, {
        ok: true, total: library.count, sourceCommit: library.sourceCommit || '',
        sources: library.sources || [], divisions: divisionCounts, skills: meta, maxAuto: core.MAX_AUTO,
      });
      return;
    }

    if (method === 'GET' && sub === '/state') {
      const hint = url.searchParams.get('cwd') || null;
      if (hint && !core.isAbsolutePath(hint)) throw httpError(400, 'BAD_PROJECT_PATH', '项目路径必须是绝对路径');
      const cwd = hint || resolveActiveCwd(ctx, null) || lastAutoCwd;
      const payload = await projectPayload(cwd);
      sendJson(res, 200, { ok: true, ...payload });
      return;
    }

    if (method === 'GET' && sub === '/skill') {
      const slug = url.searchParams.get('slug') || '';
      const skill = index.get(slug);
      if (!skill) throw httpError(404, 'UNKNOWN_SKILL', '技能库中没有这个角色：' + slug);
      sendJson(res, 200, { ok: true, skill: publicSkill(skill) });
      return;
    }

    if (sub === '/install' || sub === '/uninstall' || sub === '/settings') {
      if (method !== 'POST') {
        sendJson(res, 405, { ok: false, error: { code: 'METHOD_NOT_ALLOWED', message: '只支持 POST' } }, { allow: 'POST' });
        return;
      }
      assertTrustedPost(req);
      const body = await readJsonBody(req);

      if (sub === '/settings') {
        let next;
        try { next = core.updateSettings(state, body); } catch (err) { throw httpError(400, 'BAD_SETTINGS', err.message); }
        core.saveState(stateFile, next);
        state = next;
        sendJson(res, 200, { ok: true, settings: next.settings, maxAuto: core.MAX_AUTO });
        return;
      }

      const root = requireProjectDir(body.cwd);
      if (sub === '/install') {
        const slugs = Array.isArray(body.slugs) ? body.slugs : [body.slug];
        if (!slugs.length || slugs.length > MAX_SLUGS_PER_REQUEST) throw httpError(400, 'BAD_SLUGS', '一次需要安装 1–' + MAX_SLUGS_PER_REQUEST + ' 个技能');
        for (const slug of slugs) {
          if (!core.isSafeSlug(slug)) throw httpError(400, 'BAD_SLUG', '无效的 skill slug');
          if (!index.has(slug)) throw httpError(404, 'UNKNOWN_SKILL', '技能库中没有这个角色：' + slug);
        }
        const results = [];
        for (const slug of slugs) {
          try {
            results.push(core.installSkill(root, index.get(slug)));
          } catch (err) {
            results.push({ slug, status: 'error', message: String((err && err.message) || err) });
          }
        }
        const payload = await projectPayload(root);
        sendJson(res, 200, { ok: true, results, ...payload });
        return;
      }
      // /uninstall
      const slug = body.slug;
      if (!core.isSafeSlug(slug)) throw httpError(400, 'BAD_SLUG', '无效的 skill slug');
      const managedSkill = index.get(slug);
      if (!managedSkill) throw httpError(404, 'UNKNOWN_SKILL', '技能库中没有这个角色：' + slug);
      const result = core.uninstallSkill(root, managedSkill);
      const payload = await projectPayload(root);
      sendJson(res, 200, { ok: true, result, ...payload });
      return;
    }

    throw httpError(404, 'NOT_FOUND', '未知的接口：' + sub);
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: PREFIX,
    handler: async (req, res) => {
      try {
        await handle(req, res);
      } catch (err) {
        const status = Number.isInteger(err && err.status) ? err.status : 500;
        const code = (err && err.code) || 'INTERNAL_ERROR';
        if (status >= 500) logWarn(ctx, '[agency-skills] ' + ((err && err.stack) || err));
        if (!res.headersSent) {
          sendJson(res, status, { ok: false, error: { code, message: String((err && err.message) || '服务器内部错误') } });
        } else {
          try { res.end(); } catch { /* ignore */ }
        }
      }
    },
  }), 'agency-skills API');

  ctx.effect(() => ctx.on('session/created', (session) => {
    try {
      const header = session && session.header;
      if (!header || header.origin || header.parentSession) return;
      let cwd = typeof header.cwd === 'string' ? header.cwd : null;
      try {
        const wd = typeof ctx.get === 'function' ? ctx.get('workingDirectory') : null;
        if (wd && typeof wd.get === 'function') {
          const committed = wd.get(session);
          if (typeof committed === 'string' && committed) cwd = committed;
        }
      } catch { /* use header.cwd */ }
      if (!cwd || !core.isAbsolutePath(cwd)) return;
      lastAutoCwd = cwd;
      scheduleAuto(cwd);
    } catch (err) {
      logWarn(ctx, '[agency-skills] session/created 处理失败: ' + ((err && err.message) || err));
    }
  }), 'agency-skills auto install');

  ctx.effect(() => () => {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  }, 'agency-skills timers');

  // Existing installation: initialize the current root session's project once as well,
  // so enabling the plugin has an immediate effect in the open workspace. Old projects
  // that are not the active session are left alone.
  try {
    const active = resolveActiveCwd(ctx, null);
    if (active) scheduleAuto(active);
  } catch { /* non-fatal */ }
};

// Exported for direct Node tests (not used by DSH).
exports.__test = { sendJson, readJsonBody, assertTrustedPost, requireProjectDir, resolveActiveCwd, loadLibrary };
