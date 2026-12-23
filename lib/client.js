/**
 * Browser half of @local/dsh-agency-skills.
 * One sidebar entry「技能库」opens one main panel. No build step: the panel is plain
 * React from the host module table and talks to the same-origin /agency-api route
 * registered by lib/index.js. Styling uses only the host's theme tokens.
 */
(function () {
  'use strict';

  var PLUGIN_ID = '@local/dsh-agency-skills';
  var API_PREFIX = '/agency-api';
  var PANEL_KEY = 'agency-skills';
  var STORAGE_KEY = 'dsh-agency-skills.project';
  var PAGE_SIZE = 24;

  var STYLES = `
.as-root {
  --as-brand: var(--dsw-alias-brand-primary);
  --as-on-brand: var(--dsw-alias-label-primary-inverted, var(--dsw-alias-bg-base));
  --as-success: var(--dsw-alias-state-success-primary);
  --as-error: var(--dsw-alias-state-error-primary);
  --as-warn: var(--dsw-alias-state-warn-primary);
  --as-border: var(--dsw-alias-border-l1);
  --as-border-strong: var(--dsw-alias-border-l2);
  --as-text: var(--dsw-alias-label-primary);
  --as-muted: var(--dsw-alias-label-secondary);
  --as-bg: var(--dsw-alias-bg-base);
  --as-surface: var(--dsw-alias-bg-layer-1);
  --as-surface-2: var(--dsw-alias-bg-layer-2);
  --as-shadow: 0 10px 30px color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--as-text);
  background:
    radial-gradient(1100px 520px at 100% -10%, color-mix(in srgb, var(--as-brand) 12%, transparent), transparent 65%),
    var(--as-bg);
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.as-root, .as-root * { box-sizing: border-box; }
.as-root button, .as-root input { font: inherit; }
.as-root button { -webkit-tap-highlight-color: transparent; }
.as-root :focus-visible { outline: 2px solid var(--as-brand); outline-offset: 2px; }
.as-root ::selection { background: color-mix(in srgb, var(--as-brand) 25%, transparent); }
.as-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--as-border-strong) transparent; }
.as-inner { width: 100%; max-width: 1180px; margin: 0 auto; padding: 0 28px 44px; }

/* Hero */
.as-hero { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; flex-wrap: wrap; padding: 26px 0 18px; }
.as-hero-main { display: flex; align-items: center; gap: 14px; min-width: 0; flex: 1 1 320px; }
.as-logo { width: 46px; height: 46px; flex: none; display: grid; place-items: center; border-radius: 14px; color: var(--as-on-brand); background: linear-gradient(135deg, var(--as-brand), color-mix(in srgb, var(--as-brand) 62%, var(--as-bg))); box-shadow: 0 8px 20px color-mix(in srgb, var(--as-brand) 28%, transparent); }
.as-hero-copy { min-width: 0; }
.as-title-row { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
.as-title { margin: 0; font-size: 24px; line-height: 1.2; font-weight: 700; letter-spacing: -0.02em; }
.as-count-chip { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px; font-size: 11.5px; font-weight: 600; line-height: 1.4; color: var(--as-brand); background: color-mix(in srgb, var(--as-brand) 11%, transparent); border: 1px solid color-mix(in srgb, var(--as-brand) 20%, transparent); white-space: nowrap; }
.as-subtitle { margin: 7px 0 0; color: var(--as-muted); font-size: 13px; line-height: 1.6; max-width: 720px; }
.as-hero-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

/* Shared surfaces, buttons, chips */
.as-surface { background: var(--as-surface); border: 1px solid var(--as-border); border-radius: 16px; box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); }
.as-banner { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; padding: 10px 14px; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--as-error) 40%, var(--as-border)); background: color-mix(in srgb, var(--as-error) 8%, var(--as-surface)); color: var(--as-text); font-size: 13px; }
.as-banner-text { display: flex; align-items: flex-start; gap: 8px; min-width: 0; overflow-wrap: anywhere; }
.as-banner-text svg { color: var(--as-error); flex: none; margin-top: 2px; }

.as-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; padding: 7px 12px; border: 1px solid transparent; border-radius: 9px; font-size: 12.5px; font-weight: 600; line-height: 1.2; white-space: nowrap; cursor: pointer; transition: background-color .15s, border-color .15s, color .15s, opacity .15s; }
.as-btn:disabled { opacity: .55; cursor: default; }
.as-btn[aria-disabled="true"], .as-icon-btn[aria-disabled="true"] { opacity: .55; cursor: default; }
.as-btn-primary { color: var(--as-on-brand); background: var(--as-brand); border-color: var(--as-brand); }
.as-btn-primary:hover:not(:disabled) { background: color-mix(in srgb, var(--as-brand) 86%, var(--as-text)); border-color: color-mix(in srgb, var(--as-brand) 86%, var(--as-text)); }
.as-btn-soft { color: var(--as-brand); background: color-mix(in srgb, var(--as-brand) 10%, transparent); border-color: color-mix(in srgb, var(--as-brand) 20%, transparent); }
.as-btn-soft:hover:not(:disabled) { background: color-mix(in srgb, var(--as-brand) 16%, transparent); }
.as-btn-ghost { color: var(--as-muted); background: transparent; border-color: var(--as-border); }
.as-btn-ghost:hover:not(:disabled) { color: var(--as-text); background: var(--as-surface-2); }
.as-btn-danger { color: var(--as-text); background: color-mix(in srgb, var(--as-error) 9%, transparent); border-color: color-mix(in srgb, var(--as-error) 42%, var(--as-border)); }
.as-btn-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--as-error) 15%, transparent); }
.as-btn-sm { min-height: 32px; padding: 5px 10px; font-size: 12px; border-radius: 8px; }
.as-btn-icon { width: 34px; height: 34px; padding: 0; flex: none; }
.as-icon-btn { display: inline-grid; place-items: center; width: 34px; height: 34px; flex: none; padding: 0; border: 1px solid transparent; border-radius: 8px; color: var(--as-muted); background: transparent; cursor: pointer; transition: background-color .15s, color .15s; }
.as-icon-btn:hover:not(:disabled) { color: var(--as-text); background: color-mix(in srgb, var(--as-error) 11%, transparent); }
.as-icon-btn:disabled { opacity: .55; cursor: default; }
.as-spinner { display: inline-block; flex: none; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: as-spin .8s linear infinite; }
@keyframes as-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .as-spinner { animation-duration: 2.4s; }
  .as-card, .as-btn, .as-icon-btn, .as-switch, .as-switch-knob { transition: none; }
}

.as-tag { display: inline-flex; align-items: center; max-width: 100%; padding: 3px 7px; border: 1px solid var(--as-border); border-radius: 6px; background: var(--as-surface-2); color: var(--as-muted); font-size: 11px; line-height: 1.35; overflow-wrap: anywhere; }
.as-tag-brand { color: var(--as-brand); background: color-mix(in srgb, var(--as-brand) 8%, transparent); border-color: color-mix(in srgb, var(--as-brand) 18%, transparent); font-weight: 600; }
.as-tag-source { color: var(--as-text); background: transparent; border-color: var(--as-border-strong); font-weight: 600; }
.as-companion-note { margin: 8px 0 0; padding: 7px 9px; border: 1px solid var(--as-border); border-radius: 8px; color: var(--as-muted); font-size: 12px; line-height: 1.5; }

/* Project strip */
.as-project { margin-bottom: 12px; overflow: hidden; }
.as-project-main { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 14px 16px; }
.as-project-icon { width: 38px; height: 38px; flex: none; display: grid; place-items: center; border-radius: 11px; color: var(--as-brand); background: color-mix(in srgb, var(--as-brand) 11%, transparent); }
.as-project-info { flex: 1 1 190px; min-width: 0; }
.as-project-label { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; color: var(--as-muted); font-size: 11.5px; font-weight: 600; letter-spacing: .02em; }
.as-mode-chip { display: inline-flex; align-items: center; gap: 4px; font-weight: 500; letter-spacing: 0; color: var(--as-muted); }
.as-project-name { margin: 2px 0 1px; font-size: 15px; font-weight: 650; line-height: 1.4; overflow-wrap: anywhere; }
.as-project-path { color: var(--as-muted); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; line-height: 1.5; overflow-wrap: anywhere; }
.as-project-stats { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.as-stat { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 7px; background: var(--as-surface-2); border: 1px solid var(--as-border); color: var(--as-muted); font-size: 11.5px; white-space: nowrap; }
.as-stat strong { color: var(--as-text); font-weight: 650; }
.as-stat-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--as-muted); flex: none; }
.as-stat-dot.is-on { background: var(--as-success); }
.as-stat-dot.is-rec { background: var(--as-brand); }
.as-signals { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 9px 16px; border-top: 1px solid var(--as-border); background: color-mix(in srgb, var(--as-surface-2) 55%, transparent); }
.as-signals-label { color: var(--as-muted); font-size: 11.5px; margin-right: 1px; }
.as-signal { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--as-border); color: var(--as-muted); font-size: 11px; line-height: 1.5; }
.as-signal-more { color: var(--as-muted); font-size: 11px; }
.as-signal-note { color: var(--as-text); font-size: 11px; margin-left: 2px; }

/* Auto-install settings */
.as-auto { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 13px 16px; margin-bottom: 2px; }
.as-auto-icon { width: 34px; height: 34px; flex: none; display: grid; place-items: center; border-radius: 10px; color: var(--as-brand); background: color-mix(in srgb, var(--as-brand) 9%, transparent); }
.as-auto-text { flex: 1 1 250px; min-width: 0; }
.as-auto-title { font-size: 13.5px; font-weight: 650; line-height: 1.4; }
.as-auto-desc { margin-top: 2px; color: var(--as-muted); font-size: 12px; line-height: 1.55; }
.as-auto-status { margin-top: 7px; padding-top: 7px; border-top: 1px solid var(--as-border); color: var(--as-text); font-size: 12px; line-height: 1.55; overflow-wrap: anywhere; }
.as-auto-status.is-warn { border-top-color: color-mix(in srgb, var(--as-warn) 45%, var(--as-border)); }
.as-auto-controls { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; }
.as-auto-count { display: inline-flex; align-items: center; gap: 7px; color: var(--as-muted); font-size: 12px; }
.as-auto-count.is-disabled { opacity: .55; }
.as-seg { display: inline-flex; padding: 2px; gap: 2px; border: 1px solid var(--as-border); border-radius: 9px; background: var(--as-surface-2); }
.as-seg button { min-width: 30px; min-height: 30px; padding: 2px 8px; border: 0; border-radius: 6px; background: transparent; color: var(--as-muted); font-size: 12px; font-weight: 600; line-height: 1.2; cursor: pointer; }
.as-seg button[aria-pressed="true"] { background: var(--as-surface); color: var(--as-text); box-shadow: 0 1px 3px color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent); }
.as-seg button:disabled { cursor: default; opacity: .6; }
.as-switch { position: relative; width: 40px; height: 24px; flex: none; padding: 0; border: 1px solid var(--as-border); border-radius: 999px; background: var(--as-surface-2); cursor: pointer; transition: background-color .18s, border-color .18s; }
.as-switch[aria-checked="true"] { background: var(--as-brand); border-color: var(--as-brand); }
.as-switch:disabled { opacity: .55; cursor: default; }
.as-switch-knob { position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: var(--as-muted); box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent); transition: transform .18s, background-color .18s; }
.as-switch[aria-checked="true"] .as-switch-knob { transform: translateX(16px); background: var(--as-on-brand); }

/* Sections */
.as-section { margin-top: 24px; }
.as-section-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 10px 16px; flex-wrap: wrap; margin-bottom: 11px; }
.as-section-heading { min-width: 0; flex: 1 1 260px; }
.as-section-title { display: flex; align-items: center; gap: 7px; margin: 0; font-size: 17px; font-weight: 700; line-height: 1.35; letter-spacing: -0.01em; }
.as-section-title svg { color: var(--as-brand); flex: none; }
.as-section-sub { margin: 3px 0 0; color: var(--as-muted); font-size: 12.5px; line-height: 1.55; }
.as-rec-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 310px), 1fr)); gap: 12px; }
.as-rec-grid .as-card { border-color: color-mix(in srgb, var(--as-brand) 22%, var(--as-border)); background: linear-gradient(155deg, color-mix(in srgb, var(--as-brand) 7%, var(--as-surface)), var(--as-surface) 58%); }
.as-reason { display: flex; align-items: flex-start; gap: 5px; margin-top: 9px; color: var(--as-brand); font-size: 11.5px; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; }
.as-reason svg { flex: none; margin-top: 1px; }

/* Library toolbar */
.as-toolbar-wrap { margin-top: 26px; }
.as-toolbar { padding: 0; }
.as-search-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.as-tabs { display: inline-flex; padding: 3px; gap: 2px; border: 1px solid var(--as-border); border-radius: 10px; background: var(--as-surface-2); flex: none; }
.as-tab { display: inline-flex; align-items: center; gap: 5px; min-height: 32px; padding: 4px 11px; border: 0; border-radius: 7px; background: transparent; color: var(--as-muted); font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap; }
.as-tab[aria-pressed="true"] { background: var(--as-surface); color: var(--as-text); box-shadow: 0 1px 3px color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent); }
.as-tab-count { display: inline-grid; place-items: center; min-width: 19px; height: 18px; padding: 0 5px; border-radius: 999px; background: color-mix(in srgb, var(--as-muted) 16%, transparent); color: var(--as-muted); font-size: 10.5px; font-weight: 600; line-height: 1; }
.as-search { position: relative; flex: 1 1 230px; min-width: 0; }
.as-search-icon { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: var(--as-muted); pointer-events: none; }
.as-input { width: 100%; height: 37px; padding: 0 34px 0 34px; border: 1px solid var(--as-border); border-radius: 10px; background: var(--as-surface); color: var(--as-text); font-size: 13px; line-height: 1.4; outline: none; transition: border-color .15s, box-shadow .15s; }
.as-input::placeholder { color: var(--as-muted); opacity: 1; }
.as-input:focus { border-color: var(--as-brand); box-shadow: 0 0 0 3px color-mix(in srgb, var(--as-brand) 14%, transparent); }
.as-input::-webkit-search-cancel-button { display: none; }
.as-search-clear { position: absolute; right: 3px; top: 50%; transform: translateY(-50%); display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 7px; background: transparent; color: var(--as-muted); cursor: pointer; }
.as-search-clear:hover { color: var(--as-text); background: var(--as-surface-2); }
.as-divisions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.as-div-chip { display: inline-flex; align-items: center; gap: 5px; min-height: 32px; padding: 3px 10px; border: 1px solid var(--as-border); border-radius: 999px; background: transparent; color: var(--as-muted); font-size: 11.5px; font-weight: 500; line-height: 1.3; white-space: nowrap; cursor: pointer; transition: background-color .15s, color .15s, border-color .15s; }
.as-div-chip:hover { color: var(--as-text); background: var(--as-surface-2); }
.as-div-chip[aria-pressed="true"] { color: var(--as-brand); border-color: color-mix(in srgb, var(--as-brand) 35%, var(--as-border)); background: color-mix(in srgb, var(--as-brand) 9%, transparent); font-weight: 600; }
.as-div-count { color: inherit; font-size: 10.5px; }
.as-result-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin: 15px 0 9px; color: var(--as-muted); font-size: 12px; }
.as-result-strong { color: var(--as-text); font-weight: 600; }
.as-filter-clear { border: 0; background: transparent; padding: 0; color: var(--as-brand); font-size: 12px; font-weight: 600; cursor: pointer; }
.as-filter-clear:hover { text-decoration: underline; }
.as-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 270px), 1fr)); gap: 12px; align-items: stretch; margin-top: 10px; }
.as-more { display: flex; justify-content: center; margin-top: 16px; }
.as-empty { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 30px 16px; text-align: center; border: 1px dashed var(--as-border-strong); border-radius: 14px; color: var(--as-muted); font-size: 13px; }
.as-empty-icon { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 11px; background: var(--as-surface-2); color: var(--as-muted); }
.as-empty strong { color: var(--as-text); font-size: 13.5px; font-weight: 650; }
.as-empty p { margin: 0; line-height: 1.6; max-width: 380px; }
.as-empty-actions { margin-top: 4px; }

/* Skill cards */
.as-card { display: flex; flex-direction: column; min-width: 0; border: 1px solid var(--as-border); border-radius: 14px; background: var(--as-surface); overflow: hidden; transition: border-color .16s, box-shadow .16s, transform .16s; }
.as-card:hover { border-color: color-mix(in srgb, var(--as-brand) 38%, var(--as-border)); box-shadow: 0 8px 24px color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); transform: translateY(-1px); }
.as-card.is-installed { border-color: color-mix(in srgb, var(--as-success) 32%, var(--as-border)); }
.as-card-body { display: block; width: 100%; flex: 1 1 auto; min-width: 0; padding: 14px 14px 10px; border: 0; border-radius: 0; background: transparent; color: inherit; text-align: left; cursor: pointer; }
.as-card-body:focus-visible { outline-offset: -3px; border-radius: 12px; }
.as-card-top { display: flex; align-items: flex-start; gap: 11px; min-width: 0; }
.as-avatar { display: grid; place-items: center; width: 42px; height: 42px; flex: none; border: 1px solid var(--as-border); border-radius: 12px; background: var(--as-surface-2); font-size: 21px; line-height: 1; }
.as-card-heading { flex: 1 1 auto; min-width: 0; }
.as-card-name { color: var(--as-text); font-size: 14.5px; font-weight: 650; line-height: 1.3; overflow-wrap: anywhere; }
.as-card-slug { margin-top: 3px; color: var(--as-muted); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; line-height: 1.4; overflow-wrap: anywhere; }
.as-check-badge { display: inline-grid; place-items: center; width: 22px; height: 22px; flex: none; border-radius: 50%; color: var(--as-text); background: color-mix(in srgb, var(--as-success) 18%, transparent); }
.as-card-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 10px; }
.as-card-desc { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; margin: 9px 0 0; color: var(--as-muted); font-size: 12.5px; line-height: 1.62; overflow-wrap: anywhere; }
.as-card-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: auto; padding: 9px 14px 11px; border-top: 1px solid var(--as-border); }
.as-card-foot-note { color: var(--as-muted); font-size: 11.5px; line-height: 1.4; }
.as-card.is-installed .as-card-foot-note { color: var(--as-text); }

.as-footnote { margin-top: 28px; padding-top: 14px; border-top: 1px solid var(--as-border); color: var(--as-muted); font-size: 11.5px; line-height: 1.7; overflow-wrap: anywhere; }
.as-footnote strong { color: var(--as-text); font-weight: 600; }

/* Centered loading / fatal error */
.as-center { flex: 1 1 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 32px 20px; color: var(--as-muted); font-size: 13px; text-align: center; }
.as-center-title { color: var(--as-text); font-size: 16px; font-weight: 650; }
.as-center p { margin: 0; max-width: 420px; line-height: 1.65; overflow-wrap: anywhere; }

/* Modal */
.as-overlay { position: fixed; inset: 0; z-index: 1100; display: flex; align-items: center; justify-content: center; padding: 20px; background: color-mix(in srgb, var(--as-bg) 68%, transparent); backdrop-filter: blur(7px); -webkit-backdrop-filter: blur(7px); }
.as-overlay.is-confirm { z-index: 1200; }
.as-modal { display: flex; flex-direction: column; width: min(760px, 100%); max-height: min(88vh, 900px); border: 1px solid var(--as-border-strong); border-radius: 18px; background: var(--as-surface); color: var(--as-text); box-shadow: 0 24px 70px color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent); overflow: hidden; outline: none; }
.as-modal.is-dialog { width: min(450px, 100%); }
.as-modal.is-path { width: min(560px, 100%); }
.as-modal-head { display: flex; align-items: flex-start; gap: 12px; padding: 20px 20px 12px; flex: none; }
.as-modal-avatar { display: grid; place-items: center; width: 48px; height: 48px; flex: none; border: 1px solid var(--as-border); border-radius: 14px; background: var(--as-surface-2); font-size: 25px; line-height: 1; }
.as-modal-heading { flex: 1 1 auto; min-width: 0; }
.as-modal-title { margin: 0; font-size: 19px; font-weight: 700; line-height: 1.3; overflow-wrap: anywhere; }
.as-modal-slug { margin-top: 4px; color: var(--as-muted); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; line-height: 1.4; overflow-wrap: anywhere; }
.as-modal-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
.as-modal-close { flex: none; width: 32px; height: 32px; display: grid; place-items: center; padding: 0; border: 1px solid transparent; border-radius: 9px; background: transparent; color: var(--as-muted); cursor: pointer; }
.as-modal-close:hover { color: var(--as-text); background: var(--as-surface-2); }
.as-modal-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 0 20px 18px; scrollbar-width: thin; scrollbar-color: var(--as-border-strong) transparent; }
.as-detail-desc { margin: 0 0 12px; color: var(--as-muted); font-size: 13px; line-height: 1.65; overflow-wrap: anywhere; }
.as-vibe { margin: 0 0 14px; padding: 9px 12px; border-left: 3px solid var(--as-brand); border-radius: 0 9px 9px 0; background: color-mix(in srgb, var(--as-brand) 7%, transparent); color: var(--as-muted); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
.as-prompt-label { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 7px; color: var(--as-muted); font-size: 11.5px; font-weight: 600; letter-spacing: .02em; }
.as-prompt { margin: 0; padding: 14px 16px; border: 1px solid var(--as-border); border-radius: 12px; background: var(--as-surface-2); color: var(--as-text); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.68; white-space: pre-wrap; overflow-wrap: anywhere; }
.as-modal-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; flex: none; padding: 12px 20px; border-top: 1px solid var(--as-border); background: var(--as-surface); }
.as-modal-foot-note { color: var(--as-muted); font-size: 11.5px; line-height: 1.5; overflow-wrap: anywhere; }
.as-modal-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.as-dialog-body { padding: 10px 20px 18px; color: var(--as-muted); font-size: 13px; line-height: 1.65; overflow-wrap: anywhere; }
.as-dialog-body p { margin: 0 0 8px; }
.as-dialog-body strong { color: var(--as-text); font-weight: 650; }
.as-dialog-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; padding: 12px 20px; border-top: 1px solid var(--as-border); }
.as-form { padding: 0 20px 18px; }
.as-form-label { display: block; margin: 0 0 6px; color: var(--as-muted); font-size: 12px; font-weight: 600; }
.as-form-input { padding: 0 11px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }
.as-form-hint { margin: 7px 0 0; color: var(--as-muted); font-size: 12px; line-height: 1.55; }
.as-form-error { display: flex; align-items: flex-start; gap: 6px; margin: 10px 0 0; color: var(--as-text); font-size: 12.5px; line-height: 1.5; overflow-wrap: anywhere; }
.as-form-error svg { flex: none; margin-top: 2px; color: var(--as-error); }
.as-dialog-spinner { display: flex; align-items: center; gap: 8px; color: var(--as-muted); font-size: 12.5px; padding-top: 12px; }
.as-overline { margin: 0 0 5px; color: var(--as-muted); font-size: 11px; font-weight: 600; letter-spacing: .04em; }

/* Toast */
.as-toast { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%); z-index: 1300; display: flex; align-items: flex-start; gap: 7px; max-width: min(560px, calc(100vw - 28px)); padding: 10px 8px 10px 14px; border: 1px solid var(--as-border-strong); border-radius: 12px; background: var(--as-surface); color: var(--as-text); box-shadow: 0 12px 34px color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent); font-size: 12.5px; line-height: 1.5; overflow-wrap: anywhere; pointer-events: none; }
.as-toast-close { pointer-events: auto; display: inline-grid; place-items: center; width: 28px; height: 28px; flex: none; margin: -3px 0; padding: 0; border: 0; border-radius: 7px; background: transparent; color: var(--as-muted); cursor: pointer; }
.as-toast-close:hover { color: var(--as-text); background: var(--as-surface-2); }
.as-sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.as-toast svg { flex: none; margin-top: 2px; }
.as-toast.is-success svg { color: var(--as-success); }
.as-toast.is-error { border-color: color-mix(in srgb, var(--as-error) 45%, var(--as-border)); }
.as-toast.is-error svg { color: var(--as-error); }
.as-toast.is-warn svg { color: var(--as-warn); }
.as-toast.is-info svg { color: var(--as-brand); }

@media (min-width: 760px) {
  .as-toolbar-wrap { position: sticky; top: 0; z-index: 6; margin-left: -10px; margin-right: -10px; padding: 10px 10px 9px; background: color-mix(in srgb, var(--as-bg) 90%, transparent); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); border-bottom: 1px solid color-mix(in srgb, var(--as-border) 55%, transparent); border-radius: 0 0 14px 14px; }
}
@media (max-width: 720px) {
  .as-inner { padding: 0 14px 34px; }
  .as-hero { padding: 18px 0 14px; gap: 10px; }
  .as-title { font-size: 21px; }
  .as-logo { width: 40px; height: 40px; border-radius: 12px; }
  .as-subtitle { font-size: 12.5px; }
  .as-project-main { padding: 13px 13px; gap: 10px; }
  .as-auto { padding: 12px 13px; }
  .as-signals { padding: 8px 13px; }
  .as-divisions { flex-wrap: nowrap; overflow-x: auto; padding-bottom: 4px; scrollbar-width: thin; scrollbar-color: var(--as-border-strong) transparent; }
  .as-section { margin-top: 20px; }
  .as-toolbar-wrap { margin-top: 20px; }
  .as-overlay { padding: 10px; align-items: flex-start; padding-top: 24px; }
  .as-modal { max-height: calc(100dvh - 48px); border-radius: 16px; }
  .as-modal-head { padding: 16px 16px 10px; }
  .as-modal-body { padding: 0 16px 14px; }
  .as-modal-foot { padding: 11px 16px; }
  .as-form, .as-dialog-body { padding-left: 16px; padding-right: 16px; }
  .as-dialog-actions { padding: 11px 16px; }
  .as-toast { bottom: 18px; }
}
@media (max-width: 420px) {
  .as-tabs { width: 100%; }
  .as-tab { flex: 1 1 0; justify-content: center; }
  .as-search { flex: 1 1 100%; }
  .as-section-head .as-btn { width: 100%; }
  .as-modal-actions { width: 100%; }
  .as-modal-actions .as-btn { flex: 1 1 auto; }
}
`;

  /* ------------------------------------------------------------------ *
   * Small pure helpers (also exported for tests)
   * ------------------------------------------------------------------ */

  function hostTopClearance() {
    var root = typeof document !== 'undefined' && document ? document.documentElement : null;
    return root && typeof root.getAttribute === 'function' &&
      root.getAttribute('data-platform') === 'darwin'
      ? 'var(--dsh-frame-top-clearance, 48px)' : 0;
  }

  function readStoredOverride() {
    try { return window.localStorage.getItem(STORAGE_KEY) || ''; } catch (e) { return ''; }
  }

  function promptBody(content) {
    var s = String(content || '');
    var m = s.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
    return (m ? s.slice(m[0].length) : s).trim();
  }

  function isAbsoluteInput(value) {
    if (typeof value !== 'string') return false;
    var v = value.trim();
    return /^[A-Za-z]:[\\/]/.test(v) || /^\\\\[^\\]+\\[^\\]+/.test(v) || v.charAt(0) === '/';
  }

  /**
   * Search one skill. Latin tokens are matched on word boundaries so a query such
   * as "AI" or "react" does not match unrelated words like "detail" or "reactions".
   * Chinese tokens still use substring matching. Returns -1 when a token misses;
   * otherwise higher scores mean a better title/slug/alias match.
   */
  function searchScore(skill, tokens, divisionMap) {
    if (!tokens || !tokens.length) return 0;
    var aliases = skill.aliases || [];
    var division = divisionMap && typeof divisionMap.get === 'function' ? divisionMap.get(skill.division) : null;
    var primaryParts = [skill.name || '', skill.slug || '', skill.key || '', aliases.join(' '), skill.sourceLabel || '', skill.source || '',
      division ? (division.labelZh || division.label || '') : ''];
    var secondaryParts = [skill.description || '', skill.vibe || '', skill.division || ''];
    var primary = primaryParts.join(' ').toLowerCase();
    var secondary = secondaryParts.join(' ').toLowerCase();
    var normalized = primaryParts.concat(secondaryParts).join(' ').toLowerCase();
    var score = 0;
    for (var i = 0; i < tokens.length; i += 1) {
      var token = tokens[i];
      var word = /^[a-z0-9][a-z0-9._+#-]*$/.test(token);
      var pattern = word ? new RegExp('(^|[^a-z0-9])' + token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)') : null;
      var inPrimary = pattern ? pattern.test(primary) : primary.indexOf(token) !== -1;
      var inSecondary = pattern ? pattern.test(secondary) : secondary.indexOf(token) !== -1;
      if (!inPrimary && !inSecondary) return -1;
      if (inPrimary) score += 12; else score += 2;
      // Exact alias / name / slug matches are the strongest single signal.
      for (var j = 0; j < aliases.length; j += 1) {
        if (String(aliases[j]).toLowerCase() === token) score += 20;
      }
      if (String(skill.slug || '').toLowerCase() === token || String(skill.name || '').toLowerCase() === token) score += 20;
      if (normalized.indexOf(token) === 0) score += 6;
    }
    return score;
  }

  async function requestJson(url, options) {
    var res;
    try {
      res = await fetch(url, options);
    } catch (e) {
      throw new Error('无法连接到技能库服务，请确认插件已启用后重试');
    }
    var data = null;
    try { data = await res.json(); } catch (e) { /* not JSON */ }
    if (!res.ok || !data || data.ok !== true) {
      var msg = data && data.error && data.error.message ? data.error.message : '请求失败（HTTP ' + res.status + '）';
      var err = new Error(msg);
      err.code = data && data.error ? data.error.code : 'HTTP_' + res.status;
      throw err;
    }
    return data;
  }

  function getJSON(path) {
    return requestJson(API_PREFIX + path, { headers: { accept: 'application/json' } });
  }

  function postJSON(path, body) {
    return requestJson(API_PREFIX + path, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json', 'x-agency-skills': '1' },
      body: JSON.stringify(body),
    });
  }

  /* ------------------------------------------------------------------ *
   * Module
   * ------------------------------------------------------------------ */

  window.__ModuleLoader__.load({
    id: PLUGIN_ID,
    factory: function factory(require) {
      var React = require('react');
      var h = React.createElement;
      var useState = React.useState;
      var useEffect = React.useEffect;
      var useMemo = React.useMemo;
      var useRef = React.useRef;
      var useCallback = React.useCallback;

      // One stylesheet per page; a client hot reload replaces its text.
      if (typeof document !== 'undefined') {
        var existingStyle = document.getElementById('agency-skills-styles');
        if (!existingStyle) {
          existingStyle = document.createElement('style');
          existingStyle.id = 'agency-skills-styles';
          document.head.appendChild(existingStyle);
        }
        existingStyle.textContent = STYLES;
      }

      var ICONS = {
        search: [['circle', { cx: 11, cy: 11, r: 7 }], ['path', { d: 'm20 20-3.6-3.6' }]],
        plus: [['path', { d: 'M12 5v14M5 12h14' }]],
        check: [['path', { d: 'm5 12.5 4.2 4.2L19 7' }]],
        x: [['path', { d: 'M6 6l12 12M18 6 6 18' }]],
        trash: [['path', { d: 'M4 7h16' }], ['path', { d: 'M9 7V4h6v3' }], ['path', { d: 'm6.5 7 .9 12.5h9.2L17.5 7' }], ['path', { d: 'M10 11v5M14 11v5' }]],
        refresh: [['path', { d: 'M20 11a8 8 0 0 0-14.9-4M4 4v5h5' }], ['path', { d: 'M4 13a8 8 0 0 0 14.9 4M20 20v-5h-5' }]],
        folder: [['path', { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }]],
        sparkles: [['path', { d: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z' }], ['path', { d: 'M19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16z' }]],
        shield: [['path', { d: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z' }], ['path', { d: 'm9 12 2 2 4-4' }]],
        info: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 11v5M12 8v.01' }]],
        alert: [['path', { d: 'M12 3 2.5 20h19L12 3z' }], ['path', { d: 'M12 9v5M12 17v.01' }]],
        layers: [['path', { d: 'M12 3 3 8l9 5 9-5-9-5z' }], ['path', { d: 'm3 12 9 5 9-5' }], ['path', { d: 'm3 16 9 5 9-5' }]],
      };

      function Icon(props) {
        var size = props.size || 16;
        var children = (ICONS[props.name] || []).map(function (item, index) {
          return h(item[0], Object.assign({ key: index }, item[1]));
        });
        return h('svg', {
          width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
          strokeWidth: props.strokeWidth || 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
          'aria-hidden': 'true', focusable: 'false',
        }, children);
      }

      function Spinner(props) {
        var size = props.size || 16;
        return h('span', { className: 'as-spinner', style: { width: size, height: size }, 'aria-hidden': 'true' });
      }

      function SidebarIcon(props) {
        var size = (props && props.size) || 18;
        var active = !!(props && props.active);
        return h('svg', {
          width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor',
          strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
          style: { opacity: active ? 1 : 0.72 },
        },
        h('path', { d: 'M10 2.6 3 6.5l7 3.9 7-3.9-7-3.9Z' }),
        h('path', { d: 'm3 10 7 3.9 7-3.9' }),
        h('path', { d: 'm3 13.5 7 3.9 7-3.9' }));
      }

      function Logo() {
        return h('div', { className: 'as-logo', 'aria-hidden': 'true' }, h(Icon, { name: 'layers', size: 24, strokeWidth: 1.9 }));
      }

      function Toggle(props) {
        return h('button', {
          type: 'button', role: 'switch', className: 'as-switch', 'aria-checked': !!props.checked,
          'aria-label': props.label, disabled: !!props.disabled,
          onClick: function () { if (!props.disabled) props.onChange(!props.checked); },
        }, h('span', { className: 'as-switch-knob' }));
      }

      var modalStack = [];

      /** Accessible modal: traps focus, handles Esc at document level, and restores focus on close. */
      function Modal(props) {
        var ref = useRef(null);
        var closeRef = useRef(props.onClose);
        closeRef.current = props.onClose;
        useEffect(function () {
          if (typeof document === 'undefined') return undefined;
          var token = {};
          var node = ref.current;
          var previous = document.activeElement;
          modalStack.push(token);
          function focusable() {
            if (!node) return [];
            return Array.prototype.slice.call(node.querySelectorAll(
              'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
            )).filter(function (el) { return el.offsetParent !== null; });
          }
          function onKeyDown(event) {
            var top = modalStack[modalStack.length - 1];
            if (top !== token) return;
            if (event.key === 'Escape') {
              if (event.preventDefault) event.preventDefault();
              if (event.stopPropagation) event.stopPropagation();
              if (typeof closeRef.current === 'function') closeRef.current();
              return;
            }
            if (event.key !== 'Tab' || !node) return;
            var items = focusable();
            if (!items.length) { if (event.preventDefault) event.preventDefault(); node.focus(); return; }
            var current = document.activeElement;
            var first = items[0];
            var last = items[items.length - 1];
            if (current === node) {
              if (event.preventDefault) event.preventDefault();
              (event.shiftKey ? last : first).focus();
            } else if (event.shiftKey && current === first) {
              if (event.preventDefault) event.preventDefault(); last.focus();
            } else if (!event.shiftKey && current === last) {
              if (event.preventDefault) event.preventDefault(); first.focus();
            }
          }
          function onFocusIn(event) {
            var top = modalStack[modalStack.length - 1];
            if (top !== token || !node) return;
            if (node.contains(event.target)) return;
            var items = focusable();
            (items.length ? items[0] : node).focus();
          }
          document.addEventListener('keydown', onKeyDown, true);
          document.addEventListener('focusin', onFocusIn, true);
          if (node && typeof node.focus === 'function') node.focus();
          return function () {
            document.removeEventListener('keydown', onKeyDown, true);
            document.removeEventListener('focusin', onFocusIn, true);
            var at = modalStack.indexOf(token);
            if (at !== -1) modalStack.splice(at, 1);
            if (previous && previous.isConnected !== false && typeof previous.focus === 'function') {
              try { previous.focus(); } catch (e) { /* detached */ }
            }
          };
        }, []);

        return h('div', {
          className: 'as-overlay' + (props.overlayClass ? ' ' + props.overlayClass : ''),
          onMouseDown: function (event) { if (event.target === event.currentTarget && closeRef.current) closeRef.current(); },
        }, h('div', {
          ref: ref, className: props.className || 'as-modal', role: props.role || 'dialog', 'aria-modal': 'true',
          'aria-labelledby': props.labelledBy || undefined, tabIndex: -1,
        }, props.children));
      }

      /* ------------------------------------------------------------------ *
       * Cards & dialogs
       * ------------------------------------------------------------------ */

      function SkillCard(props) {
        var skill = props.skill;
        var installed = !!props.installed;
        var action = props.action || '';
        var busy = action === 'install' || action === 'uninstall';
        var aliases = (skill.aliases || []).slice(0, 2);
        var footerNote = installed ? '已安装到项目' : (props.canInstall ? '安装到当前项目' : '请先选择项目');
        return h('article', { className: 'as-card' + (installed ? ' is-installed' : '') },
          h('button', { type: 'button', className: 'as-card-body', title: '查看技能原文', 'data-as-focus': 'card-' + skill.slug, onClick: props.onOpen },
            h('div', { className: 'as-card-top' },
              h('span', { className: 'as-avatar', 'aria-hidden': 'true' }, skill.emoji || '🧩'),
              h('div', { className: 'as-card-heading' },
                h('div', { className: 'as-card-name' }, skill.name),
                h('div', { className: 'as-card-slug' }, skill.slug)),
              installed ? h('span', { className: 'as-check-badge', title: '已安装', 'aria-label': '已安装' }, h(Icon, { name: 'check', size: 13 })) : null),
            h('div', { className: 'as-card-tags' },
              h('span', { className: 'as-tag as-tag-source' }, skill.sourceLabel || (skill.source === 'gamedev' ? 'GameDev 技能' : 'Agency 角色')),
              h('span', { className: 'as-tag as-tag-brand' }, skill.divisionLabel || skill.division),
              aliases.map(function (alias, index) { return h('span', { key: 'alias-' + index, className: 'as-tag' }, alias); })),
            h('p', { className: 'as-card-desc' }, skill.description),
            props.reason ? h('div', { className: 'as-reason' }, h(Icon, { name: 'sparkles', size: 13 }), h('span', null, '匹配：' + props.reason)) : null),
          h('div', { className: 'as-card-foot' },
            h('span', { className: 'as-card-foot-note' }, footerNote),
            installed
              ? h('button', {
                  type: 'button', className: 'as-icon-btn', title: '卸载 ' + skill.name, 'aria-label': '卸载 ' + skill.name,
                  'data-as-focus': 'action-' + skill.slug, 'aria-disabled': busy ? 'true' : undefined, 'aria-busy': busy ? 'true' : undefined,
                  onClick: function () { if (!busy) props.onUninstall(); },
                }, action === 'uninstall' ? h(Spinner, { size: 13 }) : h(Icon, { name: 'trash', size: 15 }))
              : h('button', {
                  type: 'button', className: 'as-btn as-btn-primary as-btn-sm', disabled: !props.canInstall,
                  'data-as-focus': 'action-' + skill.slug, 'aria-disabled': busy ? 'true' : undefined, 'aria-busy': busy ? 'true' : undefined,
                  'aria-describedby': !props.canInstall ? 'as-project-needed' : undefined,
                  title: props.canInstall ? undefined : '请先选择项目', onClick: function () { if (!busy) props.onInstall(); },
                }, action === 'install'
                  ? [h(Spinner, { key: 'spinner', size: 13 }), h('span', { key: 'label' }, '安装中')]
                  : [h(Icon, { key: 'icon', name: 'plus', size: 14 }), h('span', { key: 'label' }, '安装')])));
      }

      function DetailDialog(props) {
        var meta = props.meta;
        var installed = props.installed;
        var loading = props.detail && props.detail.loading;
        var error = props.detail && props.detail.error;
        var skill = props.detail && props.detail.skill;
        var body = skill ? promptBody(skill.content) : '';
        return h(Modal, { className: 'as-modal', labelledBy: 'as-detail-title', onClose: props.onClose },
          h('div', { className: 'as-modal-head' },
            h('span', { className: 'as-modal-avatar', 'aria-hidden': 'true' }, meta.emoji || '🧩'),
            h('div', { className: 'as-modal-heading' },
              h('h2', { className: 'as-modal-title', id: 'as-detail-title' }, meta.name),
              h('div', { className: 'as-modal-slug' }, meta.slug),
              h('div', { className: 'as-modal-tags' },
                h('span', { className: 'as-tag as-tag-source' }, meta.sourceLabel || (meta.source === 'gamedev' ? 'GameDev 技能' : 'Agency 角色')),
                h('span', { className: 'as-tag as-tag-brand' }, meta.divisionLabel || meta.division),
                installed ? h('span', { className: 'as-tag' }, '已安装到当前项目') : null,
                (meta.aliases || []).slice(0, 4).map(function (alias, index) { return h('span', { key: 'a' + index, className: 'as-tag' }, alias); }))),
            h('button', { type: 'button', className: 'as-modal-close', 'aria-label': '关闭技能详情', onClick: props.onClose }, h(Icon, { name: 'x', size: 17 }))),
          h('div', { className: 'as-modal-body' },
            h('p', { className: 'as-detail-desc' }, meta.description),
            meta.vibe ? h('p', { className: 'as-vibe' }, '“' + meta.vibe + '”') : null,
            meta.companionCount ? h('p', { className: 'as-companion-note' }, '安装时会一并复制 ' + meta.companionCount + ' 个随附文件（references、scripts、assets 等），保持技能内引用可用。') : null,
            loading ? h('div', { className: 'as-empty', role: 'status', 'aria-live': 'polite' }, h(Spinner, { size: 18 }), '正在读取技能原文…') : null,
            error ? h('div', { className: 'as-empty', role: 'alert' },
              h('strong', null, '技能原文读取失败'),
              h('p', null, error),
              h('button', { type: 'button', className: 'as-btn as-btn-ghost as-btn-sm', onClick: props.onRetry }, '重试')) : null,
            skill ? h('div', null,
              h('div', { className: 'as-prompt-label' }, h('span', null, '技能原文'), h('span', { style: { fontWeight: 400 } }, 'SKILL.md 正文')),
              h('pre', { className: 'as-prompt', tabIndex: 0 }, body)) : null),
          h('div', { className: 'as-modal-foot' },
            h('span', { className: 'as-modal-foot-note' }, installed
              ? '已安装 · ' + (props.projectPath || '当前项目') + '/.dsh/skills/' + meta.slug + (meta.companionCount ? '（含 ' + meta.companionCount + ' 个附带文件）' : '')
              : (props.canInstall ? '将写入 ' + (props.projectPath || '当前项目') + '/.dsh/skills/' + meta.slug + (meta.companionCount ? '，并复制 ' + meta.companionCount + ' 个附带文件' : '') : '尚未选择项目目录；请先选择或指定要写入的项目')),
            h('div', { className: 'as-modal-actions' },
              installed && props.action !== 'uninstall'
                ? h('button', { type: 'button', className: 'as-btn as-btn-danger as-btn-sm', 'data-as-focus': 'detail-primary', disabled: !!props.action, onClick: props.onRequestUninstall }, h(Icon, { name: 'trash', size: 14 }), '卸载')
                : null,
              installed && props.action === 'uninstall'
                ? h('span', { className: 'as-tag' }, h(Spinner, { size: 12 }), ' 正在卸载…') : null,
              installed
                ? h('button', { type: 'button', className: 'as-btn as-btn-ghost', onClick: props.onClose }, '关闭')
                : h('button', {
                    type: 'button', className: 'as-btn as-btn-primary', disabled: !props.canInstall,
                    'data-as-focus': 'detail-primary', 'aria-disabled': props.action ? 'true' : undefined, 'aria-busy': props.action ? 'true' : undefined,
                    'aria-describedby': !props.canInstall ? 'as-project-needed' : undefined,
                    title: props.canInstall ? undefined : '请先选择项目', onClick: function () { if (!props.action) props.onInstall(); },
                  }, props.action === 'install'
                    ? [h(Spinner, { key: 'spinner', size: 13 }), h('span', { key: 'label' }, '安装中…')]
                    : [h(Icon, { key: 'icon', name: 'plus', size: 14 }), h('span', { key: 'label' }, '安装到当前项目')]))));
      }

      function ConfirmDialog(props) {
        var meta = props.meta;
        var extras = meta.companionCount ? ' 及本插件安装的 ' + meta.companionCount + ' 个附带文件' : '';
        return h(Modal, { className: 'as-modal is-dialog', overlayClass: 'is-confirm', labelledBy: 'as-confirm-title', onClose: props.onClose },
          h('div', { className: 'as-modal-head' },
            h('span', { className: 'as-modal-avatar', 'aria-hidden': 'true' }, meta.emoji || '🧩'),
            h('div', { className: 'as-modal-heading' },
              h('h2', { className: 'as-modal-title', id: 'as-confirm-title' }, '卸载这个技能？'),
              h('div', { className: 'as-modal-slug' }, meta.slug)),
            h('button', { type: 'button', className: 'as-modal-close', 'aria-label': '关闭确认', onClick: props.onClose }, h(Icon, { name: 'x', size: 17 }))),
          h('div', { className: 'as-dialog-body' },
            h('p', null, '将从当前项目移除 ', h('strong', null, meta.name), '，并删除 .dsh/skills/' + meta.slug + '/SKILL.md', extras, '。'),
            h('p', null, meta.companionCount
              ? '只删除与内置版本完全一致的技能文件；内置文件被修改过时会拒绝卸载，自行添加的其他文件会保留。需要时可以重新安装。'
              : '只删除与内置版本一致的 SKILL.md；文件被修改过时会拒绝卸载，目录里的其他文件会保留。需要时可以重新安装。'),
            props.error ? h('div', { className: 'as-form-error', role: 'alert' }, h(Icon, { name: 'alert', size: 14 }), h('span', null, props.error)) : null),
          h('div', { className: 'as-dialog-actions' },
            h('button', { type: 'button', className: 'as-btn as-btn-ghost', disabled: props.busy, onClick: props.onClose }, '取消'),
            h('button', { type: 'button', className: 'as-btn as-btn-danger', disabled: props.busy, onClick: props.onConfirm },
              props.busy ? [h(Spinner, { key: 'spinner', size: 13 }), h('span', { key: 'label' }, '正在卸载…')] : [h(Icon, { key: 'icon', name: 'trash', size: 14 }), h('span', { key: 'label' }, '确认卸载')])));
      }

      function PathDialog(props) {
        var id = 'as-path-dialog-title';
        return h(Modal, { className: 'as-modal is-path', labelledBy: id, onClose: props.onClose },
          h('div', { className: 'as-modal-head' },
            h('span', { className: 'as-modal-avatar', 'aria-hidden': 'true' }, h(Icon, { name: 'folder', size: 22 })),
            h('div', { className: 'as-modal-heading' },
              h('h2', { className: 'as-modal-title', id: id }, '选择要查看的项目'),
              h('div', { className: 'as-modal-slug' }, props.currentPath || '尚未选择项目')),
            h('button', { type: 'button', className: 'as-modal-close', 'aria-label': '关闭项目选择', disabled: props.busy, onClick: props.onClose }, h(Icon, { name: 'x', size: 17 }))),
          h('form', { id: 'as-path-form', className: 'as-form', onSubmit: props.onSubmit },
            h('label', { className: 'as-form-label', htmlFor: 'as-path-input' }, '项目目录（绝对路径）'),
            h('input', {
              id: 'as-path-input', className: 'as-input as-form-input', type: 'text', autoComplete: 'off', spellCheck: false,
              placeholder: props.currentPath || '例如 C:\\work\\my-project', value: props.value, disabled: props.busy,
              'aria-invalid': props.error ? 'true' : undefined, 'aria-describedby': 'as-path-hint' + (props.error ? ' as-path-error' : ''),
              onChange: function (event) { props.onChange(event.target.value); },
            }),
            h('p', { id: 'as-path-hint', className: 'as-form-hint' }, '请填写项目目录的绝对路径。这里只做目录级读取，不会上传代码；手动指定的目录只在本次面板使用。'),
            props.error ? h('div', { id: 'as-path-error', className: 'as-form-error', role: 'alert' }, h(Icon, { name: 'alert', size: 14 }), h('span', null, props.error)) : null,
            props.busy ? h('div', { className: 'as-dialog-spinner', role: 'status', 'aria-live': 'polite' }, h(Spinner, { size: 13 }), '正在查找这个项目…') : null),
          h('div', { className: 'as-dialog-actions' },
            h('button', { type: 'button', className: 'as-btn as-btn-ghost', disabled: props.busy, onClick: props.onFollow }, '跟随当前会话'),
            h('button', { type: 'button', className: 'as-btn as-btn-ghost', disabled: props.busy, onClick: props.onClose }, '取消'),
            h('button', { type: 'submit', form: 'as-path-form', className: 'as-btn as-btn-primary', disabled: props.busy }, '查看这个项目')));
      }

      /* ------------------------------------------------------------------ *
       * Panel
       * ------------------------------------------------------------------ */

      function AgencySkillsPanel() {
        var libState = useState(null);
        var lib = libState[0];
        var setLib = libState[1];
        var libRef = useRef(null);
        var payloadState = useState(null);
        var payload = payloadState[0];
        var setPayload = payloadState[1];
        var loadingState = useState(true);
        var loading = loadingState[0];
        var setLoading = loadingState[1];
        var refreshingState = useState(false);
        var refreshing = refreshingState[0];
        var setRefreshing = refreshingState[1];
        var errorState = useState('');
        var error = errorState[0];
        var setError = errorState[1];
        // Deliberately not restored from localStorage: a directory picked in one
        // session must not silently become the install target in another session.
        var overrideState = useState('');
        var override = overrideState[0];
        var setOverride = overrideState[1];
        var queryState = useState('');
        var query = queryState[0];
        var setQuery = queryState[1];
        var tabState = useState('all');
        var tab = tabState[0];
        var setTab = tabState[1];
        var sourceFilterState = useState('all');
        var sourceFilter = sourceFilterState[0];
        var setSourceFilter = sourceFilterState[1];
        var divisionState = useState('all');
        var division = divisionState[0];
        var setDivision = divisionState[1];
        var shownState = useState(PAGE_SIZE);
        var shown = shownState[0];
        var setShown = shownState[1];
        var busyState = useState({});
        var busy = busyState[0];
        var setBusy = busyState[1];
        var bulkState = useState(false);
        var bulkBusy = bulkState[0];
        var setBulkBusy = bulkState[1];
        var settingsBusyState = useState(false);
        var settingsBusy = settingsBusyState[0];
        var setSettingsBusy = settingsBusyState[1];
        var toastState = useState(null);
        var toast = toastState[0];
        var setToast = toastState[1];
        var toastPausedState = useState(false);
        var toastPaused = toastPausedState[0];
        var setToastPaused = toastPausedState[1];
        var detailState = useState(null);
        var detail = detailState[0];
        var setDetail = detailState[1];
        var confirmState = useState(null);
        var confirmUninstall = confirmState[0];
        var setConfirmUninstall = confirmState[1];
        var confirmBusyState = useState(false);
        var confirmBusy = confirmBusyState[0];
        var setConfirmBusy = confirmBusyState[1];
        var confirmErrorState = useState('');
        var confirmError = confirmErrorState[0];
        var setConfirmError = confirmErrorState[1];
        var pathOpenState = useState(false);
        var pathOpen = pathOpenState[0];
        var setPathOpen = pathOpenState[1];
        var pathDraftState = useState('');
        var pathDraft = pathDraftState[0];
        var setPathDraft = pathDraftState[1];
        var dialogErrorState = useState('');
        var dialogError = dialogErrorState[0];
        var setDialogError = dialogErrorState[1];
        var dialogBusyState = useState(false);
        var dialogBusy = dialogBusyState[0];
        var setDialogBusy = dialogBusyState[1];
        var detailCacheRef = useRef({});
        var stateSeqRef = useRef(0);
        var detailSeqRef = useRef(0);
        var focusAfterRef = useRef(null);
        var autoPolledRef = useRef('');

        var showToast = useCallback(function (kind, text) {
          setToast({ id: Date.now() + Math.random(), kind: kind, text: text });
        }, []);

        useEffect(function () {
          if (!toast || toastPaused) return undefined;
          var timer = setTimeout(function () {
            setToast(function (current) { return current && current.id === toast.id ? null : current; });
          }, toast.kind === 'error' ? 5200 : 3200);
          return function () { clearTimeout(timer); };
        }, [toast, toastPaused]);

        var loadAll = useCallback(async function (mode) {
          var seq = ++stateSeqRef.current;
          if (mode === 'initial') setLoading(true); else setRefreshing(true);
          setError('');
          try {
            if (!libRef.current) {
              var libData = await getJSON('/library');
              if (seq !== stateSeqRef.current) return;
              libRef.current = libData;
              setLib(libData);
            }
            var usedOverride = override;
            var data;
            try {
              data = await getJSON('/state' + (usedOverride ? '?cwd=' + encodeURIComponent(usedOverride) : ''));
            } catch (err) {
              if (usedOverride && (err.code === 'PROJECT_NOT_FOUND' || err.code === 'BAD_PROJECT_PATH')) {
                setOverride('');
                showToast('info', '手动指定的目录不可用，已恢复跟随当前会话');
                data = await getJSON('/state');
              } else {
                throw err;
              }
            }
            if (seq !== stateSeqRef.current) return;
            setPayload(data);
          } catch (err) {
            if (seq === stateSeqRef.current) setError(err.message || '加载技能库失败');
          } finally {
            if (seq === stateSeqRef.current) {
              setLoading(false);
              setRefreshing(false);
            }
          }
        }, [override, showToast]);

        useEffect(function () {
          loadAll('initial');
          return function () {
            stateSeqRef.current += 1;
            detailSeqRef.current += 1;
          };
        // Only once on mount; refresh/project switch explicitly call the latest closure.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        }, []);

        // The host's new-session auto-install runs just after session creation.
        // Refresh when the window regains focus and once after a pending auto-run.
        useEffect(function () {
          if (typeof window === 'undefined') return undefined;
          function onFocus() { loadAll('refresh'); }
          window.addEventListener('focus', onFocus);
          return function () { window.removeEventListener('focus', onFocus); };
        }, [loadAll]);

        useEffect(function () {
          var p = payload && payload.project;
          if (!p || p.initialized || !payload.settings || !payload.settings.autoInstall) return undefined;
          var signature = p.path + '|' + (p.initializedAt || 'pending');
          if (autoPolledRef.current === signature) return undefined;
          autoPolledRef.current = signature;
          var timer = setTimeout(function () { loadAll('refresh'); }, 1600);
          return function () { clearTimeout(timer); };
        }, [payload, loadAll]);

        useEffect(function () {
          var intent = focusAfterRef.current;
          if (!intent) return;
          var pending = !!(bulkBusy || confirmBusy || settingsBusy || dialogBusy);
          if (!pending) {
            for (var slug in busy) {
              if (Object.prototype.hasOwnProperty.call(busy, slug) && busy[slug]) { pending = true; break; }
            }
          }
          if (pending) return;
          if (typeof document === 'undefined' || typeof document.querySelector !== 'function') {
            focusAfterRef.current = null;
            return;
          }
          var target = document.querySelector(intent.primary) || (intent.fallback ? document.querySelector(intent.fallback) : null);
          if (target && typeof target.focus === 'function') {
            try { target.focus(); } catch (e) { /* focus is best effort */ }
          }
          focusAfterRef.current = null;
        }, [busy, bulkBusy, confirmBusy, settingsBusy, dialogBusy, payload, detail, confirmUninstall, pathOpen]);

        useEffect(function () {
          setShown(PAGE_SIZE);
        }, [query, tab, sourceFilter, division, payload && payload.project ? payload.project.path : null]);

        var project = payload ? payload.project : null;
        var settings = payload ? payload.settings : null;
        var total = lib ? lib.total : 0;

        var installedSet = useMemo(function () {
          return new Set((project && project.installed) || []);
        }, [project]);

        var divisionMap = useMemo(function () {
          var map = new Map();
          var list = (lib && lib.divisions) || [];
          for (var i = 0; i < list.length; i += 1) map.set(list[i].id, list[i]);
          return map;
        }, [lib]);

        var metaBySlug = useMemo(function () {
          var map = new Map();
          var list = (lib && lib.skills) || [];
          for (var i = 0; i < list.length; i += 1) {
            var s = list[i];
            var d = divisionMap.get(s.division);
            map.set(s.slug, Object.assign({}, s, { divisionLabel: d ? (d.labelZh || d.label) : s.division }));
          }
          return map;
        }, [lib, divisionMap]);

        var filtered = useMemo(function () {
          if (!lib) return [];
          var tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
          var scored = [];
          lib.skills.forEach(function (s) {
            if (tab === 'installed' && !installedSet.has(s.slug)) return false;
            if (sourceFilter !== 'all' && (s.source || 'agency') !== sourceFilter) return false;
            if (division !== 'all' && s.division !== division) return false;
            var score = searchScore(s, tokens, divisionMap);
            if (score >= 0) scored.push({ skill: s, score: score });
          });
          if (tokens.length) scored.sort(function (a, b) { return b.score - a.score || a.skill.name.localeCompare(b.skill.name); });
          return scored.map(function (item) { return item.skill; });
        }, [lib, query, tab, sourceFilter, division, installedSet, divisionMap]);

        var visible = filtered.slice(0, shown);
        var recs = (project && project.recommendations) || [];
        var missingRecs = recs.filter(function (r) { return !installedSet.has(r.slug); });
        var installedCount = project ? (project.installedCount || 0) : 0;
        var activeFilters = (tab === 'installed' ? 1 : 0) + (sourceFilter !== 'all' ? 1 : 0) + (division !== 'all' ? 1 : 0) + (query.trim() ? 1 : 0);

        function acceptProjectData(data) {
          setPayload(function (prev) {
            if (!prev || !prev.project || !data.project || prev.project.path !== data.project.path) return prev;
            return data;
          });
        }

        function notifyInstall(results, targetPath) {
          var installed = 0;
          var unchanged = 0;
          var exists = 0;
          var errors = [];
          for (var i = 0; i < results.length; i += 1) {
            if (results[i].status === 'installed') installed += 1;
            else if (results[i].status === 'unchanged') unchanged += 1;
            else if (results[i].status === 'exists') exists += 1;
            else if (results[i].status === 'error') errors.push(results[i]);
          }
          var parts = [];
          if (installed) parts.push('已安装 ' + installed + ' 个技能');
          if (unchanged) parts.push(unchanged === 1 ? '技能已安装（内容一致）' : unchanged + ' 个技能已安装（内容一致）');
          if (exists) parts.push(exists + ' 个技能已有不同版本，保留原文件未覆盖');
          if (errors.length) {
            var detail = errors.slice(0, 2).map(function (e) { return (e.slug ? e.slug + '：' : '') + (e.message || '未知错误'); }).join('；');
            parts.push(errors.length + ' 个失败' + (detail ? '（' + detail + (errors.length > 2 ? '；…' : '') + '）' : ''));
          }
          var text = parts.join('；') || '操作已完成';
          if (errors.length) showToast(installed || unchanged || exists ? 'warn' : 'error', text + (installed ? '；写入 ' + targetPath : ''));
          else showToast(exists ? 'warn' : (installed || unchanged ? 'success' : 'info'), text + (installed ? '；写入 ' + targetPath : ''));
        }

        async function installSlugs(slugs) {
          if (!project || !slugs || !slugs.length) return;
          var unique = [];
          var seen = {};
          for (var i = 0; i < slugs.length; i += 1) { if (!seen[slugs[i]]) { seen[slugs[i]] = true; unique.push(slugs[i]); } }
          var targetPath = project.path;
          if (unique.length === 1) {
            var single = unique[0];
            if (detail && detail.meta && detail.meta.slug === single) {
              focusAfterRef.current = { primary: '[data-as-focus="detail-primary"]' };
            } else {
              focusAfterRef.current = {
                primary: '[data-as-focus="action-' + single + '"]',
                fallback: '[data-as-focus="card-' + single + '"]',
              };
            }
          }
          setBusy(function (prev) {
            var next = Object.assign({}, prev);
            unique.forEach(function (slug) { next[slug] = 'install'; });
            return next;
          });
          try {
            var data = await postJSON('/install', { cwd: targetPath, slugs: unique });
            acceptProjectData(data);
            notifyInstall(data.results || [], targetPath);
            return data;
          } catch (err) {
            showToast('error', err.message || '安装失败');
            return null;
          } finally {
            setBusy(function (prev) {
              var next = Object.assign({}, prev);
              unique.forEach(function (slug) { if (next[slug] === 'install') delete next[slug]; });
              return next;
            });
          }
        }

        function requestUninstall(skill) {
          setConfirmError('');
          setConfirmUninstall(skill);
        }

        async function performUninstall(slug) {
          if (!project || confirmBusy) return;
          setConfirmBusy(true);
          setConfirmError('');
          var targetPath = project.path;
          setBusy(function (prev) { var next = Object.assign({}, prev); next[slug] = 'uninstall'; return next; });
          try {
            var data = await postJSON('/uninstall', { cwd: targetPath, slug: slug });
            acceptProjectData(data);
            var status = data.result ? data.result.status : '';
            if (status === 'removed') showToast('success', '已卸载这个技能');
            else if (status === 'partial') showToast('info', '已移除 SKILL.md；目录里的其他文件已保留');
            else showToast('info', '当前项目没有安装这个技能');
            if (detail && detail.meta && detail.meta.slug === slug) {
              focusAfterRef.current = { primary: '[data-as-focus="detail-primary"]' };
            } else {
              focusAfterRef.current = {
                primary: '[data-as-focus="action-' + slug + '"]',
                fallback: '[data-as-focus="card-' + slug + '"]',
              };
            }
            setConfirmUninstall(null);
          } catch (err) {
            setConfirmError(err.message || '卸载失败');
          } finally {
            setBusy(function (prev) { var next = Object.assign({}, prev); if (next[slug] === 'uninstall') delete next[slug]; return next; });
            setConfirmBusy(false);
          }
        }

        async function updateSettings(patch) {
          if (settingsBusy) return;
          setSettingsBusy(true);
          try {
            var data = await postJSON('/settings', patch);
            setPayload(function (prev) { return prev ? Object.assign({}, prev, { settings: data.settings }) : prev; });
            if (patch.autoInstall === true) showToast('success', '已开启新项目自动安装');
            else if (patch.autoInstall === false) showToast('info', '已关闭新项目自动安装');
            else showToast('success', '自动安装数量已设为 ' + data.settings.autoMax + ' 个');
          } catch (err) {
            showToast('error', err.message || '保存设置失败');
          } finally {
            setSettingsBusy(false);
          }
        }

        async function switchProject(nextOverride) {
          if (dialogBusy) return;
          setDialogBusy(true);
          setDialogError('');
          var seq = ++stateSeqRef.current;
          try {
            var data = await getJSON('/state' + (nextOverride ? '?cwd=' + encodeURIComponent(nextOverride) : ''));
            if (seq !== stateSeqRef.current) return;
            setPayload(data);
            setOverride(nextOverride);
            setError('');
            setPathOpen(false);
            showToast('success', nextOverride ? '已切换到所选项目' : '已恢复跟随当前会话');
          } catch (err) {
            if (seq === stateSeqRef.current) setDialogError(err.message || '无法打开这个项目');
          } finally {
            if (seq === stateSeqRef.current) setDialogBusy(false);
          }
        }

        function openPathDialog() {
          setPathDraft(override || '');
          setDialogError('');
          setPathOpen(true);
        }

        function submitPath(event) {
          if (event && event.preventDefault) event.preventDefault();
          if (dialogBusy) return;
          var value = pathDraft.trim();
          if (!value) { setDialogError('请输入项目目录的绝对路径'); return; }
          if (!isAbsoluteInput(value)) { setDialogError('请输入绝对路径，例如 C:\\work\\my-project'); return; }
          switchProject(value);
        }

        function openDetail(skill) {
          var seq = ++detailSeqRef.current;
          var cached = detailCacheRef.current[skill.slug];
          if (cached) {
            setDetail({ meta: skill, loading: false, error: '', skill: cached });
            return;
          }
          setDetail({ meta: skill, loading: true, error: '', skill: null });
          getJSON('/skill?slug=' + encodeURIComponent(skill.slug)).then(function (data) {
            detailCacheRef.current[skill.slug] = data.skill;
            if (detailSeqRef.current !== seq) return;
            setDetail(function (cur) {
              return cur && cur.meta.slug === skill.slug ? { meta: skill, loading: false, error: '', skill: data.skill } : cur;
            });
          }).catch(function (err) {
            if (detailSeqRef.current !== seq) return;
            setDetail(function (cur) {
              return cur && cur.meta.slug === skill.slug ? { meta: skill, loading: false, error: err.message || '读取失败', skill: null } : cur;
            });
          });
        }

        function closeDetail() {
          detailSeqRef.current += 1;
          setDetail(null);
          setConfirmUninstall(null);
          setConfirmError('');
        }

        function retryDetail() {
          if (!detail) return;
          var meta = detail.meta;
          delete detailCacheRef.current[meta.slug];
          openDetail(meta);
        }

        async function installRecommended() {
          if (bulkBusy || !missingRecs.length) return;
          focusAfterRef.current = { primary: '[data-as-focus="rec-heading"]' };
          setBulkBusy(true);
          try {
            await installSlugs(missingRecs.map(function (r) { return r.slug; }));
          } finally {
            setBulkBusy(false);
          }
        }

        function actionFor(slug) { return busy[slug] || ''; }

        /* ---------------- render: initial / fatal ---------------- */

        var rootStyle = { paddingTop: hostTopClearance() };

        if (!lib && !error) {
          return h('div', { className: 'as-root', style: rootStyle },
            h('div', { className: 'as-center', role: 'status', 'aria-live': 'polite' }, h(Spinner, { size: 22 }), '正在加载技能库…'));
        }

        if (!lib && error) {
          return h('div', { className: 'as-root', style: rootStyle },
            h('div', { className: 'as-center', role: 'alert' },
              h('div', { className: 'as-center-title' }, '技能库暂时打不开'),
              h('p', null, error),
              h('button', { type: 'button', className: 'as-btn as-btn-primary', onClick: function () { loadAll('initial'); } }, h(Icon, { name: 'refresh', size: 14 }), '重试')));
        }

        /* ---------------- render: main ---------------- */

        var recCards = recs.map(function (rec) {
          var meta = metaBySlug.get(rec.slug) || Object.assign({ description: '', aliases: [] }, rec);
          return h(SkillCard, {
            key: 'rec-' + rec.slug, skill: meta, installed: installedSet.has(rec.slug), action: actionFor(rec.slug),
            canInstall: !!project, reason: rec.reason,
            onOpen: function () { openDetail(meta); },
            onInstall: function () { installSlugs([rec.slug]); },
            onUninstall: function () { requestUninstall(meta); },
          });
        });

        var libraryCards = visible.map(function (s) {
          var meta = metaBySlug.get(s.slug) || s;
          return h(SkillCard, {
            key: 'lib-' + s.slug, skill: meta, installed: installedSet.has(s.slug), action: actionFor(s.slug),
            canInstall: !!project,
            onOpen: function () { openDetail(meta); },
            onInstall: function () { installSlugs([s.slug]); },
            onUninstall: function () { requestUninstall(meta); },
          });
        });

        var signals = (project && project.signals) || [];
        var signalNodes = signals.slice(0, 8).map(function (sig) {
          return h('span', { key: sig.id, className: 'as-signal', title: sig.evidence || sig.label }, sig.label);
        });
        var moreSignals = signals.length > 8 ? h('span', { className: 'as-signal-more' }, '+' + (signals.length - 8)) : null;

        var hero = h('header', { className: 'as-hero' },
          h('div', { className: 'as-hero-main' },
            h(Logo),
            h('div', { className: 'as-hero-copy' },
              h('div', { className: 'as-title-row' },
                h('h1', { className: 'as-title' }, '技能库'),
                h('span', { className: 'as-count-chip' }, total + ' 个技能')),
              h('p', { className: 'as-subtitle' }, '浏览 Agency 专家角色与 GameDev 游戏开发技能，按项目推荐并安装，在对话里按技能名调用。'))),
          h('div', { className: 'as-hero-actions' },
            h('button', {
              type: 'button', className: 'as-btn as-btn-ghost', disabled: refreshing, 'aria-label': '刷新技能库状态',
              onClick: function () { loadAll(refreshing ? 'initial' : 'refresh'); },
            }, refreshing ? h(Spinner, { size: 13 }) : h(Icon, { name: 'refresh', size: 14 }), refreshing ? '刷新中…' : '刷新')));

        var errorBanner = error ? h('div', { className: 'as-banner', role: 'alert' },
          h('span', { className: 'as-banner-text' }, h(Icon, { name: 'alert', size: 15 }), h('span', null, error)),
          h('button', { type: 'button', className: 'as-btn as-btn-ghost as-btn-sm', onClick: function () { loadAll('refresh'); } }, '重试')) : null;

        var statePending = !payload && !error;
        var truncationNotes = [];
        if (project && project.truncatedFiles) truncationNotes.push(h('span', { key: 'trunc-files', className: 'as-signal-note' }, '文件较多，仅扫描了前 8,000 个文件，推荐可能不完整'));
        if (project && project.truncatedDepth) truncationNotes.push(h('span', { key: 'trunc-depth', className: 'as-signal-note' }, '目录层级较深，仅扫描了前 8 层的文件，推荐可能不完整'));

        var projectCard = h('section', { className: 'as-surface as-project', 'aria-label': '当前要查看的项目目录' },
          h('div', { className: 'as-project-main' },
            h('span', { className: 'as-project-icon', 'aria-hidden': 'true' }, h(Icon, { name: 'folder', size: 19 })),
            h('div', { className: 'as-project-info' },
              h('div', { className: 'as-project-label' },
                h('span', null, override ? '手动指定的查看目录' : '当前项目'),
                h('span', { className: 'as-mode-chip' }, '· ', override ? '仅本次面板生效' : '自动跟随最近打开的项目会话')),
              h('div', { className: 'as-project-name', title: project ? project.path : undefined }, project ? project.name : (statePending ? '正在分析当前项目…' : '暂时无法读取项目状态')),
              h('div', { className: 'as-project-path', title: project ? project.path : undefined }, project ? project.path : (statePending ? '正在查找可用的项目目录，请稍候。' : '打开一个项目会话，或手动选择一个项目目录'))),
            project ? h('div', { className: 'as-project-stats' },
              h('span', { className: 'as-stat' }, h('span', { className: 'as-stat-dot' + (installedCount ? ' is-on' : '') }), '已安装 ', h('strong', null, installedCount)),
              h('span', { className: 'as-stat' }, h('span', { className: 'as-stat-dot is-rec' }), '推荐 ', h('strong', null, recs.length))) : null,
            h('button', { type: 'button', className: 'as-btn as-btn-ghost as-btn-sm', 'aria-label': '更换要查看和安装的项目目录', onClick: openPathDialog }, h(Icon, { name: 'folder', size: 14 }), '更换查看目录')),
          project && (signals.length || truncationNotes.length) ? h('div', { className: 'as-signals' },
            h('span', { className: 'as-signals-label' }, '识别到'),
            signalNodes, moreSignals,
            truncationNotes) : null);

        var autoStatus = '';
        var autoStatusWarn = false;
        if (project) {
          var autoErrors = project.errors || [];
          var autoDone = project.autoInstalled || [];
          var autoSkipped = project.skippedExisting || [];
          if (autoErrors.length) {
            autoStatusWarn = true;
            autoStatus = '上次自动安装有 ' + autoErrors.length + ' 项失败，将在下次打开项目会话时重试：' +
              autoErrors.slice(0, 2).map(function (e) { return (e.slug || '技能') + '（' + (e.message || '未知错误') + '）'; }).join('；') + (autoErrors.length > 2 ? '；…' : '');
          } else if (project.initialized && (autoDone.length || autoSkipped.length)) {
            var autoParts = [];
            if (autoDone.length) autoParts.push('首次打开已自动安装 ' + autoDone.length + ' 个技能');
            if (autoSkipped.length) autoParts.push(autoSkipped.length + ' 个技能已有自定义版本，保留原文件未覆盖');
            autoStatus = autoParts.join('；');
          } else if (!project.initialized && settings && settings.autoInstall) {
            autoStatus = '正在等待自动安装检查完成…';
          }
        }

        var autoCard = settings ? h('section', { className: 'as-surface as-auto', 'aria-label': '自动安装设置' },
          h('span', { className: 'as-auto-icon', 'aria-hidden': 'true' }, h(Icon, { name: 'shield', size: 19 })),
          h('div', { className: 'as-auto-text' },
            h('div', { className: 'as-auto-title' }, '新项目自动安装'),
            h('div', { className: 'as-auto-desc' }, '首次打开新项目时，按文件和技术栈匹配并安装推荐技能。只写入项目的 .dsh/skills/，不覆盖已有文件。'),
            autoStatus ? h('div', { className: 'as-auto-status' + (autoStatusWarn ? ' is-warn' : ''), role: 'status' }, autoStatus) : null),
          h('div', { className: 'as-auto-controls' },
            h(Toggle, {
              checked: !!settings.autoInstall, disabled: settingsBusy, label: '开启新项目自动安装',
              onChange: function (value) { updateSettings({ autoInstall: value }); },
            }),
            h('div', { className: 'as-auto-count' + (settings.autoInstall ? '' : ' is-disabled') },
              h('span', null, '自动安装'),
              h('div', { className: 'as-seg', role: 'group', 'aria-label': '自动安装数量' },
                [1, 2, 3].map(function (n) {
                  return h('button', {
                    key: n, type: 'button', 'aria-pressed': settings.autoMax === n,
                    'aria-label': '自动安装前 ' + n + ' 个推荐技能', disabled: settingsBusy || !settings.autoInstall,
                    onClick: function () { if (settings.autoMax !== n) updateSettings({ autoMax: n }); },
                  }, n);
                })),
              h('span', null, '个')))) : null;

        var recSection = project && recs.length ? h('section', { className: 'as-section', 'aria-label': '项目推荐' },
          h('div', { className: 'as-section-head' },
            h('div', { className: 'as-section-heading' },
              h('h2', { className: 'as-section-title', tabIndex: -1, 'data-as-focus': 'rec-heading' }, h(Icon, { name: 'sparkles', size: 17 }), '为这个项目推荐'),
              h('p', { className: 'as-section-sub' }, '根据项目文件与技术栈在本地匹配；只读取目录与清单，不上传代码。')),
            missingRecs.length ? h('button', {
              type: 'button', className: 'as-btn as-btn-primary', disabled: bulkBusy || !project,
              onClick: installRecommended,
            }, bulkBusy ? h(Spinner, { size: 13 }) : h(Icon, { name: 'plus', size: 14 }), bulkBusy ? '正在安装…' : '安装全部推荐（' + missingRecs.length + '）') : null),
          h('div', { className: 'as-rec-grid' }, recCards)) : null;

        function clearAllFilters() {
          setQuery('');
          setTab('all');
          setSourceFilter('all');
          setDivision('all');
        }

        var tabButtons = [
          { id: 'all', label: '全部技能', count: lib ? lib.total : 0 },
          { id: 'installed', label: '已安装', count: installedCount },
        ].map(function (t) {
          return h('button', {
            key: t.id, type: 'button', className: 'as-tab', 'aria-pressed': tab === t.id,
            onClick: function () { setTab(t.id); },
          }, t.label, h('span', { className: 'as-tab-count' }, t.count));
        });

        var sourceList = (lib && lib.sources) || [];
        var activeSource = null;
        for (var si = 0; si < sourceList.length; si += 1) if (sourceList[si].id === sourceFilter) activeSource = sourceList[si];
        var sourceTotal = activeSource ? activeSource.count : total;
        var sourceChips = [{ id: 'all', labelZh: '全部来源', count: total }].concat(sourceList).map(function (s) {
          return h('button', {
            key: 'source-' + s.id, type: 'button', className: 'as-div-chip', 'aria-pressed': sourceFilter === s.id,
            onClick: function () { setSourceFilter(s.id); setDivision('all'); },
          }, s.labelZh || s.label || s.name, h('span', { className: 'as-div-count' }, s.count));
        });

        var visibleDivisions = ((lib && lib.divisions) || []).filter(function (d) {
          return sourceFilter === 'all' || (d.source || 'agency') === sourceFilter;
        });
        var divisionChips = [h('button', {
          key: 'all', type: 'button', className: 'as-div-chip', 'aria-pressed': division === 'all', onClick: function () { setDivision('all'); },
        }, '全部领域', h('span', { className: 'as-div-count' }, sourceTotal))].concat(visibleDivisions.map(function (d) {
          return h('button', {
            key: d.id, type: 'button', className: 'as-div-chip', 'aria-pressed': division === d.id, title: d.label,
            onClick: function () { setDivision(d.id); },
          }, d.labelZh || d.label, h('span', { className: 'as-div-count' }, d.count));
        }));

        var toolbar = h('div', { className: 'as-toolbar' },
          h('div', { className: 'as-search-row' },
            h('div', { className: 'as-search' },
              h('span', { className: 'as-search-icon', 'aria-hidden': 'true' }, h(Icon, { name: 'search', size: 16 })),
              h('input', {
                className: 'as-input', type: 'search', value: query, 'aria-label': '搜索技能',
                placeholder: '搜索技能名、中文别名或关键词，比如「代码审查」「Godot」「存档」',
                onChange: function (event) { setQuery(event.target.value); },
              }),
              query ? h('button', { type: 'button', className: 'as-search-clear', 'aria-label': '清空搜索', onClick: function () { setQuery(''); } }, h(Icon, { name: 'x', size: 14 })) : null),
            h('div', { className: 'as-tabs', role: 'group', 'aria-label': '技能范围' }, tabButtons)),
          h('div', { className: 'as-divisions as-source-filters', role: 'group', 'aria-label': '按来源筛选' }, sourceChips),
          h('div', { className: 'as-divisions', role: 'group', 'aria-label': '按领域筛选' }, divisionChips));

        var emptyLibrary;
        if (tab === 'installed' && installedCount === 0) {
          emptyLibrary = h('div', { className: 'as-empty' },
            h('span', { className: 'as-empty-icon' }, h(Icon, { name: 'layers', size: 18 })),
            h('strong', null, '还没有安装任何技能'),
            h('p', null, activeFilters > 1 ? '当前还有其他筛选条件，清除后可以浏览全部技能。' : '从上面的推荐开始，或者浏览技能库，挑一个适合当前项目的技能。'),
            h('div', { className: 'as-empty-actions' },
              h('button', { type: 'button', className: 'as-btn as-btn-soft as-btn-sm', onClick: clearAllFilters }, '浏览全部技能')));
        } else {
          emptyLibrary = h('div', { className: 'as-empty' },
            h('span', { className: 'as-empty-icon' }, h(Icon, { name: 'search', size: 18 })),
            h('strong', null, '没有找到匹配的技能'),
            h('p', null, '试试更短的关键词、换一个中文说法，或清除来源 / 领域 / 已安装筛选。'),
            h('div', { className: 'as-empty-actions' },
              h('button', { type: 'button', className: 'as-btn as-btn-soft as-btn-sm', onClick: clearAllFilters }, '清除全部筛选')));
        }

        var noProjectHint = !project && payload && !error ? h('div', { className: 'as-banner', role: 'status', style: { borderColor: 'var(--as-border)', background: 'var(--as-surface)' } },
          h('span', { className: 'as-banner-text' }, h(Icon, { name: 'info', size: 15, strokeWidth: 1.8 }), h('span', null, '当前没有可用的项目会话，你仍然可以浏览技能库；安装前请先选择或指定一个项目目录。')),
          h('button', { type: 'button', className: 'as-btn as-btn-soft as-btn-sm', onClick: openPathDialog }, '选择目录')) : null;

        var librarySection = h('section', { className: 'as-section', 'aria-label': '浏览技能库' },
          h('div', { className: 'as-toolbar-wrap' },
            h('div', { className: 'as-section-head' },
              h('div', { className: 'as-section-heading' },
                h('h2', { className: 'as-section-title' }, h(Icon, { name: 'layers', size: 17 }), '浏览技能库'),
                h('p', { className: 'as-section-sub' }, total + ' 个技能，来自 Agency Agents 与 GameDev Skills；点击卡片可以查看完整原文。'))),
            toolbar),
          h('div', { className: 'as-result-row' },
            h('span', { role: 'status', 'aria-live': 'polite' }, activeFilters ? h('span', null, '找到 ', h('span', { className: 'as-result-strong' }, filtered.length), ' 个技能') : h('span', null, '共 ', h('span', { className: 'as-result-strong' }, total), ' 个技能，当前显示 ', h('span', { className: 'as-result-strong' }, Math.min(visible.length, filtered.length)))),
            activeFilters ? h('button', { type: 'button', className: 'as-filter-clear', onClick: clearAllFilters }, '清除筛选') : null),
          visible.length ? h('div', { className: 'as-grid' }, libraryCards) : emptyLibrary,
          filtered.length > shown ? h('div', { className: 'as-more' },
            h('button', { type: 'button', className: 'as-btn as-btn-ghost', onClick: function () { setShown(shown + PAGE_SIZE); } }, '显示更多（还有 ' + (filtered.length - shown) + ' 个）')) : null);

        var footnote = h('div', { className: 'as-footnote' },
          h('strong', null, '关于这些技能：'), ' 当前内置 ' + total + ' 个技能，来自 msitarzewski/agency-agents 与 gamedev-skills/awesome-gamedev-agent-skills。安装位置为当前项目的 .dsh/skills/<slug>/；GameDev 技能的随附参考文件、脚本和素材会一并安装。卸载只删除与内置版本一致的文件，修改过或自建的文件会保留。自动推荐完全在本地完成。');

        var detailNode = detail && !confirmUninstall ? h(DetailDialog, {
          meta: detail.meta, detail: detail, installed: installedSet.has(detail.meta.slug),
          action: actionFor(detail.meta.slug), canInstall: !!project,
          projectPath: project ? project.path : '',
          onClose: closeDetail,
          onRetry: retryDetail,
          onInstall: function () { installSlugs([detail.meta.slug]); },
          onRequestUninstall: function () { requestUninstall(detail.meta); },
        }) : null;

        var confirmNode = confirmUninstall ? h(ConfirmDialog, {
          meta: confirmUninstall, busy: confirmBusy, error: confirmError,
          onClose: function () { if (confirmBusy) return; setConfirmUninstall(null); setConfirmError(''); },
          onConfirm: function () { performUninstall(confirmUninstall.slug); },
        }) : null;

        var pathNode = pathOpen ? h(PathDialog, {
          currentPath: project ? project.path : '', value: pathDraft, busy: dialogBusy, error: dialogError,
          onChange: setPathDraft, onSubmit: submitPath,
          onFollow: function () { switchProject(''); },
          onClose: function () { if (dialogBusy) return; setPathOpen(false); setDialogError(''); },
        }) : null;

        var toastNode = toast ? h('div', {
          className: 'as-toast is-' + toast.kind, role: 'group', 'aria-label': '通知',
          onMouseEnter: function () { setToastPaused(true); }, onMouseLeave: function () { setToastPaused(false); },
          onFocus: function () { setToastPaused(true); }, onBlur: function () { setToastPaused(false); },
        }, h(Icon, { name: toast.kind === 'success' || toast.kind === 'info' ? 'check' : toast.kind === 'error' ? 'alert' : 'info', size: 15 }), h('span', null, toast.text),
        h('button', {
          type: 'button', className: 'as-toast-close', 'aria-label': '关闭通知',
          onClick: function () { setToast(null); setToastPaused(false); },
        }, h(Icon, { name: 'x', size: 14 }))) : null;

        // Persistent live regions make announcements reliable even though the visual
        // toast is mounted/unmounted per message. Errors are assertive; all else polite.
        var liveNodes = h('div', null,
          h('div', { className: 'as-sr', role: 'alert', 'aria-live': 'assertive', 'aria-atomic': 'true' }, toast && toast.kind === 'error' ? toast.text : ''),
          h('div', { className: 'as-sr', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' }, toast && toast.kind !== 'error' ? toast.text : ''));

        return h('div', { className: 'as-root', style: rootStyle },
          h('div', { className: 'as-scroll' },
            h('div', { className: 'as-inner' },
              hero,
              errorBanner,
              noProjectHint,
              projectCard,
              autoCard,
              recSection,
              librarySection,
              footnote)),
          h('span', { id: 'as-project-needed', className: 'as-sr' }, '请先选择项目目录，再安装技能。'),
          detailNode,
          confirmNode,
          pathNode,
          toastNode,
          liveNodes);
      }

      /* ------------------------------------------------------------------ *
       * Plugin entry
       * ------------------------------------------------------------------ */

      function apply(ctx) {
        ctx.slots.inject('main', function* () {
          yield ctx.slots.register({ name: 'main', key: PANEL_KEY }, AgencySkillsPanel);
        });
        ctx.slots.inject('sidebar.panellist', function* () {
          yield ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_KEY, order: 20, label: '技能库' }, SidebarIcon);
        });
      }

      return {
        name: 'agency-skills',
        inject: ['slots', 'layout'],
        apply: apply,
        internals: {
          PANEL_KEY: PANEL_KEY, API_PREFIX: API_PREFIX, STORAGE_KEY: STORAGE_KEY,
          hostTopClearance: hostTopClearance, promptBody: promptBody, isAbsoluteInput: isAbsoluteInput, searchScore: searchScore,
          AgencySkillsPanel: AgencySkillsPanel, SidebarIcon: SidebarIcon, SkillCard: SkillCard,
          Icon: Icon, Toggle: Toggle,
        },
      };
    },
  });
})();
