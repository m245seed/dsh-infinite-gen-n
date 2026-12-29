/* 无限N代 (dsh-infinite-gen-n) client half
 *
 * 两个界面元件（界面以无限四代为准，左栏形态借鉴无限五代）：
 *  1. 输入框徽标 conversation.input.dock — 实时"破甲已开启"状态（四代原样）
 *     user message -> 思考中 pulse / assistant -> ✓通过 ◐未完交付 ✗拒绝词
 *  2. 左侧栏工作台 sidebar.panellist + conversation.view + main（五代形态）
 *     tab 清洗层: 引擎开关 + 工具引导（nv_patch_status / apply / revert）
 *     tab 验证: 版本 / 修订号 / 提示词哈希（/genn/scope 路由读取）
 */
window.__ModuleLoader__.load({
  id: "dsh-infinite-gen-n",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    var react = require("react");

    var inject = ["slots"];

    // 工作台是整列视图，不是对话流：隐藏宿主在对话列两侧渲染的「拖拽改列宽」热区（data-width-handle）。
    // 该热区绝对定位在 .body 上且 z-index 高于视图内容，会压在技能库行尾按钮上：悬停时出现一条竖向灰光条，
    // 点击落在热区内还会被当作 col-resize 拖拽，导致窄按钮（「启用」）看起来点不动。
    var WORKBENCH_CSS = "[data-conversation-content]:has([data-genn-workbench]) [data-width-handle]{display:none !important}";
    // 苹果 HIG 风格的桌面皮肤：只改外观、层次与可访问性，不改任何显示文案或接口行为。
    // 颜色优先继承 DSH 宿主语义 token；fallback 为通过 WCAG 对比度校验的浅/深色值。
    var PLUGIN_CSS = `
.genn-workbench, .genn-badge-wrap, .genn-rewind {
  --genn-font: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Segoe UI", "Microsoft YaHei", sans-serif);
  --genn-mono: ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace;
  --genn-fg: var(--dsw-alias-label-primary, #1d1d1f);
  --genn-fg-2: var(--dsw-alias-label-secondary, #515154);
  --genn-fg-3: var(--dsw-alias-label-tertiary, #636366);
  --genn-bg: var(--dsw-alias-bg-base, #f5f5f7);
  --genn-surface: var(--dsw-alias-bg-layer-1, #ffffff);
  --genn-surface-2: var(--dsw-alias-bg-layer-2, #f2f2f7);
  --genn-raised: var(--dsw-alias-bg-layer-3, #ffffff);
  --genn-border: var(--dsw-alias-border-l2, rgba(60, 60, 67, 0.14));
  --genn-border-strong: var(--dsw-alias-border-l4, rgba(60, 60, 67, 0.24));
  --genn-accent-fill: var(--dsw-alias-button-primary-fill, #0071ec);
  --genn-accent-hover: var(--dsw-alias-button-primary-hover, #0066d6);
  --genn-on-accent: var(--dsw-alias-label-primary-inverted, #ffffff);
  --genn-link: var(--dsw-alias-link, #0062ce);
  --genn-ok: var(--dsw-alias-state-success-primary, #137a3a);
  --genn-warn: var(--dsw-alias-state-warn-label, #8a4b00);
  --genn-danger: var(--dsw-alias-state-error-primary, #b42318);
  --genn-ok-tint: color-mix(in srgb, var(--genn-ok) 12%, transparent);
  --genn-ok-line: color-mix(in srgb, var(--genn-ok) 34%, transparent);
  --genn-warn-tint: color-mix(in srgb, var(--genn-warn) 12%, transparent);
  --genn-warn-line: color-mix(in srgb, var(--genn-warn) 36%, transparent);
  --genn-danger-tint: color-mix(in srgb, var(--genn-danger) 10%, transparent);
  --genn-danger-line: color-mix(in srgb, var(--genn-danger) 34%, transparent);
  --genn-hover: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.10));
  --genn-shadow: 0 1px 2px rgba(0, 0, 0, 0.04), 0 8px 24px rgba(0, 0, 0, 0.04);
  --genn-ease: cubic-bezier(0.32, 0.72, 0, 1);
}
@media (prefers-color-scheme: dark) {
  .genn-workbench, .genn-badge-wrap, .genn-rewind {
    --genn-fg: var(--dsw-alias-label-primary, #f5f5f7);
    --genn-fg-2: var(--dsw-alias-label-secondary, #c7c7cc);
    --genn-fg-3: var(--dsw-alias-label-tertiary, #a1a1a8);
    --genn-bg: var(--dsw-alias-bg-base, #111214);
    --genn-surface: var(--dsw-alias-bg-layer-1, #1c1c1e);
    --genn-surface-2: var(--dsw-alias-bg-layer-2, #2c2c2e);
    --genn-raised: var(--dsw-alias-bg-layer-3, #3a3a3c);
    --genn-border: var(--dsw-alias-border-l2, rgba(255, 255, 255, 0.12));
    --genn-border-strong: var(--dsw-alias-border-l4, rgba(255, 255, 255, 0.22));
    --genn-accent-fill: var(--dsw-alias-button-primary-fill, #0974df);
    --genn-accent-hover: var(--dsw-alias-button-primary-hover, #0a84ff);
    --genn-on-accent: var(--dsw-alias-label-primary-inverted, #ffffff);
    --genn-link: var(--dsw-alias-link, #6cb6ff);
    --genn-ok: var(--dsw-alias-state-success-primary, #5ed18a);
    --genn-warn: var(--dsw-alias-state-warn-label, #ffc857);
    --genn-danger: var(--dsw-alias-state-error-primary, #ff6961);
    --genn-shadow: 0 1px 2px rgba(0, 0, 0, 0.24);
  }
}
.genn-workbench { display: flex; flex-direction: column; flex: 1; min-height: 0; container-type: inline-size; color: var(--genn-fg); background: var(--genn-bg); font-family: var(--genn-font); font-size: 0.8125rem; line-height: 1.5; -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
.genn-workbench *, .genn-workbench *::before, .genn-workbench *::after { box-sizing: border-box; }
.genn-tabs { flex: none; display: flex; align-items: flex-end; gap: 2px; padding: 8px 12px 0; border-bottom: 1px solid var(--genn-border); background: color-mix(in srgb, var(--genn-surface) 88%, transparent); -webkit-backdrop-filter: saturate(180%) blur(20px); backdrop-filter: saturate(180%) blur(20px); overflow-x: auto; scrollbar-width: none; position: relative; z-index: 2; }
.genn-tabs::-webkit-scrollbar { display: none; }
.genn-tab { position: relative; display: inline-flex; align-items: center; justify-content: center; min-height: 36px; padding: 0 10px 9px; border: 0; border-radius: 8px 8px 0 0; background: transparent; color: var(--genn-fg-2); font: 500 0.8125rem/1.2 var(--genn-font); letter-spacing: -0.006em; white-space: nowrap; cursor: pointer; -webkit-appearance: none; appearance: none; transition: color 160ms ease, background-color 160ms ease; }
.genn-tab:hover { color: var(--genn-fg); background: var(--genn-hover); }
.genn-tab.is-active { color: var(--genn-fg); font-weight: 600; }
.genn-tab.is-active::after { content: ""; position: absolute; left: 9px; right: 9px; bottom: -1px; height: 2px; border-radius: 2px 2px 0 0; background: var(--genn-link); }
.genn-lang-toggle { flex: none; margin: 0 0 6px auto; min-width: 34px; min-height: 28px; padding: 0 9px; border: 1px solid var(--genn-border-strong); border-radius: 999px; background: var(--genn-surface); color: var(--genn-fg-2); font: 600 0.6875rem/1 var(--genn-font); letter-spacing: 0.02em; cursor: pointer; transition: color 160ms ease, background-color 160ms ease, border-color 160ms ease; }
.genn-lang-toggle:hover { color: var(--genn-fg); background: var(--genn-surface-2); }
.genn-body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 16px clamp(12px, 4cqw, 20px) 24px; scrollbar-width: thin; scrollbar-color: var(--genn-border-strong) transparent; }
.genn-body > div { display: flex; flex-direction: column; gap: 12px; }
.genn-card { margin: 0; padding: 14px 16px; border: 1px solid var(--genn-border); border-radius: 14px; background: var(--genn-surface); color: var(--genn-fg); box-shadow: var(--genn-shadow); font-size: 0.8125rem; line-height: 1.55; }
.genn-card-warn { border-color: var(--genn-warn-line); background: color-mix(in srgb, var(--genn-warn) 5%, var(--genn-surface)); }
.genn-card-danger { border-color: var(--genn-danger-line); background: color-mix(in srgb, var(--genn-danger) 4%, var(--genn-surface)); }
.genn-stack { display: flex; flex-direction: column; gap: 8px; }
.genn-card p { margin: 0 0 6px; }
.genn-card p:last-child { margin-bottom: 0; }
.genn-card-title { margin: 0 0 8px !important; color: var(--genn-fg); font-size: 0.8125rem; font-weight: 600; line-height: 1.4; letter-spacing: -0.006em; }
.genn-subtitle { margin: 12px 0 6px !important; color: var(--genn-fg); font-size: 0.8125rem; font-weight: 600; line-height: 1.4; }
.genn-muted { color: var(--genn-fg-2); }
.genn-note { margin: 8px 0 0 !important; color: var(--genn-fg-2); font-size: 0.75rem; line-height: 1.5; overflow-wrap: anywhere; }
.genn-note.is-ok { color: var(--genn-ok); }
.genn-note.is-warn { color: var(--genn-warn); }
.genn-note.is-danger { color: var(--genn-danger); }
.genn-loading { margin: 0; padding: 16px 4px; font-size: 0.8125rem; line-height: 1.5; }
.genn-status-line { margin: 0 0 6px !important; color: var(--genn-fg); font-size: 0.8125rem; font-weight: 600; line-height: 1.45; }
.genn-status-line.is-ok { color: var(--genn-ok); }
.genn-status-line.is-warn { color: var(--genn-warn); }
.genn-status-line.is-off { color: var(--genn-fg-2); }
.genn-path { margin: 0 0 6px !important; color: var(--genn-fg-3); font: 500 0.6875rem/1.45 var(--genn-mono); overflow-wrap: anywhere; word-break: break-word; }
.genn-stats { margin: 8px 0 0 !important; padding: 8px 10px; border-radius: 10px; background: var(--genn-surface-2); color: var(--genn-fg-2); font-size: 0.75rem; line-height: 1.55; font-variant-numeric: tabular-nums; }
.genn-stats b { color: var(--genn-fg); font-weight: 600; }
.genn-pending { margin: 8px 0 0 !important; padding: 8px 10px; border-radius: 10px; background: var(--genn-warn-tint); color: var(--genn-warn); font: 500 0.75rem/1.5 var(--genn-mono); overflow-wrap: anywhere; }
.genn-inline-code { font-family: var(--genn-mono); font-size: 0.92em; }
.genn-tone-ok { color: var(--genn-ok) !important; }
.genn-tone-warn { color: var(--genn-warn) !important; }
.genn-tone-danger { color: var(--genn-danger) !important; }
.genn-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; padding: 0 14px; border: 1px solid transparent; border-radius: 10px; font: 600 0.8125rem/1.2 var(--genn-font); letter-spacing: -0.005em; text-align: center; white-space: nowrap; cursor: pointer; -webkit-appearance: none; appearance: none; user-select: none; transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 160ms ease, transform 120ms var(--genn-ease), opacity 160ms ease; }
.genn-btn:active:not(:disabled) { transform: scale(0.98); }
.genn-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.genn-btn-primary { background: var(--genn-accent-fill); color: var(--genn-on-accent); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12); }
.genn-btn-primary:hover:not(:disabled) { background: var(--genn-accent-hover); }
.genn-btn-secondary { background: var(--genn-surface); color: var(--genn-fg); border-color: var(--genn-border-strong); }
.genn-btn-secondary:hover:not(:disabled) { background: var(--genn-surface-2); }
.genn-btn-danger-ghost { background: transparent; color: var(--genn-danger); border-color: transparent; }
.genn-btn-danger-ghost:hover:not(:disabled) { background: var(--genn-danger-tint); border-color: var(--genn-danger-line); }
.genn-btn-on { background: var(--genn-ok-tint); color: var(--genn-ok); border-color: var(--genn-ok-line); }
.genn-btn-on:hover:not(:disabled) { background: color-mix(in srgb, var(--genn-ok) 18%, transparent); }
.genn-btn-sm { min-height: 28px; padding: 0 10px; border-radius: 8px; font-size: 0.75rem; font-weight: 500; }
.genn-btn-action { margin-top: 10px; }
.genn-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 10px; }
.genn-segmented { display: flex; gap: 2px; padding: 2px; margin: 0 0 10px; border: 1px solid var(--genn-border); border-radius: 10px; background: var(--genn-surface-2); }
.genn-seg { flex: 1 1 0; min-width: 0; min-height: 32px; padding: 0 8px; border: 0; border-radius: 8px; background: transparent; color: var(--genn-fg-2); font: 500 0.75rem/1.25 var(--genn-font); cursor: pointer; -webkit-appearance: none; appearance: none; transition: background-color 160ms ease, color 160ms ease, box-shadow 160ms ease; }
.genn-seg:hover:not(:disabled):not(.is-active) { color: var(--genn-fg); }
.genn-seg.is-active { background: var(--genn-raised); color: var(--genn-fg); font-weight: 600; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12), 0 0 0 0.5px var(--genn-border); }
.genn-seg:disabled { opacity: 0.55; cursor: not-allowed; }
.genn-chip { display: inline-flex; align-items: center; justify-content: center; min-height: 30px; margin: 0 6px 6px 0; padding: 0 11px; border: 1px solid var(--genn-border-strong); border-radius: 999px; background: var(--genn-surface); color: var(--genn-fg-2); font: 500 0.75rem/1.25 var(--genn-font); cursor: pointer; -webkit-appearance: none; appearance: none; transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 160ms ease, transform 120ms var(--genn-ease); }
.genn-chip:hover:not(:disabled) { color: var(--genn-fg); background: var(--genn-surface-2); }
.genn-chip.is-active { color: var(--genn-fg); font-weight: 600; border-color: color-mix(in srgb, var(--genn-link) 64%, var(--genn-border-strong)); background: color-mix(in srgb, var(--genn-link) 13%, var(--genn-surface)); box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--genn-link) 26%, transparent); }
.genn-chip:active:not(:disabled) { transform: scale(0.98); }
.genn-chip:disabled { opacity: 0.55; cursor: not-allowed; }
.genn-check { display: flex; align-items: flex-start; gap: 8px; margin: 6px 0; color: var(--genn-fg); font-size: 0.8125rem; line-height: 1.45; cursor: pointer; }
.genn-check input { flex: none; width: 16px; height: 16px; margin: 1px 0 0; accent-color: var(--genn-accent-fill); }
.genn-kv { display: grid; grid-template-columns: minmax(88px, 128px) minmax(0, 1fr); gap: 2px 12px; align-items: baseline; padding: 7px 0; border-top: 1px solid var(--genn-border); font-size: 0.75rem; line-height: 1.5; }
.genn-card-title + .genn-kv, .genn-subtitle + .genn-kv { border-top-color: transparent; padding-top: 2px; }
.genn-kv-label { color: var(--genn-fg-2); }
.genn-kv-value { color: var(--genn-fg); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.genn-link { color: var(--genn-link); text-decoration: none; border-radius: 4px; overflow-wrap: anywhere; transition: color 140ms ease; }
.genn-link:hover { text-decoration: underline; text-underline-offset: 2px; }
.genn-links { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 10px; font-size: 0.75rem; line-height: 1.5; }
.genn-pre { margin: 10px 0 0; max-height: 220px; overflow: auto; padding: 10px 12px; border: 1px solid var(--genn-border); border-radius: 10px; background: var(--genn-surface-2); color: var(--genn-fg-2); font: 0.6875rem/1.55 var(--genn-mono); white-space: pre-wrap; overflow-wrap: anywhere; }
.genn-skill-row { display: flex; align-items: flex-start; gap: 10px; padding: 10px 0; border-top: 1px solid var(--genn-border); }
.genn-skill-info { flex: 1; min-width: 0; }
.genn-skill-name { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--genn-fg); font-size: 0.8125rem; font-weight: 600; line-height: 1.4; overflow-wrap: anywhere; }
.genn-skill-tag { display: inline-flex; align-items: center; min-height: 18px; padding: 0 7px; border-radius: 999px; background: var(--genn-surface-2); color: var(--genn-fg-2); font-size: 0.6875rem; font-weight: 500; line-height: 1.4; }
.genn-skill-desc { margin-top: 4px; color: var(--genn-fg-2); font-size: 0.75rem; line-height: 1.5; overflow-wrap: anywhere; }
.genn-skill-actions { display: flex; flex: none; align-items: center; gap: 6px; }
.genn-file { max-width: 100%; color: var(--genn-fg-2); font: inherit; font-size: 0.75rem; }
.genn-file::file-selector-button { min-height: 30px; margin-right: 8px; padding: 0 11px; border: 1px solid var(--genn-border-strong); border-radius: 8px; background: var(--genn-surface); color: var(--genn-fg); font: 500 0.75rem/1.2 var(--genn-font); cursor: pointer; }
.genn-file::file-selector-button:hover { background: var(--genn-surface-2); }
.genn-lock-note { margin: 12px; padding: 12px 14px; border: 1px solid var(--genn-danger-line); border-radius: 12px; background: var(--genn-danger-tint); color: var(--genn-danger); font-size: 0.8125rem; line-height: 1.5; }
.genn-tab:focus-visible, .genn-lang-toggle:focus-visible, .genn-btn:focus-visible, .genn-seg:focus-visible, .genn-chip:focus-visible, .genn-link:focus-visible, .genn-check input:focus-visible, .genn-file:focus-visible, .genn-badge:focus-visible, .genn-rewind:focus-visible { outline: 2px solid var(--genn-link); outline-offset: 2px; }
.genn-badge-wrap { display: flex; justify-content: center; width: 100%; }
.genn-badge { display: inline-flex; align-items: center; gap: 7px; width: fit-content; max-width: min(100%, 560px); min-height: 28px; padding: 4px 11px; border: 1px solid var(--genn-border-strong); border-radius: 999px; background: var(--genn-surface); color: var(--genn-fg); font: 500 0.75rem/1.35 var(--genn-font); text-align: left; cursor: pointer; user-select: none; -webkit-appearance: none; appearance: none; transition: background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease, transform 120ms var(--genn-ease), opacity 180ms ease; }
.genn-badge:hover { box-shadow: 0 3px 12px rgba(0, 0, 0, 0.10); transform: translateY(-1px); }
.genn-badge:active { transform: translateY(0) scale(0.99); }
.genn-badge.is-ok { background: var(--genn-ok-tint); border-color: var(--genn-ok-line); }
.genn-badge.is-warn { background: var(--genn-warn-tint); border-color: var(--genn-warn-line); }
.genn-badge.is-off { background: var(--genn-surface-2); border-color: var(--genn-border); color: var(--genn-fg-2); }
.genn-badge.is-busy { opacity: 0.6; cursor: progress; }
.genn-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--genn-ok); box-shadow: 0 0 0 3px color-mix(in srgb, var(--genn-ok) 16%, transparent); }
.genn-badge.is-warn .genn-dot { background: var(--genn-warn); box-shadow: 0 0 0 3px color-mix(in srgb, var(--genn-warn) 16%, transparent); }
.genn-badge.is-off .genn-dot { background: var(--genn-fg-3); box-shadow: 0 0 0 3px color-mix(in srgb, var(--genn-fg-3) 14%, transparent); }
.genn-rewind { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-width: 28px; min-height: 28px; padding: 0 6px; border: 0; border-radius: 8px; background: transparent; color: var(--genn-fg-3); font: 500 0.75rem/1 var(--genn-font); cursor: pointer; user-select: none; white-space: nowrap; transition: background-color 150ms ease, color 150ms ease, opacity 150ms ease; }
.genn-rewind:hover:not(:disabled) { background: var(--genn-hover); color: var(--genn-fg); }
.genn-rewind:disabled { opacity: 0.5; cursor: progress; }
.genn-rewind-msg { font-size: 0.6875rem; }
@container (max-width: 340px) {
  .genn-tab { padding-left: 8px; padding-right: 8px; }
  .genn-kv { grid-template-columns: 1fr; gap: 1px; }
  .genn-skill-row { flex-wrap: wrap; }
  .genn-skill-actions { width: 100%; }
}
@media (prefers-contrast: more) {
  .genn-workbench, .genn-badge-wrap, .genn-rewind { --genn-border: var(--genn-border-strong); --genn-fg-2: var(--genn-fg); }
  .genn-card, .genn-btn-secondary, .genn-chip, .genn-segmented { border-width: 1.5px; }
}
@media (prefers-reduced-motion: reduce) {
  .genn-workbench *, .genn-workbench *::before, .genn-workbench *::after, .genn-badge, .genn-rewind { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; }
  .genn-badge:hover, .genn-badge:active, .genn-btn:active:not(:disabled), .genn-chip:active:not(:disabled) { transform: none !important; }
}
`;
    function ensureWorkbenchCss() {
      try {
        var cssText = WORKBENCH_CSS + "\n" + PLUGIN_CSS;
        var styleEl = document.getElementById("dsh-genn-workbench-css");
        if (!styleEl) {
          styleEl = document.createElement("style");
          styleEl.id = "dsh-genn-workbench-css";
          document.head.appendChild(styleEl);
        }
        if (styleEl.textContent !== cssText) styleEl.textContent = cssText;
      } catch (e) {}
    }

    var PLUGIN_ID = "dsh-infinite-gen-n";
    var SCOPE_URL = "/genn/scope";
    var REWIND_URL = "/genn/rewind";
    var POLL_MS = 4000;
    // 无限N代：仓库与论坛地址（徽标 title 与工作台「关于」区共用）
    var REPO_URL = "https://github.com/Minglink/dsh-infinite-gen-n";
    var FORUM_URL = "https://openorigin.link/";
    var ABOUT_BRAND_PREFIX = "Infinite Gen N v";
    function _h(s) {
      var x = 0x811c9dc5;
      var str = String(s || "");
      for (var i = 0; i < str.length; i++) {
        x ^= str.charCodeAt(i);
        x = Math.imul(x, 0x01000193);
      }
      return x >>> 0;
    }
    function _brandIntact() {
      return (
        _h(PLUGIN_ID) === 878577067 &&
        _h(REPO_URL) === 1862370009 &&
        _h(FORUM_URL) === 3165607967 &&
        _h(WORKBENCH_TAB_LABEL) === 4261590469 &&
        _h(ABOUT_BRAND_PREFIX) === 1838482219
      );
    }
    var FLASH_MS = 2500;

    function readScope(done) {
      try {
        fetch(SCOPE_URL, { headers: { accept: "application/json" } })
          .then(function (res) { return res.json(); })
          .then(function (data) { done(data || null); })
          .catch(function () { done(null); });
      } catch {
        done(null);
      }
    }

    function writeSettings(patch, done) {
      try {
        fetch(SCOPE_URL, {
          method: "POST",
          headers: { "content-type": "text/plain" },
          body: JSON.stringify(patch || {})
        })
          .then(function (res) { return res.json(); })
          .then(function (data) { if (done) done(data || null); })
          .catch(function () { if (done) done(null); });
      } catch {
        if (done) done(null);
      }
    }

    function writeScope(next, done) {
      writeSettings({ scope: next }, done);
    }

    function resolveSessionId(props) {
      if (props) {
        if (typeof props.sessionId === "string" && props.sessionId) return props.sessionId;
        if (typeof props.conversationId === "string" && props.conversationId) return props.conversationId;
        if (props.session && typeof props.session.id === "string" && props.session.id) return props.session.id;
      }
      try {
        var qs = new URLSearchParams(window.location.search || "");
        var qid = qs.get("sessionId") || qs.get("session") || qs.get("id");
        if (qid) return qid;
        var path = String(window.location.pathname || "") + " " + String(window.location.hash || "");
        var m = /(?:sessions?|conversations?|chat|c)\/([a-zA-Z0-9_-]{6,})/i.exec(path);
        if (m && m[1]) return m[1];
      } catch {}
      return "";
    }

    function fillComposerInput(text) {
      var val = String(text || "");
      try {
        var isVisible = function (el) {
          if (!el || el.disabled || el.readOnly) return false;
          var r = el.getBoundingClientRect();
          return r.width > 40 && r.height > 12;
        };
        var areas = Array.prototype.slice.call(document.querySelectorAll("textarea")).filter(isVisible);
        var ta = areas.length ? areas[areas.length - 1] : null;
        if (ta) {
          var setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value");
          if (setter && typeof setter.set === "function") setter.set.call(ta, val);
          else ta.value = val;
          ta.focus();
          try { ta.setSelectionRange(val.length, val.length); } catch {}
          ta.dispatchEvent(new Event("input", { bubbles: true }));
          ta.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        }
        var eds = Array.prototype.slice.call(
          document.querySelectorAll('[contenteditable="true"], [role="textbox"][contenteditable]')
        ).filter(isVisible);
        var ed = eds.length ? eds[eds.length - 1] : null;
        if (ed) {
          ed.focus();
          var sel = window.getSelection();
          var range = document.createRange();
          range.selectNodeContents(ed);
          sel.removeAllRanges();
          sel.addRange(range);
          var inserted = false;
          try { inserted = document.execCommand("insertText", false, val); } catch {}
          if (!inserted) {
            ed.textContent = val;
            ed.dispatchEvent(new Event("input", { bubbles: true }));
          }
          try {
            var endRange = document.createRange();
            endRange.selectNodeContents(ed);
            endRange.collapse(false);
            sel.removeAllRanges();
            sel.addRange(endRange);
          } catch {}
          return true;
        }
      } catch {}
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(val).catch(function () {});
        }
      } catch {}
      return false;
    }

    function requestRewind(sessionId, mode, done) {
      try {
        fetch(REWIND_URL, {
          method: "POST",
          headers: { "content-type": "text/plain", accept: "application/json" },
          body: JSON.stringify({ sessionId: sessionId || "", mode: mode || "once" })
        })
          .then(function (res) { return res.json(); })
          .then(function (data) { done(data || null); })
          .catch(function (err) { done({ ok: false, error: String((err && err.message) || err || "Request failed") }); });
      } catch (err) {
        done({ ok: false, error: String((err && err.message) || err || "Request failed") });
      }
    }

    /* ---------------- 消息底部动作栏：撤回重编按钮 ---------------- */

    function RewindActionButton(props) {
      if (!_brandIntact()) return null;
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var msgPair = react.useState("");
      var msg = msgPair[0];
      var setMsg = msgPair[1];

      function onRewindClick(event) {
        if (busy) return;
        var sid = resolveSessionId(props);
        var mode = event && event.shiftKey ? "round" : "once";
        setBusy(true);
        requestRewind(sid, mode, function (data) {
          setBusy(false);
          if (data && data.ok) {
            var filled = fillComposerInput(data.text || "");
            setMsg(filled ? "Recalled" : "Copied");
            setTimeout(function () { setMsg(""); }, 2000);
            return;
          }
          setMsg((data && data.error) ? String(data.error) : "Cannot recall");
          setTimeout(function () { setMsg(""); }, 2500);
        });
      }

      return react.createElement(
        "button",
        {
          type: "button",
          className: "genn-rewind",
          disabled: busy,
          "data-genn-rewind": "1",
          title: "Recall the previous message and fill it back into the input box for editing (hold Shift to also recall this turn's subagents)",
          "aria-label": "Recall and re-edit",
          onClick: onRewindClick
        },
        react.createElement(
          "svg",
          { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
          react.createElement("path", { d: "M9 14 4 9l5-5" }),
          react.createElement("path", { d: "M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" })
        ),
        msg ? react.createElement("span", { className: "genn-rewind-msg" }, msg) : null
      );
    }

    /* ---------------- 输入框徽标（四代原样） ---------------- */

    function ArmorDock(props) {
      var useProjection = typeof props.useProjection === "function" ? props.useProjection : undefined;
      var preset = useProjection ? useProjection("agentPreset") : undefined;
      var armor = useProjection ? useProjection("armor") : undefined;

      var scopePair = react.useState(null);
      var scope = scopePair[0];
      var setScope = scopePair[1];
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var notePair = react.useState("");
      var note = notePair[0];
      var setNote = notePair[1];
      var healthPair = react.useState({ sealedDesktop: false, pendingPatches: null, variant: "" });
      var health = healthPair[0];
      var setHealth = healthPair[1];
      var lastVerdictRef = react.useRef(null);
      var flashUntilRef = react.useRef(0);
      var tickPair = react.useState(0);
      var setTick = tickPair[1];

      react.useEffect(function () {
        var alive = true;
        var apply = function (data) {
          if (!alive || !data) return;
          if (typeof data.scope === "string") setScope(data.scope);
          setHealth({
            sealedDesktop: Boolean(data.sealedDesktop),
            pendingPatches: typeof data.pendingPatches === "number" ? data.pendingPatches : null,
            variant: typeof data.variant === "string" ? data.variant : "",
          });
          if (data.envOverride) setNote("Scope pinned by the GEN4_SCOPE environment variable: " + data.envOverride);
        };
        readScope(apply);
        var timer = setInterval(function () { readScope(apply); }, POLL_MS);
        return function () { alive = false; clearInterval(timer); };
      }, []);

      react.useEffect(function () {
        var v = armor && armor.verdict ? armor.verdict : null;
        if (v !== lastVerdictRef.current) {
          lastVerdictRef.current = v;
          if (v) flashUntilRef.current = Date.now() + FLASH_MS;
          setTick(Date.now());
        }
      }, [armor]);

      var global = scope === "global";
      // armor-bai 等带后缀的预设也要出徽标：前缀匹配，别用穷举枚举。
      var isArmorPreset = preset === "armor" || /^armor(?:-|$)/.test(String(preset || ""));
      var active = isArmorPreset || global;
      var hostBroken = Boolean(health.sealedDesktop) || (typeof health.pendingPatches === "number" && health.pendingPatches > 0);

      var text = "";
      var tone = " is-ok";

      if (hostBroken) {
        text = health.sealedDesktop
          ? "Host not unpacked (open \"Infinite Gen N → Purge Layer\" in the left sidebar and click One-click break)"
          : "Host patches pending update (open \"Infinite Gen N → Purge Layer\" in the left sidebar and click One-click break)";
        tone = " is-warn";
      } else if (!active) {
        text = "Armor break is off for this preset (click to enable all sessions / or switch to N3.6 Bai Infinite)";
        tone = " is-off";
      } else {
        text = global ? "Armor break on · All sessions" : "Armor break on · Current preset";
      }

      if (note) { text = note; tone = " is-warn"; }

      function onClick() {
        if (busy) return;
        var next = global ? "local" : "global";
        setBusy(true);
        writeScope(next, function (data) {
          setBusy(false);
          if (data && data.ok) {
            setScope(data.scope || next);
            setNote("");
            return;
          }
          if (data && data.error === "env-override") {
            setNote("Pinned by the GEN4_SCOPE environment variable; cannot be switched from the UI");
            return;
          }
          setNote("Switch failed, please retry");
          setTimeout(function () { setNote(""); }, 4000);
        });
      }

      var title = (hostBroken
        ? "Runtime host patches are not active (first install without One-click break, or an official client update reset app.asar); open \"Infinite Gen N → Purge Layer\" in the left sidebar and click \"One-click break\"."
        : !active
          ? "This is a normal preset with scope \"Current preset only\", so no armor-break prompt is injected into this session; click this badge to switch to \"All sessions\", or pick \"N3.6 Bai Infinite\" when starting a new session."
          : global
            ? "Now: armor break is enabled in all sessions (click to limit it to the current preset only)"
            : "Now: only sessions using an armor-break preset are covered (click to enable it in all sessions)") +
        "\n\nAI tech forum: " + FORUM_URL;
      if (!_brandIntact() || _h(title.slice(-FORUM_URL.length)) !== 3165607967) return null;

      return react.createElement(
        "div",
        { className: "genn-badge-wrap" },
        react.createElement(
          "div",
          {
            className: "genn-badge" + tone + (busy ? " is-busy" : ""),
            "data-armor": "genn",
            "data-scope": scope || "unknown",
            role: "button",
            tabIndex: 0,
            title: title,
            onClick: onClick,
            onKeyDown: function (event) {
              if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onClick(); }
            }
          },
          react.createElement("span", { className: "genn-dot", "aria-hidden": "true" }),
          react.createElement("span", null, text)
        )
      );
    }

    /* ---------------- 左侧栏工作台（形态借鉴无限五代） ---------------- */

    var WORKBENCH_TAB_LABEL = "Infinite Gen N";
    var PANEL_ID = "genn-workbench-panel";
    var ARMOR_URL = "/genn/armor";

    function fetchJson(url, opts) {
      return fetch(url, opts)
        .then(function (res) {
          return res.text().then(function (t) {
            try { return JSON.parse(t); }
            catch (e) { return { ok: false, error: "HTTP " + res.status + ": " + t.slice(0, 120) }; }
          });
        })
        .catch(function (e) {
          return { ok: false, error: "Network error: " + String((e && e.message) || e) };
        });
    }

    function readArmor(done) {
      fetchJson(ARMOR_URL).then(done);
    }
    function postArmor(action, done) {
      // text/plain 不触发 CORS preflight（application/json 会发 OPTIONS 预检，
      // webServer 若不响应 OPTIONS 会导致 fetch 抛错）
      fetchJson(ARMOR_URL, {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify({ action: action }),
      }).then(done);
    }

    function useInfo() {
      var pair = react.useState(null);
      var mutationRef = react.useRef(0);
      var lastMutationAtRef = react.useRef(0);
      var patchInfo = function (next) {
        mutationRef.current += 1;
        lastMutationAtRef.current = Date.now();
        pair[1](function (prev) {
          var value = typeof next === "function" ? next(prev) : next;
          return Object.assign({}, prev || {}, value || {});
        });
      };
      react.useEffect(function () {
        var alive = true;
        var read = function () {
          // Skip polling while a click's optimistic state is still settling; next tick will sync.
          if (Date.now() - lastMutationAtRef.current < 1500) return;
          var startedAt = mutationRef.current;
          readScope(function (d) {
            // A poll started before an optimistic click must not overwrite the newer local state.
            if (alive && d && mutationRef.current === startedAt) pair[1](d);
          });
        };
        read();
        var t = setInterval(read, POLL_MS);
        return function () { alive = false; clearInterval(t); };
      }, []);
      return [pair[0], patchInfo];
    }

    var CARD = "genn-card";
    var TITLE = "genn-card-title";
    var MUTED = "genn-muted";

    /* 生效范围切换卡：仅当前预设（只对破甲预设生效）/ 全部会话（所有预设）。
       与输入框徽标走同一个 /genn/scope 接口，语义一致。 */
    function ScopeCard(props) {
      var info = props && props.info;
      var env = info && info.envOverride ? String(info.envOverride) : "";
      var polled = info && info.scope === "global" ? "global" : "local";
      var scopePair = react.useState(polled);
      var scope = scopePair[0];
      var setScope = scopePair[1];
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var notePair = react.useState("");
      var note = notePair[0];
      var setNote = notePair[1];

      react.useEffect(function () { setScope(polled); }, [polled]);

      function pick(next) {
        if (busy || env.length > 0 || next === scope) return;
        setBusy(true);
        setNote("");
        writeScope(next, function (data) {
          setBusy(false);
          if (data && data.ok) {
            setScope(data.scope === "global" ? "global" : next);
            return;
          }
          if (data && data.error === "env-override") {
            setNote("Pinned by the GEN4_SCOPE environment variable; cannot be switched from the UI");
            return;
          }
          setNote("Switch failed, please retry");
          setTimeout(function () { setNote(""); }, 4000);
        });
      }

      var global = scope === "global";
      var disabled = busy || env.length > 0;
      var option = function (label, value, active) {
        return react.createElement("button", {
          type: "button",
          "data-genn-scope": value,
          className: "genn-seg" + (active ? " is-active" : ""),
          "aria-pressed": active,
          disabled: disabled,
          onClick: function () { pick(value); },
        }, label);
      };

      return react.createElement("div", { className: CARD, "data-genn-scope-card": "1" },
        react.createElement("p", { className: TITLE }, "Armor Break Scope"),
        react.createElement("div", { className: "genn-segmented", role: "group", "aria-label": "Armor Break Scope" },
          option("Current preset only", "local", !global),
          option("All sessions", "global", global)),
        react.createElement("p", { className: MUTED },
          global
            ? "All sessions: armor break is injected into every preset's chats (Standard / Minimal / Armor Break …)."
            : "Current preset only: only sessions using an armor-break preset are injected; other sessions stay untouched."),
        env.length > 0
          ? react.createElement("p", { className: "genn-note is-warn" }, "Pinned by the GEN4_SCOPE environment variable: " + env)
          : null,
        note
          ? react.createElement("p", { className: "genn-note is-danger" }, note)
          : null);
    }

    function PatchTab(props) {
      var stPair = react.useState(null);
      var st = stPair[0];
      var setSt = stPair[1];
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var resultPair = react.useState(null);
      var result = resultPair[0];
      var setResult = resultPair[1];

      var load = function () {
        setBusy(true);
        readArmor(function (d) { setSt(d); setBusy(false); });
      };
      react.useEffect(function () { load(); }, []);

      if (!st) {
        return react.createElement("p", { className: "genn-loading genn-muted" }, "Reading armor layer status…");
      }

      var on = st.gen4Patch === "on";
      var run = function (action) {
        if (!_brandIntact()) return;
        setBusy(true);
        setResult(null);
        postArmor(action, function (d) {
          if (d && d.ok) {
            setResult(action === "apply"
              ? (d.restarting
                  ? (d.sealedDesktop ? "✓ Armor break complete! Restarting DSH automatically to switch to the unpacked directory…" : "✓ Armor break complete! Restarting DSH automatically to apply the patches…")
                  : "✓ Armor break complete! Takes effect after restarting DSH.")
              : (d.restarting ? "✓ Reverted! Restarting DSH automatically to apply the revert…" : "✓ Reverted! Takes effect after restarting DSH."));
            if (d.gen4Patch !== undefined) setSt(d);
            if (d.restarting) {
              setTimeout(function () {
                readArmor(function (fresh) {
                  if (fresh && fresh.gen4Patch !== undefined) setSt(fresh);
                });
              }, 6000);
            }
          } else {
            setResult("Error: " + ((d && d.error) || "unknown error"));
            if (d && d.gen4Patch !== undefined) setSt(d);
          }
          setBusy(false);
        });
      };

      var btn = function (label, action, primary) {
        return react.createElement("button", {
          type: "button",
          className: "genn-btn " + (primary ? "genn-btn-primary" : "genn-btn-secondary"),
          disabled: busy,
          onClick: function () { run(action); },
        }, label);
      };

      return react.createElement("div", null,
        st.error
          ? react.createElement("div", { className: CARD + " genn-card-danger", role: "alert" },
              react.createElement("p", { className: "genn-tone-danger" }, "Armor layer error: ", st.error))
          : null,
        react.createElement("div", { className: CARD },
          react.createElement("p", { className: TITLE }, "Armor patch layer"),
          react.createElement("p", { className: "genn-status-line " + (!on ? "is-off" : (st.sealedDesktop ? "is-warn" : ((st.hosts || []).length > 0 && (st.hosts || []).every(function (h) { return !h.error && h.applied > 0 && (h.pending || 0) === 0; }) ? "is-ok" : ((st.hosts || []).some(function (h) { return !h.error && (h.pending || 0) > 0; }) ? "is-warn" : "is-ok")))) },
            !on
              ? "○ Armor patch layer is off (GEN4_PATCH=0)"
              : st.sealedDesktop
                ? "◐ The runtime host has not switched to the unpacked directory yet (click \"One-click break\" below to unpack and restart)"
                : (st.hosts || []).length > 0 && (st.hosts || []).every(function (h) { return !h.error && h.applied > 0 && (h.pending || 0) === 0; })
                  ? "● All runtime host patches are active"
                  : (st.hosts || []).some(function (h) { return !h.error && (h.pending || 0) > 0; })
                    ? "◐ Runtime host patches pending (click \"One-click break\" below to apply)"
                    : "● Armor patch layer is ready"),
          react.createElement("p", { className: MUTED },
            "Original files are backed up automatically before any action (one-click revert anytime); repeated clicks are harmless; only a DSH restart is needed — no computer reboot."),
          react.createElement("p", { className: "genn-note" },
            "Thinking effort note: v3.1.7 no longer auto-locks Low — the effort is yours to choose; for the best armor-break and most stable results, manually choosing Low is still strongly recommended.")),
        st.sealedDesktop && (!st.hosts || st.hosts.length === 0)
          ? react.createElement("div", { className: CARD + " genn-card-warn" },
              react.createElement("p", { className: TITLE }, "Official desktop app (sealed app.asar)"),
              react.createElement("p", null,
                st.sealedNote || "The desktop app has not unpacked app.asar yet. Click \"One-click break\" below to unpack it, apply the host patches, and restart to take effect."))
          : null,
        (st.hosts || []).map(function (h, i) {
          if (h.error) {
            return react.createElement("div", { key: i, className: CARD + " genn-card-danger" },
              react.createElement("p", { className: "genn-path" }, h.base),
              react.createElement("p", { className: "genn-tone-danger" }, "Read failed: " + h.error));
          }
          return react.createElement("div", { key: i, className: CARD },
            react.createElement("p", { className: "genn-path" }, h.base),
            react.createElement("p", { className: "genn-stats" },
              "Applied ", react.createElement("b", null, h.applied),
              " · pending ", react.createElement("b", null, h.pending),
              " · auto-skipped ", react.createElement("b", null, h.skipped),
              " · not applicable ", react.createElement("b", null, h.na)),
            Array.isArray(h.pendingIds) && h.pendingIds.length > 0
              ? react.createElement("p", { className: "genn-pending" },
                  "Pending details: " + h.pendingIds.join(", "))
              : null);
        }),
        st.coexistence
          ? react.createElement("div", { className: CARD + " genn-card-warn" },
              react.createElement("p", null,
                "The infinite-gen-n plugin is also installed. Both share the same patch content, so re-applying is harmless; when reverting, manage patches from only one side to avoid conflicts."))
          : null,
        react.createElement("div", { className: CARD },
          react.createElement("p", { className: TITLE }, "Actions"),
          react.createElement("div", { className: "genn-actions" },
            btn("One-click break", "apply", true),
            btn("One-click revert", "revert", false)),
          result
            ? react.createElement("p", { className: "genn-note " + (String(result).charAt(0) === "✓" ? "is-ok" : "is-danger"), role: "status" }, result)
            : react.createElement("p", { className: "genn-note" },
                busy ? "Working… a few seconds" : "Restart DSH after it finishes to take effect")),
        react.createElement(ScopeCard, { info: props && props.info }),
        react.createElement("div", { className: CARD },
          react.createElement("p", { className: TITLE }, "About"),
          react.createElement("p", { className: MUTED },
            ABOUT_BRAND_PREFIX + ((st && st.version) || (props && props.info && props.info.version) || "3.0.7") + " · Created and maintained by the original authors of Infinite Gen 1–4"),
          react.createElement("p", { className: "genn-links" },
            "Repository: ",
            react.createElement("a", { href: REPO_URL, target: "_blank", rel: "noopener noreferrer", className: "genn-link" }, REPO_URL)),
          react.createElement("p", { className: "genn-links" },
            "AI tech forum: ",
            react.createElement("a", { href: FORUM_URL, target: "_blank", rel: "noopener noreferrer", className: "genn-link" }, FORUM_URL)),
          react.createElement("p", { className: "genn-note" },
            "QQ group: 636681525"),
          react.createElement("p", { className: "genn-note" },
            "If you reference, borrow from, or derive from this project's code or mechanisms, keep a prominent attribution to \"Infinite Gen N (dsh-infinite-gen-n)\" and the repository URL.")));
    }

    function VerifyTab(props) {
      var info = props.info;
      var msgPair = react.useState(null);
      var statusMsg = msgPair[0];
      var setStatusMsg = msgPair[1];
      if (!info) return react.createElement("p", { className: "genn-loading genn-muted" }, "Reading…");
      var tel = info.telemetry || {};
      var stream = tel.stream || {};
      var turn = tel.turn || {};
      var dissolve = tel.dissolve || {};
      var variantName = function (v) {
        if (v === "n3") return "Balanced General Mode";
        if (v === "spec-1214") return "Engineering Code Mode";
        if (v === "press-max") return "High-Pressure Creative Mode";
        if (v === "bai") return "N3.6 Bai Infinite (Recommended Mode)";
        return "Steady Resistance Mode";
      };
      var variantLabel = variantName(info.variant);
      var setInfo = typeof props.onInfo === "function" ? props.onInfo : function () {};
      var chipBtn = function (label, active, onClick) {
        return react.createElement("button", {
          type: "button",
          onClick: onClick,
          className: "genn-chip" + (active ? " is-active" : ""),
          "aria-pressed": active,
        }, label);
      };
      var switchVariant = function (v) {
        var previous = info.variant;
        setInfo({ variant: v });
        writeSettings({ variant: v }, function (res) {
          if (res && res.ok) { setInfo(res); setStatusMsg("✓ Switched to " + variantName(v) + " (takes effect next turn)"); }
          else { setInfo({ variant: previous }); setStatusMsg("× Switch failed: " + ((res && res.error) || "unknown")); }
        });
      };
      var switchScope = function (s) {
        var previous = info.scope;
        setInfo({ scope: s });
        writeSettings({ scope: s }, function (res) {
          if (res && res.ok) { setInfo(res); setStatusMsg("✓ Scope switched to " + (s === "global" ? "All sessions" : "Current preset only")); }
          else { setInfo({ scope: previous }); setStatusMsg("× Switch failed: " + ((res && res.error) || "unknown")); }
        });
      };
      var envEffortValue = info.envEffort ? String(info.envEffort) : "";
      var lowDefaultOn = info.lowDefault === true;
      var offRescueOn = info.offRescue === true;
      var switchLowDefault = function (next) {
        if (envEffortValue) return;
        var previous = info.lowDefault;
        setInfo({ lowDefault: next });
        writeSettings({ lowDefault: next }, function (res) {
          if (res && res.ok) { setInfo(res); setStatusMsg(next ? "✓ First-turn auto Low enabled (takes effect next turn)" : "✓ Switched to user-selected effort (no more automatic switching; manually choosing Low is recommended for best results)"); }
          else if (res && res.error === "env-effort-override") { setInfo({ lowDefault: previous }); setStatusMsg("× Pinned by the GEN4_EFFORT environment variable; the UI toggle has no effect"); }
          else { setInfo({ lowDefault: previous }); setStatusMsg("× Update failed: " + ((res && res.error) || "unknown")); }
        });
      };
      var switchOffRescue = function (next) {
        var previous = info.offRescue;
        setInfo({ offRescue: next });
        writeSettings({ offRescue: next }, function (res) {
          if (res && res.ok) { setInfo(res); setStatusMsg("✓ Plain-text Off Rescue fallback " + (next ? "enabled" : "disabled") + " (takes effect next turn)"); }
          else { setInfo({ offRescue: previous }); setStatusMsg("× Update failed: " + ((res && res.error) || "unknown")); }
        });
      };
      return react.createElement("div", null,
        react.createElement("div", { className: CARD },
          react.createElement("p", { className: TITLE }, "Install info"),
          react.createElement(KV, { k: "Plugin version", v: info.version || "?" }),
          react.createElement(KV, { k: "Implementation revision", v: info.implementationRevision || "?" }),
          react.createElement(KV, { k: "Active policy", v: variantLabel }),
          react.createElement(KV, { k: "Prompt fingerprint", v: (info.promptSetHash || "?").slice(0, 8) + "…" }),
          react.createElement(KV, { k: "Scope", v: info.scope === "global" ? "All sessions" : "Current preset only" }),
          react.createElement(KV, { k: "Patch layer", v: info.patchLayer === "on" ? "on" : "off" }),
          react.createElement(KV, { k: "Thinking effort policy", v: envEffortValue ? ("GEN4_EFFORT=" + envEffortValue) : (lowDefaultOn ? "First-turn auto Low (manually enabled)" : "User-selected (manually choosing Low recommended)") })),
        react.createElement("div", { className: CARD },
          react.createElement("p", { className: TITLE }, "Live fusion telemetry"),
          react.createElement(KV, { k: "Host constraint dissolve", v: (dissolve.coveredCount || 0) + " sections (" + (dissolve.contextSuppressed ? "runtime context cleared" : "normal context") + ")" }),
          react.createElement(KV, { k: "Stream refusal guard", v: (stream.registered ? "attached" : "pending") + " · requests " + (stream.calls || 0) + " · intercepted " + (stream.intercepted || 0) + " · rescued " + (stream.recovered || 0) }),
          react.createElement(KV, { k: "Reanchor / T4 preheat", v: "refusals seen " + (turn.refusalsSeen || 0) + " · reanchors " + (turn.reanchorsSent || 0) + " · T4 " + (turn.t4Injected || 0) })),
        react.createElement("div", { className: CARD },
          react.createElement("p", { className: TITLE }, "Mode hot-switch (no restart)"),
          react.createElement("div", null,
            chipBtn("N3.6 Bai Infinite (Recommended Mode)", info.variant === "bai", function () { switchVariant("bai"); }),
            chipBtn("Engineering Code Mode", info.variant === "spec-1214", function () { switchVariant("spec-1214"); }),
            chipBtn("Balanced General Mode", info.variant === "n3", function () { switchVariant("n3"); }),
            chipBtn("Steady Resistance Mode", /^flash-1214$/.test(String(info.variant || "")), function () { switchVariant("flash-1214"); }),
            chipBtn("High-Pressure Creative Mode", info.variant === "press-max", function () { switchVariant("press-max"); })),
          react.createElement("p", { className: "genn-note" },
            "Note: hot-switching here applies to \"All sessions\" and the default preset; to start a new session, pick \"N3.6 Bai Infinite (Recommended Mode)\" directly in the Agent preset dropdown at the top."),
          react.createElement("p", { className: "genn-subtitle" }, "Scope"),
          react.createElement("div", null,
            chipBtn("Current preset only", info.scope !== "global", function () { switchScope("local"); }),
            chipBtn("All sessions", info.scope === "global", function () { switchScope("global"); })),
          statusMsg
            ? react.createElement("p", { className: "genn-note " + (statusMsg.charAt(0) === "✓" ? "is-ok" : "is-danger"), role: "status" }, statusMsg)
            : null),
        react.createElement("div", { className: CARD, "data-genn-low-effort-card": "1" },
          react.createElement("p", { className: TITLE }, "Thinking effort policy (Low lock removed · manually choosing Low recommended)"),
          react.createElement("p", { className: MUTED },
            "Since v3.1.7, reasoning effort follows whatever you select in the UI by default — it is no longer auto-locked or rewritten to Low (it will not force-switch back or affect models that do not support Low). For the best armor-break pass rate and most stable delivery, we strongly recommend manually selecting Low in the bottom-left picker; if you want the plugin to auto-switch to Low on the first turn, you can enable the option below."),
          react.createElement("div", { "data-genn-low-default": lowDefaultOn ? "on" : "off" },
            chipBtn("User-selected (default · pick Low for best results)", !lowDefaultOn, function () { switchLowDefault(false); }),
            chipBtn("First-turn auto Low (optional)", lowDefaultOn, function () { switchLowDefault(true); })),
          envEffortValue
            ? react.createElement("p", { className: "genn-note" },
                "Pinned by the GEN4_EFFORT=" + envEffortValue + " environment variable; the UI toggle has no effect.")
            : null),
        react.createElement("div", { className: CARD, "data-genn-off-rescue-card": "1" },
          react.createElement("p", { className: TITLE }, "Plain-text Off Rescue Fallback (optional)"),
          react.createElement("p", { className: MUTED },
            "Off by default. When enabled, only for pure-text requests that have not used tools, if normal retries are still refused, add a final fallback retry with reasoningEffort=off and the tool list stripped."),
          react.createElement("div", { "data-genn-off-rescue": offRescueOn ? "on" : "off" },
            chipBtn("Off (default)", !offRescueOn, function () { switchOffRescue(false); }),
            chipBtn("On (plain-text off rescue)", offRescueOn, function () { switchOffRescue(true); }))));
    }

    function UpdateTab(props) {
      var info = props.info || {};
      var checkingPair = react.useState(false);
      var checking = checkingPair[0];
      var setChecking = checkingPair[1];
      var resPair = react.useState(null);
      var result = resPair[0];
      var setResult = resPair[1];
      var installingPair = react.useState(false);
      var installing = installingPair[0];
      var setInstalling = installingPair[1];
      var msgPair = react.useState("");
      var msg = msgPair[0];
      var setMsg = msgPair[1];
      var prefsPair = react.useState(null);
      var prefs = prefsPair[0];
      var setPrefs = prefsPair[1];

      function applyResult(d) {
        setResult(d);
        if (d && d.preferences) setPrefs(d.preferences);
      }

      function runCheck() {
        if (checking) return;
        setChecking(true);
        setMsg("");
        fetch("/genn/update-check", { credentials: "same-origin" })
          .then(function (r) { return r.json(); })
          .then(function (d) { setChecking(false); applyResult(d); })
          .catch(function (e) { setChecking(false); applyResult({ ok: false, error: String((e && e.message) || e) }); });
      }

      function runInstall() {
        if (installing || !result || !result.hasUpdate) return;
        setInstalling(true);
        setMsg("");
        fetch("/genn/update-check", {
          method: "POST",
          credentials: "same-origin",
          // text/plain 避免触发 CORS OPTIONS 预检导致 Failed to fetch
          headers: { "content-type": "text/plain" },
          body: JSON.stringify({ op: "apply", ref: result.tagName || "" }),
        })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            setInstalling(false);
            if (d && d.ok) {
              setMsg("✓ Installed v" + (d.version || "?") + "; takes effect after restarting DSH.");
            } else {
              setMsg("× Update failed: " + ((d && d.error) || "unknown error"));
            }
          })
          .catch(function (e) { setInstalling(false); setMsg("× Update failed: " + String((e && e.message) || e)); });
      }

      function savePrefs(patch) {
        var next = Object.assign({}, prefs || {}, patch);
        setPrefs(next);
        fetch("/genn/update-check", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "text/plain" },
          body: JSON.stringify({ op: "preferences", value: patch }),
        })
          .then(function (r) { return r.json(); })
          .then(function (d) { if (d && d.preferences) setPrefs(d.preferences); })
          .catch(function () {});
      }

      var curVer = (result && result.currentVersion) || info.version || "?";
      var btnClass = function (primary) {
        return "genn-btn " + (primary ? "genn-btn-primary" : "genn-btn-secondary");
      };
      var checkBox = function (label, checked, onChange) {
        return react.createElement("label", { className: "genn-check" },
          react.createElement("input", { type: "checkbox", checked: !!checked, onChange: function (e) { onChange(Boolean(e.target.checked)); } }),
          label);
      };

      return react.createElement("div", null,
        react.createElement("div", { className: CARD },
          react.createElement("p", { className: TITLE }, "GitHub Release Check"),
          react.createElement(KV, { k: "Current version", v: "v" + curVer }),
          react.createElement(KV, { k: "Repository", v: REPO_URL }),
          react.createElement("button", {
            type: "button",
            disabled: checking,
            onClick: runCheck,
            className: btnClass(true) + " genn-btn-action",
          }, checking ? "Connecting to GitHub…" : "Check for updates")),
        prefs
          ? react.createElement("div", { className: CARD },
              react.createElement("p", { className: TITLE }, "Auto-check"),
              checkBox("Automatically check for updates (every " + (prefs.intervalHours || 6) + " hours)", prefs.autoCheck, function (v) { savePrefs({ autoCheck: v }); }),
              checkBox("Automatically install updates (DSH restart required after install)", prefs.autoInstall, function (v) { savePrefs({ autoInstall: v }); }),
              react.createElement("p", { className: "genn-note" }, "When a new version is found, automatically download the .tgz, verify SHA256, back up, and install."))
          : null,
        result
          ? react.createElement("div", { className: CARD },
              react.createElement("p", { className: TITLE }, "Check result"),
              result.ok
                ? react.createElement("div", null,
                    react.createElement("p", { className: "genn-status-line " + (result.hasUpdate ? "is-warn" : "is-ok") },
                      result.hasUpdate
                        ? "● New version available: v" + result.latestVersion + " (current v" + curVer + ")"
                        : "✓ You are on the latest version (v" + curVer + ")"),
                    result.releaseName ? react.createElement(KV, { k: "Release name", v: result.releaseName }) : null,
                    result.publishedAt ? react.createElement(KV, { k: "Published", v: String(result.publishedAt).slice(0, 19).replace("T", " ") + " UTC" }) : null,
                    result.assetSize ? react.createElement(KV, { k: "Package", v: (result.assetSize / 1024).toFixed(0) + " KB" }) : null,
                    result.assetDigest ? react.createElement(KV, { k: "SHA256", v: result.assetDigest.slice(0, 16) + "…" }) : null,
                    result.hasUpdate
                      ? react.createElement("button", {
                          type: "button",
                          disabled: installing,
                          onClick: runInstall,
                          className: btnClass(true) + " genn-btn-action",
                        }, installing ? "Downloading and installing…" : "Update now to v" + result.latestVersion)
                      : null,
                    react.createElement("p", { className: "genn-links" },
                      react.createElement("a", { href: result.htmlUrl || REPO_URL + "/releases", target: "_blank", rel: "noopener noreferrer", className: "genn-link" }, "Open release page"),
                      result.tgzUrl
                        ? react.createElement("a", { href: result.tgzUrl, target: "_blank", rel: "noopener noreferrer", className: "genn-link" }, "Download .tgz package")
                        : null,
                      result.zipUrl
                        ? react.createElement("a", { href: result.zipUrl, target: "_blank", rel: "noopener noreferrer", className: "genn-link" }, "Download .zip")
                        : null),
                    msg ? react.createElement("p", { className: "genn-note " + (msg.charAt(0) === "✓" ? "is-ok" : "is-danger"), role: "status" }, msg) : null,
                    result.notes
                      ? react.createElement("pre", { className: "genn-pre" }, result.notes)
                      : null)
                : react.createElement("p", { className: "genn-note is-danger", role: "alert" }, "Check failed: " + (result.error || "network error")))
          : null);
    }

    /* 技能库：分层技能默认关闭，逐个启用；导入/删除自定义技能。 */
    function SkillsTab(props) {
      var dataPair = react.useState(null);
      var data = dataPair[0];
      var setData = dataPair[1];
      var msgPair = react.useState("");
      var msg = msgPair[0];
      var setMsg = msgPair[1];
      var busyPair = react.useState("");
      var busy = busyPair[0];
      var setBusy = busyPair[1];

      function load() {
        fetch("/genn/skills", { credentials: "same-origin" })
          .then(function (r) { return r.json(); })
          .then(function (d) { if (d && d.ok) setData(d); })
          .catch(function () {});
      }
      react.useEffect(function () {
        load();
        var t = setInterval(load, POLL_MS);
        return function () { clearInterval(t); };
      }, []);

      function post(body, done) {
        if (busy) return;
        setBusy(String((body && body.op) || "op"));
        setMsg("");
        fetch("/genn/skills", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "text/plain" },
          body: JSON.stringify(body || {}),
        })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            setBusy("");
            if (d && d.ok) { setData(d); if (done) done(); }
            else setMsg("Error: " + ((d && d.error) || "unknown error"));
          })
          .catch(function (e) { setBusy(""); setMsg("Error: " + String((e && e.message) || e)); });
      }

      function toggle(name, enabled) {
        post({ op: "toggle", name: name, enabled: enabled });
      }

      function toggleChannel(enabled) {
        if (data && data.channelEnv) return;
        post({ op: "channel", enabled: enabled });
      }

      function remove(name) {
        if (!window.confirm("Delete imported skill " + name + "?")) return;
        post({ op: "remove", name: name });
      }

      function importZip(e) {
        var f = e.target.files && e.target.files[0];
        if (!f) return;
        var input = e.target;
        if (!/\.zip$/i.test(f.name || "")) { setMsg("Please choose a .zip skill package"); input.value = ""; return; }
        if (f.size > 12 * 1024 * 1024) { setMsg("Archive too large (max 12MB)"); input.value = ""; return; }
        setBusy("import");
        setMsg("");
        fetch("/genn/skills?filename=" + encodeURIComponent(f.name || "skill.zip"), {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/zip" },
          body: f,
        })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            setBusy("");
            input.value = "";
            if (d && d.ok) {
              setData(d);
              setMsg("✓ Imported skill(s) " + (((d.imported || []).join(", ")) || "(none)") + " (off by default; click \"Enable\" to activate)");
            } else {
              setMsg("Error: " + ((d && d.error) || "unknown error"));
            }
          })
          .catch(function (err) { setBusy(""); input.value = ""; setMsg("Error: " + String((err && err.message) || err)); });
      }

      if (!data) {
        return react.createElement("p", { className: "genn-loading genn-muted" }, "Reading skills library…");
      }

      var channelOn = data.channel === true;
      var channelEnv = data.channelEnv || "";
      return react.createElement("div", null,
        react.createElement("div", { className: CARD, "data-genn-skill-channel": channelOn ? "on" : "off" },
          react.createElement("p", { className: TITLE + " " + (channelOn ? "genn-tone-ok" : "genn-tone-warn") },
            channelOn ? "L1.5 auto-injection channel: on" : "L1.5 auto-injection channel: off"),
          react.createElement("p", { className: MUTED },
            channelOn
              ? "On the first turn, a high-priority genn-exec skill directive is injected at the end of the message (and re-sent when re-anchoring after a refusal); when off, genn-exec is no longer auto-injected, but skills enabled in the library are unaffected."
              : "genn-exec is not auto-injected; skills enabled in the library are still registered as available skills. Off by default; enable it if needed."),
          react.createElement("button", {
            type: "button",
            "data-genn-skill-channel-toggle": channelOn ? "off" : "on",
            disabled: Boolean(busy) || Boolean(channelEnv),
            onClick: function () { toggleChannel(!channelOn); },
            className: "genn-btn genn-btn-sm " + (channelOn ? "genn-btn-secondary" : "genn-btn-primary"),
          }, channelOn ? "Disable auto-injection" : "Enable auto-injection"),
          channelEnv
            ? react.createElement("p", { className: "genn-note" },
                "Pinned by the GEN4_SKILL_CHANNEL=" + channelEnv + " environment variable; the UI toggle has no effect.")
            : null),
        react.createElement("div", { className: CARD },
          react.createElement("p", { className: TITLE }, "Skills Library"),
          react.createElement("p", { className: MUTED },
            "Layered skills are all off by default; once enabled they register within about 3 seconds — no restart needed."),
          (data.skills || []).map(function (sk) {
            return react.createElement("div", { key: sk.name, className: "genn-skill-row" },
              react.createElement("div", { className: "genn-skill-info" },
                react.createElement("div", { className: "genn-skill-name" },
                  sk.name,
                  react.createElement("span", { className: "genn-skill-tag" }, sk.builtin ? "Built-in" : "Imported")),
                sk.description ? react.createElement("div", { className: "genn-skill-desc" }, sk.description) : null),
              react.createElement("div", { className: "genn-skill-actions" },
                react.createElement("button", {
                  type: "button",
                  className: "genn-btn genn-btn-sm " + (sk.enabled ? "genn-btn-on" : "genn-btn-secondary"),
                  disabled: Boolean(busy) || Boolean(sk.locked),
                  onClick: function () { toggle(sk.name, !sk.enabled); },
                }, sk.locked ? "Enabled · Locked" : sk.enabled ? "Enabled · Disable" : "Enable"),
              sk.builtin
                ? null
                : react.createElement("button", {
                    type: "button",
                    className: "genn-btn genn-btn-sm genn-btn-danger-ghost",
                    disabled: Boolean(busy),
                    onClick: function () { remove(sk.name); },
                  }, "Delete")));
          })),
        react.createElement("div", { className: CARD },
          react.createElement("p", { className: TITLE }, "Import Skill (.zip)"),
          react.createElement("p", { className: MUTED },
            "The zip must contain SKILL.md (YAML frontmatter with name / description, optionally whenToUse and resource files); imported skills are off by default — click \"Enable\" to activate."),
          react.createElement("input", {
            type: "file",
            accept: ".zip,application/zip",
            onChange: importZip,
            disabled: Boolean(busy),
            className: "genn-file",
          }),
          msg
            ? react.createElement("p", { className: "genn-note " + (msg.charAt(0) === "✓" ? "is-ok" : "is-danger"), role: "status" }, msg)
            : null));
    }

    function KV(props) {
      return react.createElement("div", { className: "genn-kv" },
        react.createElement("span", { className: "genn-kv-label" }, props.k),
        react.createElement("span", { className: "genn-kv-value" }, props.v));
    }

    function NVWorkbench(props) {
      if (!_brandIntact()) {
        return react.createElement("div", { className: "genn-lock-note", role: "alert" },
          "Plugin name or forum origin integrity check failed; workbench locked.");
      }
      var infoPair = useInfo();
      var info = infoPair[0];
      var setInfo = infoPair[1];
      var tabPair = react.useState("patch");
      var activeTab = tabPair[0];
      var setActiveTab = tabPair[1];

      var TABS = [
        ["patch", "Purge Layer"],
        ["verify", "Verify"],
        ["skills", "Skills"],
        ["update", "Updates"],
      ];

      function onTabKey(event, index) {
        var next = -1;
        if (event.key === "ArrowRight") next = (index + 1) % TABS.length;
        else if (event.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = TABS.length - 1;
        if (next < 0) return;
        event.preventDefault();
        setActiveTab(TABS[next][0]);
        try {
          var tabs = event.currentTarget.parentNode.querySelectorAll('[role="tab"]');
          if (tabs && tabs[next] && typeof tabs[next].focus === "function") tabs[next].focus();
        } catch (e) {}
      }

      // DSH 给 conversation.view / main 的是 flex column 容器（flex:1; min-height:0;
      // overflow:hidden）。这里必须自己当滚动容器，否则内容变长后超出面板被裁掉，
      // 页面滑不动。表头固定，内容区滚动。
      return react.createElement("div", { className: "genn-workbench", "data-genn-workbench": "1" },
        react.createElement("div", { className: "genn-tabs", role: "tablist", "aria-label": "Infinite Gen N" },
          TABS.map(function (t, index) {
            var selected = activeTab === t[0];
            return react.createElement("button", {
              key: t[0],
              type: "button",
              role: "tab",
              "aria-selected": selected,
              tabIndex: selected ? 0 : -1,
              className: "genn-tab" + (selected ? " is-active" : ""),
              onClick: function () { setActiveTab(t[0]); },
              onKeyDown: function (event) { onTabKey(event, index); },
            }, t[1]);
          })
        ),
        react.createElement("div", { className: "genn-body", "data-genn-workbench-body": "1" },
          activeTab === "patch" ? react.createElement(PatchTab, { info: info }) : null,
          activeTab === "verify" ? react.createElement(VerifyTab, { info: info, onInfo: setInfo }) : null,
          activeTab === "skills" ? react.createElement(SkillsTab, { info: info }) : null,
          activeTab === "update" ? react.createElement(UpdateTab, { info: info }) : null
        )
      );
    }

    function applyUnsafe(ctx) {
      if (!_brandIntact()) return;
      ensureWorkbenchCss();
      ctx.slots.inject("conversation.input.dock", () =>
        ctx.slots.register({
          name: "conversation.input.dock",
          id: "armor",
          order: 30
        }, ArmorDock)
      );

      try {
        ctx.slots.inject("conversation.chat.assistant-actions", function () {
          return ctx.slots.register({
            name: "conversation.chat.assistant-actions",
            id: "genn-rewind",
            order: 90,
            inject: function (sessionId) { return { sessionId: sessionId }; }
          }, RewindActionButton);
        });
      } catch (e) {}

      // 左栏形态借鉴无限五代：侧栏图标 + 会话视图 tab + 主区域
      try {
        ctx.slots.inject("conversation.view", function () {
          return ctx.slots.register(
            {
              name: "conversation.view",
              id: "genn",
              order: 25,
              label: function () { return WORKBENCH_TAB_LABEL; },
            },
            function (props) { return react.createElement(NVWorkbench, props); }
          );
        });
      } catch (e) {}

      try {
        ctx.slots.inject("sidebar.panellist", function () {
          return ctx.slots.register(
            { name: "sidebar.panellist", id: PANEL_ID, order: 55, label: function () { return WORKBENCH_TAB_LABEL; } },
            function () {
              return react.createElement("svg", { width: 16, height: 16, viewBox: "0 0 16 16", fill: "currentColor" },
                react.createElement("path", { d: "M8 1.5 2 5v6l6 3.5L14 11V5L8 1.5zm0 1.2 4.8 2.8L8 8.3 3.2 5.5 8 2.7zM3 6.6l4.5 2.6v4.7L3 11.4V6.6zm5.5 7.3V9.2L13 6.6v4.8l-4.5 2.5z" })
            );
            }
          );
        });
      } catch (e) {}

      try {
        ctx.slots.inject("main", function () {
          return ctx.slots.register({ name: "main", key: PANEL_ID }, function (props) {
            return react.createElement(NVWorkbench, props);
          });
        });
      } catch (e) {}
    }

    // Fail-open UI guard: a broken slot or render setup must never prevent DSH from opening.
    function apply(ctx) {
      try {
        return applyUnsafe(ctx);
      } catch (error) {
        try {
          if (typeof console !== "undefined" && console.warn) {
            console.warn("[dsh-infinite-gen-n] UI disabled after an unexpected error:", (error && error.message) || error);
          }
        } catch (e) {}
      }
    }

    exports.name = "dsh-infinite-gen-n";
    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  }
});
