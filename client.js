/**
 * 星海股市 · Client half.
 *
 * A left-sidebar entry (`xinghai-stock`) and the playable panel it opens.
 * The panel is deliberately self-contained: React comes from the DSH module
 * loader, every visual runs on DSH theme tokens, and all game state lives on
 * the Host half behind /dsh-xinghai-stock/*.
 */
window.__ModuleLoader__.load({
  id: 'dsh-xinghai-stock',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'dsh-xinghai-stock'
    const PANEL_ID = 'xinghai-stock'
    const API = '/dsh-xinghai-stock'
    const TOTAL_DAYS = 120
    const TOTAL_MONTHS = 6
    const MAJOR_HOLDER_PCT = 70

    const ZH = {
      nav: '星海股市',
      title: '星海股市',
    }
    const EN = {
      nav: 'Xinghai Stock Market',
      title: 'Xinghai Stock Market',
    }
    const DICTS = { zh: ZH, en: EN }

    function asText(value) {
      if (typeof value === 'string') return value
      if (value && typeof value === 'object' && typeof value.text === 'string') return value.text
      return value === null || value === undefined ? '' : String(value)
    }

    /* ------------------------------------------------------------------ 样式 */

    const CSS = `
.xh-root { height: 100%; overflow-y: auto; overflow-x: hidden; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 14px; line-height: 1.6; -webkit-font-smoothing: antialiased; }
.xh-root *, .xh-root *::before, .xh-root *::after { box-sizing: border-box; }
.xh-root button, .xh-root input { font: inherit; }
.xh-root button { cursor: pointer; }
.xh-root button:disabled { cursor: not-allowed; }
.xh-root :focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.xh-root .up { color: var(--dsw-alias-state-error-primary); }
.xh-root .down { color: var(--dsw-alias-state-success-primary); }
.xh-root .flat { color: var(--dsw-alias-label-secondary); }
.xh-muted { color: var(--dsw-alias-label-secondary); }
.xh-num { font-variant-numeric: tabular-nums; }

/* ---------- buttons ---------- */
.xh-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; border: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-primary); border-radius: 10px; padding: 8px 13px; font-size: 13px; font-weight: 500; line-height: 1.2; transition: background .15s ease, border-color .15s ease, opacity .15s ease, transform .15s ease; white-space: nowrap; }
.xh-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
.xh-btn:active:not(:disabled) { transform: translateY(1px); }
.xh-btn:disabled { opacity: .46; }
.xh-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-label-primary-foreground); font-weight: 600; }
.xh-btn-primary:hover:not(:disabled) { background: var(--dsw-alias-brand-primary); opacity: .9; border-color: transparent; }
.xh-btn-danger { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, var(--dsw-alias-border-l1)); color: var(--dsw-alias-state-error-primary); }
.xh-btn-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); border-color: var(--dsw-alias-state-error-primary); }
.xh-btn-sm { padding: 6px 10px; font-size: 12px; border-radius: 8px; }
.xh-btn-lg { padding: 12px 20px; font-size: 15px; border-radius: 12px; }
.xh-icon-btn { appearance: none; width: 30px; height: 30px; border-radius: 9px; border: 1px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary); display: grid; place-items: center; flex: 0 0 auto; transition: background .15s ease, color .15s ease; padding: 0; }
.xh-icon-btn:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.xh-btn-x { width: 26px; height: 26px; font-size: 17px; line-height: 1; padding: 0; border: 0; }

/* ---------- top bar ---------- */
.xh-topbar { position: sticky; top: 0; z-index: 30; background: color-mix(in srgb, var(--dsw-alias-bg-base) 88%, transparent); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); border-bottom: 1px solid var(--dsw-alias-border-l1); }
.xh-topbar-in { max-width: 1280px; margin: 0 auto; padding: 13px 28px 11px; display: flex; flex-direction: column; gap: 11px; }
.xh-topbar-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
.xh-brand { display: flex; align-items: center; gap: 11px; min-width: 0; }
.xh-brand-mark { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; background: linear-gradient(140deg, var(--dsw-alias-brand-primary), color-mix(in srgb, var(--dsw-alias-brand-primary) 48%, var(--dsw-alias-state-warn-primary))); color: var(--dsw-alias-label-primary-foreground); flex: 0 0 auto; box-shadow: 0 6px 18px color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, transparent); }
.xh-brand-name { font-size: 17px; font-weight: 700; letter-spacing: .04em; line-height: 1.25; display: flex; align-items: center; gap: 8px; }
.xh-brand-sub { font-size: 10.5px; color: var(--dsw-alias-label-secondary); letter-spacing: .03em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
.xh-top-actions { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.xh-progress-row { display: flex; align-items: center; gap: 12px; min-width: 0; }
.xh-month-badge { font-size: 11.5px; font-weight: 600; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent); border-radius: 999px; padding: 3px 10px; white-space: nowrap; }
.xh-progress-track { flex: 1 1 auto; height: 5px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; min-width: 80px; }
.xh-progress-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--dsw-alias-brand-primary), color-mix(in srgb, var(--dsw-alias-brand-primary) 50%, var(--dsw-alias-state-warn-primary))); transition: width .35s ease; }
.xh-progress-text { font-size: 11.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; font-variant-numeric: tabular-nums; }
.xh-done-pill { display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 13%, transparent); color: var(--dsw-alias-state-success-primary); font-size: 11px; font-weight: 650; white-space: nowrap; }

/* ---------- shell ---------- */
.xh-shell { max-width: 1280px; margin: 0 auto; padding: 20px 28px 46px; position: relative; }
.xh-shell::before { content: ''; position: absolute; inset: 0 0 auto 0; height: 330px; pointer-events: none; background: radial-gradient(760px 250px at 82% -30px, color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent), transparent 72%); z-index: 0; }
.xh-shell > * { position: relative; z-index: 1; }
.xh-error-banner { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; margin-bottom: 14px; border-radius: 11px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); font-size: 12.5px; line-height: 1.7; }
.xh-error-banner .xh-error-text { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
.xh-seed-inline { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.xh-seed-input { height: 36px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); padding: 0 11px; font-size: 12px; width: 160px; min-width: 0; }
.xh-seed-input::placeholder { color: var(--dsw-alias-label-secondary); opacity: .78; }

/* ---------- KPI stats ---------- */
.xh-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
.xh-stat { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px; padding: 13px 15px 12px; min-width: 0; position: relative; overflow: hidden; }
.xh-stat-hero { background: linear-gradient(140deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 68%); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, var(--dsw-alias-border-l1)); }
.xh-stat-label { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); letter-spacing: .03em; margin-bottom: 3px; }
.xh-stat-value { font-size: 25px; font-weight: 700; letter-spacing: -.02em; font-variant-numeric: tabular-nums; line-height: 1.3; display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.xh-stat-sub { margin-top: 4px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; line-height: 1.55; }
.xh-temp-meter { position: relative; height: 5px; border-radius: 999px; margin-top: 9px; background: linear-gradient(90deg, var(--dsw-alias-brand-primary), var(--dsw-alias-label-secondary) 42%, var(--dsw-alias-state-warn-primary) 72%, var(--dsw-alias-state-error-primary)); opacity: .72; }
.xh-temp-dot { position: absolute; top: 50%; width: 9px; height: 9px; border-radius: 50%; background: var(--dsw-alias-label-primary); border: 2px solid var(--dsw-alias-bg-layer-1); transform: translate(-50%, -50%); box-shadow: 0 0 0 1px var(--dsw-alias-border-l2); }

/* ---------- cards & common text ---------- */
.xh-card { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 18px; }
.xh-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 12px; flex-wrap: wrap; }
.xh-card-title { margin: 0; font-size: 15.5px; font-weight: 650; letter-spacing: .01em; line-height: 1.4; }
.xh-card-desc { margin: 3px 0 0; font-size: 11.5px; color: var(--dsw-alias-label-secondary); line-height: 1.55; }
.xh-eyebrow { font-size: 10px; font-weight: 600; letter-spacing: .13em; text-transform: uppercase; color: var(--dsw-alias-label-secondary); }
.xh-tag { display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 6px; font-size: 10.5px; line-height: 1.5; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); white-space: nowrap; border: 1px solid transparent; }
.xh-tag-brand { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.xh-chip { display: inline-flex; align-items: center; justify-content: center; padding: 2px 7px; border-radius: 7px; font-size: 11.5px; font-weight: 650; line-height: 1.45; white-space: nowrap; font-variant-numeric: tabular-nums; }
.xh-chip.up { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 11%, transparent); }
.xh-chip.down { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 11%, transparent); }
.xh-chip.flat { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); }
.xh-val { font-size: 10px; line-height: 1.6; padding: 0 5px; border-radius: 5px; white-space: nowrap; }
.xh-val.val-hot { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 11%, transparent); }
.xh-val.val-cool { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); }
.xh-val.val-neutral { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); }

/* ---------- market workbench ---------- */
.xh-main { display: grid; grid-template-columns: 244px minmax(0, 1fr) 322px; grid-template-areas: "watch center trade"; gap: 16px; align-items: start; }
.xh-watch { grid-area: watch; min-width: 0; position: sticky; top: 112px; max-height: calc(100vh - 130px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
.xh-col-center { grid-area: center; min-width: 0; }
.xh-col-right { grid-area: trade; min-width: 0; position: sticky; top: 112px; }

/* ---------- workspace switch: 股票 / 基金 ---------- */
.xh-workspace-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px 16px; flex-wrap: wrap; margin: 0 0 14px; }
.xh-workspace-switch { display: inline-flex; align-items: center; gap: 4px; padding: 4px; border-radius: 14px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.xh-workspace-btn { appearance: none; border: 1px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary); display: inline-flex; align-items: center; gap: 7px; padding: 8px 15px; border-radius: 10px; font-size: 13.5px; font-weight: 600; line-height: 1.35; white-space: nowrap; transition: background .15s ease, color .15s ease, box-shadow .15s ease; }
.xh-workspace-btn:hover:not(.is-active) { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
.xh-workspace-btn.is-active { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, var(--dsw-alias-bg-layer-2)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, transparent); }
.xh-workspace-btn svg { flex: 0 0 auto; }
.xh-workspace-count { font-size: 10.5px; font-weight: 600; line-height: 1.5; padding: 1px 7px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.xh-workspace-btn.is-active .xh-workspace-count { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); }
.xh-workspace-hint { font-size: 11.5px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }
.xh-watch, .xh-chart-card { padding: 17px 17px 15px; }
.xh-watch-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
.xh-watch-title { margin: 0; font-size: 14.5px; font-weight: 700; display: flex; align-items: center; gap: 6px; line-height: 1.35; }
.xh-watch-title svg { color: var(--dsw-alias-brand-primary); }
.xh-watch-sub { margin: 3px 0 0; font-size: 10px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
.xh-watch-count { font-size: 10.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; padding-top: 3px; }
.xh-stock-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.xh-watch .xh-stock-grid { display: flex; flex-direction: column; gap: 6px; }
.xh-watch .xh-stock-tile { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "top top" "mid bot"; gap: 2px 8px; align-items: center; padding: 9px 11px; border-radius: 12px; }
.xh-watch .xh-stock-tile-top { grid-area: top; }
.xh-watch .xh-stock-tile-mid { grid-area: mid; justify-content: flex-start; gap: 7px; }
.xh-watch .xh-stock-tile-bot { grid-area: bot; justify-content: flex-end; gap: 5px; }
.xh-watch .xh-spark { display: none; }
.xh-watch .xh-stock-price { font-size: 16.5px; }
.xh-watch .xh-held-flag { margin-left: 0; }
.xh-watch .xh-stock-tile.is-selected::before { content: ''; position: absolute; left: -1px; top: 11px; bottom: 11px; width: 3px; border-radius: 3px; background: var(--dsw-alias-brand-primary); }
.xh-stock-tile { text-align: left; appearance: none; width: 100%; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-base) 28%, var(--dsw-alias-bg-layer-1)); border-radius: 13px; padding: 9px 10px 8px; color: var(--dsw-alias-label-primary); display: flex; flex-direction: column; gap: 4px; transition: border-color .15s ease, background .15s ease; position: relative; min-width: 0; }
.xh-stock-tile:hover { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
.xh-stock-tile.is-selected { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-1)); box-shadow: 0 0 0 1px var(--dsw-alias-brand-primary); }
.xh-stock-tile-top { display: flex; align-items: center; justify-content: space-between; gap: 5px; min-width: 0; }
.xh-stock-name { font-weight: 650; font-size: 13px; letter-spacing: .01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.xh-stock-tile-top .xh-tag { font-size: 9.5px; padding: 1px 5px; flex: 0 0 auto; }
.xh-stock-tile-mid { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
.xh-stock-price { font-size: 18px; font-weight: 700; letter-spacing: -.01em; font-variant-numeric: tabular-nums; }
.xh-stock-tile-bot { display: flex; align-items: center; gap: 5px; font-size: 10px; color: var(--dsw-alias-label-secondary); min-width: 0; }
.xh-spark { flex: 0 0 auto; display: block; }
.xh-spark.up { color: var(--dsw-alias-state-error-primary); }
.xh-spark.down { color: var(--dsw-alias-state-success-primary); }
    .xh-held-flag { margin-left: auto; color: var(--dsw-alias-brand-primary); font-weight: 600; white-space: nowrap; }
    .xh-held-flag.xh-short-flag { color: var(--dsw-alias-state-warn-primary); }
.xh-mode-pill { display: inline-flex; align-items: center; gap: 5px; font-size: 10.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }

/* ---------- quote header & chart ---------- */
.xh-quote-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
.xh-quote-title { min-width: 0; }
.xh-quote-title-row { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.xh-quote-name { font-size: 18px; font-weight: 750; margin: 0; letter-spacing: .01em; line-height: 1.35; display: flex; align-items: baseline; gap: 7px; flex-wrap: wrap; }
.xh-quote-code { font-size: 10.5px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; letter-spacing: .04em; font-weight: 400; }
.xh-quote-line { display: flex; align-items: baseline; gap: 9px; flex-wrap: wrap; margin-top: 4px; }
.xh-quote-price { font-size: 32px; font-weight: 750; letter-spacing: -.03em; font-variant-numeric: tabular-nums; line-height: 1.15; }
.xh-quote-change { font-size: 12.5px; font-weight: 650; font-variant-numeric: tabular-nums; white-space: nowrap; }
.xh-quote-asof { font-size: 10.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.xh-quote-ohlc { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; margin: 2px 0 11px; padding: 8px 11px; border-radius: 11px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 32%, transparent); border: 1px solid var(--dsw-alias-border-l1); }
.xh-quote-stat { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 10.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; min-width: 0; }
.xh-quote-stat span { overflow: hidden; text-overflow: ellipsis; }
.xh-quote-stat b { font-size: 12px; color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; font-weight: 600; }
.xh-quote-head .xh-range-wrap { flex: 0 0 auto; margin-top: 2px; }
.xh-range-wrap { display: inline-flex; gap: 3px; padding: 3px; border-radius: 9px; background: var(--dsw-alias-bg-layer-2); }
.xh-range-btn { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 11px; padding: 4px 9px; border-radius: 7px; line-height: 1.4; white-space: nowrap; }
.xh-range-btn:hover { color: var(--dsw-alias-label-primary); }
.xh-range-btn.is-active { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-weight: 600; box-shadow: 0 1px 3px color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent); }
.xh-chart-wrap { overflow-x: auto; margin: 0 -4px; padding: 0 4px; }
.xh-chart-svg { display: block; width: 100%; min-width: 560px; height: auto; }
.xh-axis-text { fill: var(--dsw-alias-label-secondary); font-size: 10px; font-variant-numeric: tabular-nums; }
.xh-live-text { fill: var(--dsw-alias-brand-primary); font-size: 10px; font-weight: 600; font-variant-numeric: tabular-nums; }
.xh-grid-line { stroke: var(--dsw-alias-border-l1); stroke-width: 1; stroke-dasharray: 3 5; }
.xh-axis-line { stroke: var(--dsw-alias-border-l1); stroke-width: 1; }
.xh-candle { color: var(--dsw-alias-label-secondary); }
.xh-candle.up { color: var(--dsw-alias-state-error-primary); }
.xh-candle.down { color: var(--dsw-alias-state-success-primary); }
.xh-candle.flat { color: var(--dsw-alias-label-secondary); }
.xh-ma-line { fill: none; stroke: var(--dsw-alias-brand-primary); stroke-width: 1.8; stroke-linejoin: round; stroke-linecap: round; }
.xh-ma-line.ma10 { stroke: var(--dsw-alias-state-warn-primary); stroke-width: 1.5; opacity: .9; }
.xh-live-line { stroke: var(--dsw-alias-brand-primary); stroke-width: 1; stroke-dasharray: 2 4; opacity: .55; }
.xh-chart-legend { display: flex; align-items: center; gap: 13px; flex-wrap: wrap; font-size: 10.5px; color: var(--dsw-alias-label-secondary); margin-top: 2px; }
.xh-legend-item { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
.xh-legend-swatch { width: 10px; height: 3px; border-radius: 2px; background: currentColor; display: inline-block; }
.xh-legend-swatch.ma { background: var(--dsw-alias-brand-primary); }
.xh-legend-swatch.ma10 { background: var(--dsw-alias-state-warn-primary); }
.xh-legend-swatch.up { background: var(--dsw-alias-state-error-primary); }
.xh-legend-swatch.down { background: var(--dsw-alias-state-success-primary); }
.xh-ohlc { font-size: 10.5px; color: var(--dsw-alias-label-secondary); margin-top: 5px; font-variant-numeric: tabular-nums; display: flex; gap: 4px 11px; flex-wrap: wrap; line-height: 1.7; }
.xh-ohlc b { color: var(--dsw-alias-label-primary); font-weight: 550; }

/* ---------- explain + company facts ---------- */
.xh-explain { margin-top: 13px; padding: 12px 13px; border-radius: 13px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-2)); border: 1px solid var(--dsw-alias-border-l1); }
.xh-explain-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 5px; }
.xh-explain-title { font-size: 12.5px; font-weight: 650; display: flex; align-items: center; gap: 6px; }
.xh-explain-when { font-size: 10.5px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.xh-explain-text { margin: 0; font-size: 12.5px; line-height: 1.8; color: var(--dsw-alias-label-primary); }
.xh-explain-empty { margin: 0; font-size: 12px; line-height: 1.75; color: var(--dsw-alias-label-secondary); }
.xh-driver-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
.xh-driver { font-size: 10.5px; padding: 2px 7px; border-radius: 6px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); white-space: nowrap; font-variant-numeric: tabular-nums; }
.xh-driver.up { color: var(--dsw-alias-state-error-primary); }
.xh-driver.down { color: var(--dsw-alias-state-success-primary); }
.xh-driver-note { margin: 6px 0 0; font-size: 10px; color: var(--dsw-alias-label-secondary); line-height: 1.6; }
.xh-company { margin-top: 12px; padding-top: 11px; border-top: 1px dashed var(--dsw-alias-border-l1); display: flex; flex-direction: column; gap: 6px; }
.xh-company-row { display: flex; gap: 8px; align-items: flex-start; font-size: 11.5px; line-height: 1.7; color: var(--dsw-alias-label-secondary); }
.xh-company-row b { color: var(--dsw-alias-label-primary); font-weight: 600; flex: 0 0 auto; }
.xh-company-row span { min-width: 0; overflow-wrap: anywhere; }

/* ---------- landing ---------- */
.xh-landing { max-width: 1120px; margin: 0 auto; padding: 42px 28px 48px; position: relative; }
.xh-landing::before { content: ''; position: absolute; inset: -40px 0 auto 0; height: 440px; pointer-events: none; background: radial-gradient(540px 280px at 78% 28%, color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent), transparent 70%), radial-gradient(360px 220px at 12% 8%, color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, transparent), transparent 70%); z-index: 0; }
.xh-landing > * { position: relative; z-index: 1; }
.xh-hero { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, .95fr); gap: 30px; align-items: center; min-height: 350px; }
.xh-kicker { display: inline-flex; align-items: center; gap: 7px; padding: 5px 10px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, transparent); color: var(--dsw-alias-brand-primary); font-size: 10.5px; font-weight: 600; letter-spacing: .05em; }
.xh-landing h1 { margin: 15px 0 8px; font-size: clamp(42px, 6vw, 62px); line-height: 1.08; letter-spacing: .02em; font-weight: 800; }
.xh-landing h1 em { font-style: normal; color: var(--dsw-alias-brand-primary); }
.xh-lead { margin: 0 0 17px; font-size: 14.5px; line-height: 1.9; color: var(--dsw-alias-label-secondary); max-width: 500px; }
.xh-lead strong { color: var(--dsw-alias-label-primary); font-weight: 600; }
.xh-start-row { display: flex; gap: 9px; flex-wrap: wrap; align-items: center; }
.xh-start-note { margin: 10px 0 0; font-size: 11px; color: var(--dsw-alias-label-secondary); line-height: 1.75; }
.xh-preview-strip { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 12px; }
.xh-preview-pill { font-size: 10.5px; color: var(--dsw-alias-label-secondary); border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; padding: 3px 9px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 60%, transparent); }
.xh-hero-art { position: relative; height: 340px; display: flex; align-items: center; justify-content: center; }
.xh-orbit { position: relative; width: 100%; max-width: 455px; aspect-ratio: 1.2 / 1; }
.xh-orbit-glow { position: absolute; inset: 8% 8%; border-radius: 50%; background: radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent), transparent 68%); filter: blur(6px); }
.xh-orbit-ring { position: absolute; border-radius: 50%; border: 1px dashed color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l1)); }
.xh-orbit-ring.r1 { inset: 5% 10%; }
.xh-orbit-ring.r2 { inset: 16% 22%; border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, var(--dsw-alias-border-l1)); }
.xh-orbit-ring.r3 { inset: 28% 34%; border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 34%, var(--dsw-alias-border-l1)); }
.xh-orbit-art { position: absolute; inset: 12% 9%; width: 82%; height: 76%; overflow: visible; }
.xh-float { position: absolute; display: flex; flex-direction: column; gap: 1px; padding: 8px 11px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 92%, transparent); backdrop-filter: blur(10px); box-shadow: 0 12px 30px color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent); min-width: 124px; animation: xh-float 7s ease-in-out infinite; }
.xh-float span { font-size: 9.5px; color: var(--dsw-alias-label-secondary); letter-spacing: .03em; }
.xh-float strong { font-size: 15px; font-weight: 750; font-variant-numeric: tabular-nums; letter-spacing: -.01em; line-height: 1.45; }
.xh-float small { font-size: 9px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
.xh-float.f1 { left: 0; top: 15%; animation-delay: -1.2s; }
.xh-float.f1 strong { color: var(--dsw-alias-state-error-primary); }
.xh-float.f2 { right: -2%; top: 7%; animation-delay: -3.4s; }
.xh-float.f2 strong { color: var(--dsw-alias-state-warn-primary); }
.xh-float.f3 { right: 3%; bottom: 4%; animation-delay: -5.1s; }
.xh-float.f3 strong { color: var(--dsw-alias-brand-primary); }
@keyframes xh-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-7px); } }
.xh-features { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 22px; }
.xh-feature { padding: 15px 15px 14px; border-radius: 15px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); }
.xh-feature-icon { width: 31px; height: 31px; border-radius: 10px; display: grid; place-items: center; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); color: var(--dsw-alias-brand-primary); margin-bottom: 8px; }
.xh-feature h3 { margin: 0 0 4px; font-size: 13.5px; font-weight: 650; letter-spacing: .01em; }
.xh-feature p { margin: 0; font-size: 11.5px; line-height: 1.75; color: var(--dsw-alias-label-secondary); }
.xh-landing-foot { margin-top: 20px; font-size: 10.5px; color: var(--dsw-alias-label-secondary); line-height: 1.8; text-align: center; }

/* ---------- shared state / loader ---------- */
.xh-loader { height: 100%; min-height: 360px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; }
.xh-spinner { width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--dsw-alias-border-l2); border-top-color: var(--dsw-alias-brand-primary); animation: xh-spin .8s linear infinite; }
@keyframes xh-spin { to { transform: rotate(360deg); } }
.xh-state { max-width: 460px; margin: 56px auto; text-align: center; padding: 26px 24px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); border-radius: 18px; }
.xh-state h2 { margin: 0 0 6px; font-size: 17px; }
.xh-state p { margin: 0 0 16px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); line-height: 1.75; overflow-wrap: anywhere; }
.xh-footer { margin-top: 22px; text-align: center; font-size: 10.5px; color: var(--dsw-alias-label-secondary); line-height: 1.8; }
.xh-crash { height: 100%; min-height: 340px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 28px; text-align: center; color: var(--dsw-alias-label-primary); }
.xh-crash h2 { margin: 0; font-size: 17px; }
.xh-crash p { margin: 0 0 6px; max-width: 440px; font-size: 12.5px; line-height: 1.75; color: var(--dsw-alias-label-secondary); }

/* ---------- trade panel ---------- */
.xh-trade { padding: 16px 16px 14px; display: flex; flex-direction: column; gap: 10px; }
.xh-trade-head { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; }
.xh-trade-name { margin: 2px 0 0; font-size: 17px; font-weight: 700; line-height: 1.35; }
.xh-trade-quote { text-align: right; flex: 0 0 auto; }
.xh-trade-quote strong { display: block; font-size: 21px; font-weight: 750; letter-spacing: -.02em; font-variant-numeric: tabular-nums; line-height: 1.25; }
.xh-trade-quote .xh-chip { margin-top: 3px; }
.xh-trade-tags { display: flex; gap: 5px; flex-wrap: wrap; align-items: center; }
.xh-holding-strip { display: flex; align-items: center; justify-content: space-between; gap: 7px; flex-wrap: wrap; padding: 8px 10px; border-radius: 10px; background: var(--dsw-alias-bg-layer-2); font-size: 11.5px; color: var(--dsw-alias-label-secondary); line-height: 1.65; }
.xh-holding-strip b { color: var(--dsw-alias-label-primary); font-weight: 600; font-variant-numeric: tabular-nums; }
.xh-seg { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; border-radius: 12px; background: var(--dsw-alias-bg-layer-2); }
.xh-seg-btn { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 13.5px; font-weight: 600; padding: 7px 10px; border-radius: 9px; line-height: 1.35; transition: background .15s ease, color .15s ease; }
.xh-seg-btn:hover:not(.is-active):not(:disabled) { color: var(--dsw-alias-label-primary); }
.xh-seg-btn.is-active.is-buy { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-state-error-primary); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, transparent); }
.xh-seg-btn.is-active.is-sell { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 15%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-state-success-primary); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, transparent); }
.xh-seg-btn:disabled { opacity: .5; }
.xh-lots-top { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.xh-lots-top label { font-weight: 600; color: var(--dsw-alias-label-primary); font-size: 12.5px; }
.xh-lots-row { display: flex; align-items: center; gap: 6px; }
.xh-step-btn { width: 36px; height: 38px; flex: 0 0 auto; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-primary); font-size: 18px; line-height: 1; display: grid; place-items: center; padding: 0; }
.xh-step-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
.xh-step-btn:disabled { opacity: .4; }
.xh-lots-input { flex: 1 1 auto; width: 100%; min-width: 0; height: 38px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 16px; font-weight: 650; text-align: center; font-variant-numeric: tabular-nums; padding: 0 8px; -moz-appearance: textfield; }
.xh-lots-input::-webkit-outer-spin-button, .xh-lots-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.xh-lots-unit { font-size: 12px; color: var(--dsw-alias-label-secondary); flex: 0 0 auto; padding-right: 2px; }
.xh-quick-row { display: flex; gap: 6px; flex-wrap: wrap; }
.xh-quick-btn { appearance: none; flex: 1 1 auto; border: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-secondary); font-size: 11px; padding: 5px 6px; border-radius: 8px; line-height: 1.45; white-space: nowrap; transition: background .15s ease, color .15s ease, border-color .15s ease; }
.xh-quick-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }
.xh-quick-btn:disabled { opacity: .42; }
.xh-preview { border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-base) 35%, var(--dsw-alias-bg-layer-1)); padding: 10px 11px; display: flex; flex-direction: column; gap: 5px; }
.xh-prev-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 1.65; }
.xh-prev-row > span:first-child { color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.xh-prev-row > span:last-child { font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; }
.xh-prev-strong > span:last-child { font-size: 13px; font-weight: 700; }
.xh-prev-hint { font-size: 11px; line-height: 1.7; color: var(--dsw-alias-label-secondary); padding-top: 6px; border-top: 1px dashed var(--dsw-alias-border-l1); }
.xh-prev-err { color: var(--dsw-alias-state-error-primary); }
.xh-prev-warn { color: var(--dsw-alias-state-warn-primary); }
.xh-finished-note { padding: 9px 11px; border-radius: 10px; border: 1px dashed var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); font-size: 11.5px; line-height: 1.7; color: var(--dsw-alias-label-secondary); }
.xh-impact-track { position: relative; height: 5px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); margin: 2px 0 1px; overflow: hidden; }
.xh-impact-zero { position: absolute; left: 50%; top: 0; bottom: 0; width: 1px; background: var(--dsw-alias-border-l2); }
.xh-impact-bar { position: absolute; top: 0; bottom: 0; width: var(--xh-impact-w, 0%); border-radius: 999px; background: currentColor; }
.xh-impact-bar.up { color: var(--dsw-alias-state-error-primary); left: 50%; }
.xh-impact-bar.down { color: var(--dsw-alias-state-success-primary); right: 50%; }
.xh-trade-submit { width: 100%; padding: 11px 14px; font-size: 14px; border-radius: 11px; }
.xh-trade-rule { margin: 0; text-align: center; font-size: 10px; color: var(--dsw-alias-label-secondary); line-height: 1.7; }
.xh-major { padding-top: 9px; border-top: 1px dashed var(--dsw-alias-border-l1); font-size: 10.5px; color: var(--dsw-alias-label-secondary); display: flex; flex-direction: column; gap: 5px; line-height: 1.6; }
.xh-major-head { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
.xh-major-head b { color: var(--dsw-alias-label-primary); font-weight: 600; font-size: 11.5px; }
.xh-major-track { height: 5px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.xh-major-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--dsw-alias-brand-primary), var(--dsw-alias-state-warn-primary)); transition: width .3s ease; }
.xh-owner-badge { color: var(--dsw-alias-state-warn-primary); font-weight: 650; }

/* ---------- lower tabs ---------- */
.xh-lower { margin-top: 16px; overflow: hidden; }
.xh-tabs { display: flex; align-items: center; gap: 2px; padding: 5px 10px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); overflow-x: auto; }
.xh-tab { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 13px; font-weight: 550; padding: 11px 13px 10px; border-radius: 10px 10px 0 0; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; box-shadow: inset 0 -2px 0 transparent; transition: color .15s ease, background .15s ease; }
.xh-tab:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
.xh-tab.is-active { color: var(--dsw-alias-label-primary); font-weight: 650; box-shadow: inset 0 -2px 0 var(--dsw-alias-brand-primary); }
.xh-tab-badge { display: inline-flex; align-items: center; justify-content: center; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 999px; background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary-foreground); font-size: 9.5px; font-weight: 700; line-height: 1; }
.xh-tab-body { padding: 19px 20px 21px; }
.xh-tab-lead { margin: 0 0 12px; font-size: 12px; line-height: 1.75; color: var(--dsw-alias-label-secondary); }

/* ---------- learn ---------- */
.xh-learn-top { display: flex; justify-content: space-between; gap: 14px; align-items: flex-start; flex-wrap: wrap; margin-bottom: 4px; }
.xh-learn-month { margin: 0; font-size: 16px; font-weight: 700; line-height: 1.4; }
.xh-learn-tagline { margin: 2px 0 0; font-size: 12px; color: var(--dsw-alias-brand-primary); font-weight: 550; }
.xh-learn-intro { margin: 7px 0 13px; font-size: 12.5px; line-height: 1.8; color: var(--dsw-alias-label-secondary); max-width: 780px; }
.xh-progress-pill { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); border-radius: 999px; padding: 5px 10px; white-space: nowrap; }
.xh-card-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
.xh-lesson { appearance: none; text-align: left; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-base) 24%, var(--dsw-alias-bg-layer-1)); border-radius: 13px; padding: 12px 13px; display: flex; flex-direction: column; gap: 5px; color: var(--dsw-alias-label-primary); transition: border-color .15s ease, background .15s ease; min-width: 0; }
.xh-lesson:hover { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); }
.xh-lesson-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.xh-lesson-num { font-size: 10px; color: var(--dsw-alias-label-secondary); letter-spacing: .09em; font-weight: 600; }
.xh-read-flag { font-size: 10px; color: var(--dsw-alias-label-secondary); display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.xh-read-flag.is-done { color: var(--dsw-alias-state-success-primary); }
.xh-lesson-title { font-size: 13.5px; font-weight: 650; line-height: 1.45; margin: 0; }
.xh-lesson-preview { margin: 0; font-size: 11.5px; line-height: 1.7; color: var(--dsw-alias-label-secondary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.xh-lesson-foot { display: flex; align-items: center; gap: 4px; font-size: 11px; color: var(--dsw-alias-brand-primary); font-weight: 550; margin-top: 1px; }
.xh-chapter { margin-top: 17px; padding-top: 15px; border-top: 1px dashed var(--dsw-alias-border-l1); }
.xh-chapter-locked { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 10px; padding: 9px 12px; border: 1px dashed var(--dsw-alias-border-l1); border-radius: 11px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.6; }
.xh-chapter-locked span:last-child { font-size: 10.5px; white-space: nowrap; color: var(--dsw-alias-label-secondary); }
.xh-rules { margin-top: 17px; padding-top: 15px; border-top: 1px dashed var(--dsw-alias-border-l1); }
.xh-rules h4 { margin: 0 0 4px; font-size: 12.5px; font-weight: 650; }
.xh-rules-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 9px; }
.xh-rule { padding: 9px 11px; border-radius: 10px; background: var(--dsw-alias-bg-layer-2); font-size: 11px; line-height: 1.7; color: var(--dsw-alias-label-secondary); }
.xh-rule b { display: block; color: var(--dsw-alias-label-primary); font-size: 11.5px; margin-bottom: 1px; font-weight: 650; }

/* ---------- holdings ---------- */
.xh-holdings-summary { display: flex; gap: 6px 20px; flex-wrap: wrap; align-items: baseline; margin-bottom: 11px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.xh-holdings-summary b { font-size: 16px; color: var(--dsw-alias-label-primary); font-weight: 700; font-variant-numeric: tabular-nums; margin-left: 4px; }
.xh-holdings-summary b.up { color: var(--dsw-alias-state-error-primary); }
.xh-holdings-summary b.down { color: var(--dsw-alias-state-success-primary); }
.xh-holding-list { display: flex; flex-direction: column; gap: 7px; }
.xh-holding-item { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 11px 12px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-base) 24%, var(--dsw-alias-bg-layer-1)); }
button.xh-holding-item { cursor: pointer; text-align: left; width: 100%; color: inherit; appearance: none; }
button.xh-holding-item:hover { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
.xh-holding-main { display: flex; flex-direction: column; gap: 2px; min-width: 155px; flex: 1 1 165px; }
.xh-holding-pos { display: flex; flex-direction: column; gap: 3px; flex: 1 1 300px; min-width: 0; }
.xh-holding-pos .xh-holding-nums { gap: 6px 16px; }
.xh-holding-name { font-size: 13.5px; font-weight: 650; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.xh-holding-sub { font-size: 10.5px; color: var(--dsw-alias-label-secondary); line-height: 1.65; }
.xh-holding-nums { display: flex; gap: 8px 18px; flex-wrap: wrap; align-items: center; }
.xh-holding-num { font-size: 10.5px; color: var(--dsw-alias-label-secondary); line-height: 1.55; white-space: nowrap; }
.xh-holding-num b { display: block; font-size: 13px; color: var(--dsw-alias-label-primary); font-weight: 650; font-variant-numeric: tabular-nums; }
.xh-holding-num b.up { color: var(--dsw-alias-state-error-primary); }
.xh-holding-num b.down { color: var(--dsw-alias-state-success-primary); }

/* ---------- ledger ---------- */
.xh-ledger { display: flex; flex-direction: column; gap: 6px; }
.xh-trade-row { display: flex; align-items: center; gap: 8px 11px; padding: 9px 11px; border-radius: 11px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-base) 24%, var(--dsw-alias-bg-layer-1)); flex-wrap: wrap; }
.xh-trade-day { font-size: 10.5px; color: var(--dsw-alias-label-secondary); min-width: 48px; font-variant-numeric: tabular-nums; }
.xh-side-pill { display: inline-flex; align-items: center; justify-content: center; min-width: 36px; padding: 2px 7px; border-radius: 6px; font-size: 10.5px; font-weight: 700; line-height: 1.5; white-space: nowrap; }
.xh-side-pill.buy { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 11%, transparent); }
.xh-side-pill.sell { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 11%, transparent); }
.xh-side-pill.short { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 13%, transparent); }
.xh-trade-main { flex: 1 1 170px; min-width: 0; }
.xh-trade-title { font-size: 12.5px; font-weight: 650; display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.xh-trade-sub { font-size: 10.5px; color: var(--dsw-alias-label-secondary); line-height: 1.65; margin-top: 1px; }
.xh-trade-nums { text-align: right; font-size: 11.5px; font-variant-numeric: tabular-nums; white-space: nowrap; line-height: 1.6; margin-left: auto; }
.xh-trade-nums b { font-weight: 650; display: block; }
.xh-empty { text-align: center; padding: 26px 16px 28px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.8; }
.xh-empty-icon { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center; margin: 0 auto 10px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-brand-primary); }
.xh-empty b { display: block; font-size: 14px; color: var(--dsw-alias-label-primary); margin-bottom: 3px; font-weight: 650; }

/* ---------- score ---------- */
.xh-score-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.xh-score-cell { padding: 10px 11px; border-radius: 11px; background: var(--dsw-alias-bg-layer-2); min-width: 0; }
.xh-score-cell span { display: block; font-size: 10.5px; color: var(--dsw-alias-label-secondary); margin-bottom: 2px; }
.xh-score-cell b { font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -.01em; display: block; line-height: 1.4; }
.xh-report-list { display: flex; flex-direction: column; gap: 6px; }
.xh-report-link { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; text-align: left; appearance: none; background: transparent; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; padding: 9px 11px; color: var(--dsw-alias-label-primary); font-size: 12px; }
.xh-report-link:hover { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
.xh-report-link .xh-chip { margin-left: auto; }
.xh-report-link small { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.xh-stock-progress-list { display: flex; flex-direction: column; gap: 8px; }
.xh-stock-progress { display: grid; grid-template-columns: 86px minmax(0, 1fr) 122px; gap: 10px; align-items: center; font-size: 11px; }
.xh-stock-progress-name { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.xh-stock-progress-track { height: 6px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.xh-stock-progress-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--dsw-alias-brand-primary), var(--dsw-alias-state-warn-primary)); }
.xh-stock-progress-val { text-align: right; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.xh-stock-progress-val.is-major { color: var(--dsw-alias-state-warn-primary); font-weight: 650; }

/* ---------- overlay & modal ---------- */
.xh-overlay { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 24px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 76%, transparent); backdrop-filter: blur(9px); -webkit-backdrop-filter: blur(9px); }
.xh-modal { width: 100%; max-width: 660px; max-height: min(88vh, 920px); display: flex; flex-direction: column; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); border-radius: 20px; box-shadow: 0 28px 80px color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent); overflow: hidden; animation: xh-pop .2s ease-out; outline: none; }
.xh-modal-sm { max-width: 460px; }
.xh-modal-md { max-width: 620px; }
.xh-modal-lg { max-width: 840px; }
.xh-modal-xl { max-width: 960px; }
@keyframes xh-pop { from { opacity: 0; transform: translateY(8px) scale(.985); } to { opacity: 1; transform: none; } }
.xh-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 19px 22px 12px; flex: 0 0 auto; }
.xh-modal-titles { min-width: 0; }
.xh-modal-title { margin: 3px 0 0; font-size: 20px; font-weight: 750; letter-spacing: -.01em; line-height: 1.35; }
.xh-modal-body { padding: 2px 22px 17px; overflow-y: auto; flex: 1 1 auto; min-height: 0; }
.xh-modal-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px 12px; flex-wrap: wrap; padding: 12px 22px 15px; border-top: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-base) 30%, var(--dsw-alias-bg-layer-1)); flex: 0 0 auto; }
.xh-foot-note { font-size: 11px; color: var(--dsw-alias-label-secondary); line-height: 1.6; flex: 1 1 140px; }
.xh-foot-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; flex: 0 0 auto; }

/* ---------- report modal ---------- */
.xh-rtabs { display: flex; gap: 4px; flex-wrap: nowrap; overflow-x: auto; margin: 0 0 13px; padding-bottom: 2px; }
.xh-rtab { appearance: none; border: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-secondary); font-size: 11.5px; padding: 4px 10px; border-radius: 999px; white-space: nowrap; line-height: 1.55; }
.xh-rtab:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.xh-rtab.is-active { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-label-primary-foreground); font-weight: 600; }
.xh-report-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 14px; }
.xh-kpi { padding: 9px 11px; border-radius: 11px; background: var(--dsw-alias-bg-layer-2); min-width: 0; }
.xh-kpi > span { display: block; font-size: 10px; color: var(--dsw-alias-label-secondary); margin-bottom: 2px; line-height: 1.5; }
.xh-kpi > strong { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.45; }
.xh-kpi > strong small { font-size: 10px; font-weight: 500; color: var(--dsw-alias-label-secondary); }
.xh-report-section { margin-top: 15px; }
.xh-report-section:first-child { margin-top: 0; }
.xh-report-h { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin: 0 0 7px; }
.xh-report-h h4 { margin: 0; font-size: 12.5px; font-weight: 650; }
.xh-report-h span { font-size: 10px; color: var(--dsw-alias-label-secondary); }
.xh-news-list { display: flex; flex-direction: column; gap: 6px; }
.xh-news-item { display: flex; align-items: flex-start; gap: 8px; padding: 8px 10px; border-radius: 10px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); font-size: 11.5px; line-height: 1.7; }
.xh-news-item.tone-good { border-left: 3px solid var(--dsw-alias-state-error-primary); }
.xh-news-item.tone-bad { border-left: 3px solid var(--dsw-alias-state-success-primary); }
.xh-news-tone { flex: 0 0 auto; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 5px; line-height: 1.65; margin-top: 1px; }
.tone-good .xh-news-tone { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 11%, transparent); }
.tone-bad .xh-news-tone { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 11%, transparent); }
.xh-news-body { min-width: 0; }
.xh-news-item strong { display: block; font-weight: 650; }
.xh-news-item p { margin: 1px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.65; }
.xh-dividend-box { margin-top: 10px; padding: 9px 11px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 36%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent); font-size: 11.5px; line-height: 1.75; }
.xh-dividend-box b { color: var(--dsw-alias-state-warn-primary); font-weight: 650; }
.xh-reason-list { display: flex; flex-direction: column; gap: 6px; }
.xh-reason-item { display: block; width: 100%; text-align: left; appearance: none; background: color-mix(in srgb, var(--dsw-alias-bg-base) 24%, var(--dsw-alias-bg-layer-1)); border: 1px solid var(--dsw-alias-border-l1); border-radius: 11px; padding: 9px 11px; color: var(--dsw-alias-label-primary); transition: border-color .15s ease, background .15s ease; }
.xh-reason-item:hover { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-2); }
.xh-reason-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 3px; }
.xh-reason-name { font-size: 12.5px; font-weight: 650; display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
.xh-reason-name em { font-style: normal; font-size: 10px; color: var(--dsw-alias-label-secondary); font-weight: 400; letter-spacing: .04em; }
.xh-reason-text { margin: 0; font-size: 11.5px; line-height: 1.75; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.xh-reason-badges { display: flex; gap: 5px; align-items: center; flex: 0 0 auto; }
.xh-month-hero { padding: 12px 14px; border-radius: 13px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-2)); border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 21%, var(--dsw-alias-border-l1)); margin-bottom: 11px; }
.xh-month-hero-top { display: flex; justify-content: space-between; gap: 8px 12px; align-items: center; flex-wrap: wrap; }
.xh-month-hero h3 { margin: 0; font-size: 14.5px; font-weight: 700; }
.xh-month-hero p { margin: 4px 0 0; font-size: 11.5px; color: var(--dsw-alias-label-secondary); line-height: 1.75; }
.xh-review-q { display: flex; gap: 8px; align-items: flex-start; padding: 10px 11px; border-radius: 11px; border: 1px dashed var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); font-size: 12px; line-height: 1.75; margin-top: 11px; }
.xh-review-q b { flex: 0 0 auto; font-weight: 650; color: var(--dsw-alias-brand-primary); }
.xh-final-hero { text-align: center; padding: 6px 12px 12px; }
.xh-final-score { font-size: 46px; line-height: 1.15; font-weight: 750; letter-spacing: -.035em; font-variant-numeric: tabular-nums; margin: 3px 0 3px; }
.xh-final-verdict { font-size: 12.5px; color: var(--dsw-alias-label-secondary); line-height: 1.75; max-width: 540px; margin: 5px auto 0; }
.xh-comment-box { margin-top: 12px; padding: 11px 13px; border-radius: 12px; background: var(--dsw-alias-bg-layer-2); font-size: 12px; line-height: 1.8; }
.xh-comment-box p { margin: 0 0 5px; }
.xh-comment-box p:last-child { margin-bottom: 0; }
.xh-comment-box b { font-weight: 650; }
.xh-rank-list { display: flex; flex-direction: column; gap: 4px; }
.xh-rank-row { display: flex; align-items: center; gap: 8px; font-size: 11.5px; padding: 5px 8px; border-radius: 8px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 20%, transparent); }
.xh-rank-index { width: 17px; font-size: 10px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; flex: 0 0 auto; }
.xh-rank-name { flex: 1 1 auto; font-weight: 550; min-width: 0; }
.xh-rank-row .xh-chip { flex: 0 0 auto; }

/* ---------- guide & article ---------- */
.xh-guide-lead { font-size: 13px; line-height: 1.85; color: var(--dsw-alias-label-primary); margin: 0 0 12px; }
.xh-guide-steps { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; margin-bottom: 11px; }
.xh-guide-step { display: flex; gap: 8px; padding: 9px 10px; border-radius: 11px; background: var(--dsw-alias-bg-layer-2); font-size: 11.5px; line-height: 1.7; color: var(--dsw-alias-label-secondary); }
.xh-step-no { width: 20px; height: 20px; border-radius: 7px; background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary-foreground); font-size: 10px; font-weight: 700; display: grid; place-items: center; flex: 0 0 auto; margin-top: 1px; }
.xh-guide-step b { display: block; color: var(--dsw-alias-label-primary); font-weight: 650; font-size: 12px; margin-bottom: 1px; }
.xh-guide-block { margin-top: 11px; padding-top: 11px; border-top: 1px dashed var(--dsw-alias-border-l1); }
.xh-guide-block h4 { margin: 0 0 5px; font-size: 12.5px; font-weight: 650; }
.xh-guide-block p, .xh-guide-block li { font-size: 11.5px; line-height: 1.8; color: var(--dsw-alias-label-secondary); margin: 0; }
.xh-guide-block ul { margin: 0; padding-left: 17px; }
.xh-guide-block li { margin-bottom: 2px; }
.xh-guide-block b { color: var(--dsw-alias-label-primary); font-weight: 600; }
.xh-article-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
.xh-article-body p { margin: 0 0 11px; font-size: 13.5px; line-height: 1.95; color: var(--dsw-alias-label-primary); letter-spacing: .01em; }
.xh-article-body p:last-child { margin-bottom: 0; }
.xh-takeaway { margin-top: 13px; padding: 12px 13px; border-radius: 12px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-layer-2)); border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, var(--dsw-alias-border-l1)); }
.xh-takeaway .xh-eyebrow { margin-bottom: 3px; color: var(--dsw-alias-brand-primary); }
.xh-takeaway p { margin: 0; font-size: 13px; line-height: 1.8; font-weight: 550; }
.xh-ingame { margin-top: 9px; padding: 10px 12px; border-radius: 12px; border: 1px dashed var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
.xh-ingame .xh-eyebrow { margin-bottom: 3px; }
.xh-ingame p { margin: 0; font-size: 12px; line-height: 1.8; color: var(--dsw-alias-label-secondary); }

/* ---------- receipt ---------- */
.xh-receipt-hero { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 0 0 11px; margin-bottom: 10px; border-bottom: 1px dashed var(--dsw-alias-border-l1); }
.xh-receipt-hero strong { font-size: 18px; font-weight: 700; }
.xh-receipt-hero .xh-quote-code { font-size: 11px; }
.xh-receipt-big { display: flex; gap: 16px 22px; flex-wrap: wrap; align-items: flex-end; margin-bottom: 11px; }
.xh-receipt-big > div > span { display: block; font-size: 10.5px; color: var(--dsw-alias-label-secondary); margin-bottom: 1px; }
.xh-receipt-big > div > strong { font-size: 24px; font-weight: 750; letter-spacing: -.02em; font-variant-numeric: tabular-nums; line-height: 1.3; }
.xh-receipt-rows { display: flex; flex-direction: column; gap: 5px; padding: 10px 12px; border-radius: 12px; background: var(--dsw-alias-bg-layer-2); }
.xh-receipt-impact { margin-top: 9px; padding: 9px 11px; border-radius: 11px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, var(--dsw-alias-border-l1)); font-size: 12px; line-height: 1.75; }
.xh-receipt-message { margin-top: 9px; font-size: 11.5px; line-height: 1.8; color: var(--dsw-alias-label-secondary); white-space: pre-line; }

/* ---------- report archive ---------- */
.xh-archive { display: flex; flex-direction: column; gap: 12px; }
.xh-archive-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.xh-archive-intro { min-width: 0; }
.xh-archive-title { display: flex; align-items: center; gap: 6px; font-size: 15px; font-weight: 700; letter-spacing: .01em; }
.xh-archive-title svg { color: var(--dsw-alias-brand-primary); }
.xh-archive-desc { margin-top: 3px; font-size: 11.5px; line-height: 1.75; color: var(--dsw-alias-label-secondary); max-width: 760px; }
.xh-archive-path-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 11px; border-radius: 10px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); font-size: 11px; line-height: 1.65; }
.xh-archive-path-label { flex: 0 0 auto; color: var(--dsw-alias-label-secondary); font-weight: 600; }
.xh-archive-path { flex: 1 1 220px; min-width: 0; overflow-wrap: anywhere; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; font-size: 11px; color: var(--dsw-alias-label-primary); }
.xh-archive-copy { appearance: none; border: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-secondary); border-radius: 7px; padding: 3px 8px; font-size: 10.5px; line-height: 1.5; flex: 0 0 auto; cursor: pointer; }
.xh-archive-copy:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }
.xh-archive-grid { display: grid; grid-template-columns: minmax(0, 258px) minmax(0, 1fr); gap: 12px; align-items: start; }
.xh-archive-games { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.xh-archive-col-title { font-size: 10.5px; font-weight: 650; color: var(--dsw-alias-label-secondary); letter-spacing: .04em; padding: 0 2px 1px; }
.xh-archive-game { appearance: none; width: 100%; text-align: left; color: inherit; cursor: pointer; display: flex; flex-direction: column; gap: 4px; padding: 10px 11px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-base) 24%, var(--dsw-alias-bg-layer-1)); transition: border-color .15s ease, background .15s ease; }
.xh-archive-game:hover { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
.xh-archive-game.is-active { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, var(--dsw-alias-bg-layer-1)); }
.xh-archive-game-top { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
.xh-archive-game-title { font-size: 12.5px; font-weight: 650; line-height: 1.55; overflow-wrap: anywhere; }
.xh-archive-game-top .xh-chip { font-size: 9.5px; padding: 1px 6px; }
.xh-archive-current-pill { color: var(--dsw-alias-brand-primary) !important; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 32%, transparent); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent) !important; }
.xh-archive-game-sub { font-size: 10.5px; color: var(--dsw-alias-label-secondary); line-height: 1.65; overflow-wrap: anywhere; }
.xh-archive-game-stats { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--dsw-alias-label-secondary); line-height: 1.6; font-variant-numeric: tabular-nums; }
.xh-archive-game-stats b { color: var(--dsw-alias-label-primary); font-weight: 650; font-size: 12px; }
.xh-archive-game-stats .up { color: var(--dsw-alias-state-error-primary); }
.xh-archive-game-stats .down { color: var(--dsw-alias-state-success-primary); }
.xh-archive-game-foot { font-size: 10.5px; color: var(--dsw-alias-label-secondary); line-height: 1.65; }
.xh-archive-viewer { min-width: 0; display: flex; flex-direction: column; gap: 9px; padding: 12px; border-radius: 13px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-base) 22%, var(--dsw-alias-bg-layer-1)); }
.xh-archive-viewer-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.xh-archive-reports { display: flex; flex-wrap: wrap; gap: 6px; }
.xh-archive-report { appearance: none; display: flex; align-items: center; justify-content: space-between; gap: 10px; text-align: left; border: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-primary); border-radius: 10px; padding: 7px 9px; cursor: pointer; flex: 1 1 200px; min-width: 0; }
.xh-archive-report:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
.xh-archive-report.is-active { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 50%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, transparent); }
.xh-archive-report:disabled { opacity: .62; }
.xh-archive-report-main { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.xh-archive-report-label { font-size: 11.5px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
.xh-archive-report-file { font-size: 9.5px; color: var(--dsw-alias-label-secondary); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; overflow-wrap: anywhere; }
.xh-archive-report-kind { flex: 0 0 auto; font-size: 10px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); border-radius: 6px; padding: 2px 6px; line-height: 1.5; white-space: nowrap; }
.xh-archive-report-error { font-size: 11.5px; color: var(--dsw-alias-state-error-primary); line-height: 1.7; padding: 8px 10px; border-radius: 9px; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 9%, transparent); }
.xh-archive-preview { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.xh-archive-preview-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 12px; font-weight: 650; }
.xh-archive-preview-kind { font-size: 10px; font-weight: 650; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); border-radius: 6px; padding: 2px 6px; line-height: 1.5; }
.xh-archive-preview-file { font-size: 10px; font-weight: 400; color: var(--dsw-alias-label-secondary); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; overflow-wrap: anywhere; }
.xh-archive-text { margin: 0; padding: 12px 13px; border-radius: 11px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; font-size: 11.5px; line-height: 1.8; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 480px; overflow: auto; tab-size: 2; }
.xh-archive-hint { display: flex; align-items: flex-start; gap: 6px; padding: 12px; border-radius: 10px; border: 1px dashed var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.75; }
.xh-archive-hint svg { flex: 0 0 auto; margin-top: 2px; color: var(--dsw-alias-brand-primary); }
.xh-archive-empty { border: 1px dashed var(--dsw-alias-border-l2); border-radius: 13px; padding: 26px 18px 28px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 22%, var(--dsw-alias-bg-layer-1)); }
.xh-archive-spinner { display: inline-block; margin: 0 auto 10px; width: 22px; height: 22px; }
.xh-archive-banner { display: flex; align-items: flex-start; gap: 7px; padding: 8px 10px; margin-bottom: 10px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-2)); border-radius: 10px; font-size: 11px; line-height: 1.75; color: var(--dsw-alias-label-secondary); }
.xh-archive-banner b { color: var(--dsw-alias-label-primary); font-weight: 600; }
.xh-archive-banner svg { color: var(--dsw-alias-brand-primary); }
.xh-archive-path-inline { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; font-size: 10.5px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); border-radius: 5px; padding: 1px 4px; overflow-wrap: anywhere; }

/* ---------- responsive ---------- */
@media (max-width: 1180px) {
  .xh-main { grid-template-columns: minmax(0, 1fr) 326px; grid-template-areas: "watch trade" "center trade"; }
  .xh-watch { position: static; max-height: none; overflow: visible; }
  .xh-watch .xh-stock-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .xh-watch .xh-stock-tile { display: flex; flex-direction: column; align-items: stretch; gap: 4px; padding: 9px 10px 8px; }
  .xh-watch .xh-stock-tile-top, .xh-watch .xh-stock-tile-mid, .xh-watch .xh-stock-tile-bot { grid-area: auto; }
  .xh-watch .xh-stock-tile-top { justify-content: space-between; }
  .xh-watch .xh-stock-tile-mid { justify-content: space-between; }
  .xh-watch .xh-stock-tile-bot { justify-content: flex-start; }
  .xh-watch .xh-spark { display: block; }
  .xh-watch .xh-stock-price { font-size: 18px; }
  .xh-watch .xh-stock-tile.is-selected::before { display: none; }
}
@media (max-width: 1120px) {
  .xh-hero { grid-template-columns: 1fr; gap: 6px; }
  .xh-hero-art { height: 320px; max-width: 520px; margin: 0 auto; width: 100%; }
  .xh-orbit { max-width: 450px; }
}
@media (max-width: 900px) {
  .xh-main { grid-template-columns: 1fr; grid-template-areas: "watch" "center" "trade"; }
  .xh-col-right { position: static; }
  .xh-top-actions { flex: 1 1 auto; justify-content: flex-end; }
  .xh-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .xh-score-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .xh-report-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .xh-rules-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .xh-features { grid-template-columns: 1fr; }
  .xh-feature { display: flex; align-items: flex-start; gap: 11px; }
  .xh-feature-icon { flex: 0 0 auto; margin-bottom: 0; }
}
@media (max-width: 760px) {
  .xh-topbar-in { padding: 10px 16px 9px; }
  .xh-top-actions { flex: 1 1 100%; justify-content: flex-start; }
  .xh-shell { padding: 15px 15px 38px; }
  .xh-landing { padding: 28px 16px 36px; }
  .xh-stock-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .xh-watch .xh-stock-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .xh-card-grid { grid-template-columns: 1fr; }
  .xh-guide-steps { grid-template-columns: 1fr; }
  .xh-overlay { padding: 12px; }
  .xh-modal { max-height: 92vh; border-radius: 16px; }
  .xh-modal-head { padding: 15px 16px 10px; }
  .xh-modal-body { padding: 2px 16px 14px; }
  .xh-modal-foot { padding: 11px 16px 14px; }
  .xh-tab-body { padding: 15px 15px 17px; }
  .xh-watch, .xh-chart-card { padding: 13px 13px 12px; }
  .xh-trade { padding: 14px 13px 13px; }
  .xh-brand-sub { display: none; }
  .xh-brand-mark { width: 36px; height: 36px; border-radius: 11px; }
  .xh-brand-name { font-size: 16px; }
  .xh-chart-svg { min-width: 520px; }
  .xh-stock-progress { grid-template-columns: 74px minmax(0, 1fr) 98px; gap: 7px; font-size: 10.5px; }
  .xh-float { min-width: 104px; padding: 6px 8px; border-radius: 10px; }
  .xh-float strong { font-size: 13px; }
  .xh-float small { display: none; }
  .xh-hero-art { height: 270px; }
  .xh-orbit { max-width: 390px; }
  .xh-landing h1 { font-size: 42px; }
  .xh-lead { font-size: 13.5px; }
  .xh-holding-item { align-items: flex-start; }
  .xh-holding-nums { width: 100%; justify-content: flex-start; }
  .xh-trade-nums { margin-left: 0; width: 100%; text-align: left; display: flex; flex-wrap: wrap; gap: 4px 16px; }
  .xh-trade-nums b { display: inline; }
  .xh-archive-grid { grid-template-columns: 1fr; }
  .xh-archive-games { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .xh-archive-col-title { grid-column: 1 / -1; }
  .xh-archive-text { max-height: 360px; }
}
@media (max-width: 480px) {
  .xh-stock-grid { grid-template-columns: 1fr; }
  .xh-watch .xh-stock-grid { grid-template-columns: 1fr; }
  .xh-stats { grid-template-columns: 1fr; }
  .xh-quote-ohlc { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .xh-quote-price { font-size: 28px; }
  .xh-score-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .xh-rules-grid { grid-template-columns: 1fr; }
  .xh-top-actions .xh-optional { display: none; }
  .xh-float.f1 { left: -2%; top: 12%; }
  .xh-float.f2 { right: -2%; top: 2%; }
  .xh-float.f3 { right: 0; bottom: 0; }
  .xh-hero-art { height: 240px; }
  .xh-float { min-width: 92px; padding: 5px 7px; }
  .xh-float strong { font-size: 12px; }
  .xh-float span { font-size: 9px; }
  .xh-final-score { font-size: 38px; }
  .xh-modal-title { font-size: 18px; }
  .xh-tabs { padding: 4px 6px 0; }
  .xh-tab { padding: 10px 10px 9px; font-size: 12.5px; }
  .xh-archive-games { grid-template-columns: 1fr; }
  .xh-archive-top { align-items: flex-start; }
  .xh-archive-path { flex-basis: 100%; }
  .xh-opt-grid { grid-template-columns: 1fr; }
  .xh-infinite-check { margin-left: 0; }
}
@media (max-width: 600px) {
  .xh-opt-grid { grid-template-columns: 1fr; }
  .xh-infinite-check { margin-left: 0; }
}

/* ---------- 新玩法：玩法选项 / 杠杆 / 做空 / 主动结束 ---------- */
.xh-btn-quiet { border-color: transparent; background: transparent; color: var(--dsw-alias-label-secondary); }
.xh-btn-quiet:hover:not(:disabled) { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l1); }
    .xh-seg-four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .xh-seg-four .xh-seg-btn { padding-left: 4px; padding-right: 4px; font-size: 12.5px; white-space: nowrap; }
.xh-seg-btn.is-active.is-short { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-state-warn-primary); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-warn-primary) 35%, transparent); }
.xh-seg-btn.is-active.is-cover { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-brand-primary); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, transparent); }
.xh-tag-rule { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-layer-2)); }
.xh-lev-row { display: flex; flex-direction: column; gap: 5px; padding: 8px 9px; border-radius: 10px; background: var(--dsw-alias-bg-layer-2); }
.xh-lev-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.xh-lev-head b { color: var(--dsw-alias-label-primary); font-size: 11.5px; }
.xh-lev-note { font-size: 10px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }
.xh-lev-opts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.xh-lev-btn { border: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-secondary); border-radius: 8px; padding: 5px 4px; font-size: 11px; cursor: pointer; text-align: center; }
.xh-lev-btn:hover:not(:disabled) { color: var(--dsw-alias-label-primary); }
.xh-lev-btn.is-active { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); font-weight: 650; }
.xh-reset-options { margin-top: 13px; padding: 10px 11px 11px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 55%, transparent); }
    .xh-opt-grid { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; }
    .xh-opt-check { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-primary); line-height: 1.5; cursor: pointer; user-select: none; white-space: nowrap; }
.xh-opt-check input { width: 14px; height: 14px; accent-color: var(--dsw-alias-brand-primary); margin: 0; flex: 0 0 auto; }
.xh-opt-check.is-locked, .xh-opt-check input:disabled { cursor: not-allowed; opacity: .55; }
.xh-days-row { display: flex; align-items: center; gap: 7px; margin-top: 9px; font-size: 12px; color: var(--dsw-alias-label-primary); flex-wrap: wrap; }
.xh-days-input { width: 84px; height: 32px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); padding: 0 9px; font-size: 12.5px; font-weight: 600; font-variant-numeric: tabular-nums; text-align: center; }
.xh-days-input:disabled { opacity: .6; }
.xh-days-unit { color: var(--dsw-alias-label-secondary); margin-right: 6px; }
.xh-infinite-check { margin-left: auto; }
.xh-opt-lock { display: flex; gap: 6px; align-items: flex-start; margin-top: 9px; font-size: 11px; line-height: 1.7; color: var(--dsw-alias-label-secondary); }
.xh-opt-lock svg { flex: 0 0 auto; margin-top: 2px; color: var(--dsw-alias-state-warn-primary); }
.xh-opt-note { margin: 9px 0 0; font-size: 10.5px; line-height: 1.75; color: var(--dsw-alias-label-secondary); }
.xh-rules-banner { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin: 0 0 12px; padding: 7px 10px; border-radius: 10px; border: 1px dashed color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, transparent); font-size: 11.5px; }
.xh-rules-label { color: var(--dsw-alias-label-secondary); font-weight: 600; }
.xh-rule-chip { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, var(--dsw-alias-bg-layer-2)); color: var(--dsw-alias-brand-primary); font-weight: 600; font-size: 11px; }
.xh-finish-summary { border-radius: 11px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 55%, transparent); padding: 6px 11px; display: flex; flex-direction: column; gap: 0; }
.xh-finish-row { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 6px 0; font-size: 12px; color: var(--dsw-alias-label-secondary); border-bottom: 1px dashed var(--dsw-alias-border-l1); }
.xh-finish-row:last-child { border-bottom: 0; }
.xh-finish-row strong { color: var(--dsw-alias-label-primary); font-size: 12.5px; font-variant-numeric: tabular-nums; }
.xh-progress-track-infinite { opacity: .65; }

/* ---------- 基金 ---------- */
.xh-fund { display: flex; flex-direction: column; gap: 12px; }
.xh-fund-workspace { margin-top: 0; padding: 17px 20px 20px; overflow: hidden; }
.xh-fund > .xh-tab-lead { margin: 0; }
.xh-fund-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.xh-fund-card { appearance: none; text-align: left; color: var(--dsw-alias-label-primary); cursor: pointer; min-width: 0; display: flex; flex-direction: column; gap: 4px; padding: 11px 12px 10px; border-radius: 14px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-base) 28%, var(--dsw-alias-bg-layer-1)); transition: border-color .15s ease, background .15s ease; }
.xh-fund-card:hover { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
.xh-fund-card.is-selected { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)); box-shadow: 0 0 0 1px var(--dsw-alias-brand-primary); }
.xh-fund-card-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; }
.xh-fund-name { font-size: 12.5px; font-weight: 650; line-height: 1.45; overflow-wrap: anywhere; }
.xh-fund-badge { flex: 0 0 auto; padding: 1px 7px; border-radius: 999px; font-size: 9.5px; font-weight: 650; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); white-space: nowrap; }
.xh-fund-code { font-size: 10px; color: var(--dsw-alias-label-secondary); line-height: 1.55; }
.xh-fund-nav-row { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; margin-top: 1px; }
.xh-fund-nav { font-size: 19px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -.01em; line-height: 1.3; }
.xh-fund-spark { height: 24px; display: flex; align-items: center; overflow: hidden; }
.xh-fund-spark .xh-spark { width: 76px; height: 24px; }
.xh-fund-card-meta { font-size: 10px; color: var(--dsw-alias-label-secondary); line-height: 1.55; min-height: 15px; }
.xh-fund-work { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 360px); gap: 12px; align-items: start; }
.xh-fund-panel { padding: 13px 14px; border-radius: 14px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-base) 22%, var(--dsw-alias-bg-layer-1)); min-width: 0; }
.xh-fund-about { display: flex; flex-direction: column; gap: 9px; }
.xh-fund-detail-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.xh-fund-eyebrow { font-size: 10px; font-weight: 600; letter-spacing: .08em; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
.xh-fund-title { margin: 2px 0 0; font-size: 16px; font-weight: 700; letter-spacing: .01em; line-height: 1.4; }
.xh-fund-tagline { margin-top: 3px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); line-height: 1.65; }
.xh-fund-quote { display: flex; align-items: baseline; gap: 7px; flex-wrap: wrap; flex: 0 0 auto; }
.xh-fund-quote strong { font-size: 23px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -.01em; line-height: 1.25; }
.xh-fund-quote > span { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.xh-fund-desc { margin: 0; font-size: 12px; line-height: 1.75; color: var(--dsw-alias-label-secondary); }
.xh-fund-members { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
.xh-fund-members-label { font-size: 10.5px; color: var(--dsw-alias-label-secondary); margin-right: 2px; }
.xh-fund-member { display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 6px; font-size: 10px; line-height: 1.55; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.xh-fund-meta { display: flex; flex-direction: column; gap: 3px; font-size: 10.5px; line-height: 1.75; color: var(--dsw-alias-label-secondary); }
.xh-fund-holding { padding: 9px 10px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
.xh-fund-holding-empty { font-size: 11px; line-height: 1.7; color: var(--dsw-alias-label-secondary); background: transparent; border-style: dashed; }
.xh-fund-holding-title { font-size: 11.5px; font-weight: 650; margin-bottom: 6px; }
.xh-fund-holding-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px 12px; }
.xh-fund-holding-grid > span { display: flex; flex-direction: column; gap: 1px; font-size: 10.5px; color: var(--dsw-alias-label-secondary); line-height: 1.55; min-width: 0; }
.xh-fund-holding-grid b { font-size: 12px; font-weight: 650; color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.xh-fund-trade .xh-trade-head { margin-bottom: 9px; }
.xh-fund-trade-title { margin: 0; font-size: 14px; font-weight: 650; line-height: 1.4; }
.xh-fund-cash-label { font-size: 10px; color: var(--dsw-alias-label-secondary); }
.xh-fund-limit { font-size: 10.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.xh-fund-trade .xh-seg { margin-bottom: 10px; }
.xh-fund-trade .xh-lots-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
.xh-fund-trade .xh-lots-top label { font-size: 11.5px; font-weight: 600; }
.xh-fund-trade .xh-lots-row { display: flex; align-items: center; gap: 7px; }
.xh-fund-trade .xh-lots-unit { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.xh-fund-trade .xh-quick-row { margin-top: 8px; }
.xh-fund-trade .xh-preview { margin-top: 9px; }
.xh-fund-trade .xh-trade-rule { margin-top: 9px; }
.xh-fund-trade .xh-trade-submit { margin-top: 10px; }
.xh-fund-hold-list { display: flex; flex-direction: column; gap: 7px; margin-top: 10px; }
.xh-fund-hold { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 11px 12px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-base) 24%, var(--dsw-alias-bg-layer-1)); }
.xh-fund-hold .xh-holding-main { flex: 1 1 260px; }
.xh-fund-hold .xh-holding-nums { flex: 1 1 100%; justify-content: flex-start; gap: 8px 18px; }
.xh-fund-review { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; }
.xh-fund-review-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 10px; border-radius: 9px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); }
.xh-fund-review-main { display: flex; flex-direction: column; gap: 1px; flex: 1 1 180px; min-width: 0; }
.xh-fund-review-name { font-size: 12.5px; font-weight: 650; line-height: 1.5; overflow-wrap: anywhere; }
.xh-fund-review-code { font-size: 10px; color: var(--dsw-alias-label-secondary); line-height: 1.55; }
.xh-fund-review-nav { display: flex; align-items: baseline; justify-content: flex-end; flex-wrap: wrap; gap: 4px 7px; margin-left: auto; font-size: 10.5px; color: var(--dsw-alias-label-secondary); line-height: 1.55; font-variant-numeric: tabular-nums; }
.xh-fund-review-nav b { font-size: 13px; font-weight: 650; color: var(--dsw-alias-label-primary); }
@media (max-width: 1080px) {
  .xh-fund-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .xh-fund-work { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 600px) {
  .xh-fund-grid { grid-template-columns: minmax(0, 1fr); }
  .xh-fund-holding-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .xh-fund-holding-grid > span:nth-child(4) { grid-column: 1 / -1; }
  .xh-fund-quote strong { font-size: 21px; }
}
@media (max-width: 760px) {
  .xh-workspace-switch { width: 100%; }
  .xh-workspace-btn { flex: 1 1 0; justify-content: center; padding: 8px 8px; font-size: 13px; }
  .xh-workspace-hint { display: none; }
  .xh-fund-workspace { padding: 15px 15px 17px; }
}
@media (max-width: 480px) {
  .xh-workspace-btn { gap: 5px; padding: 8px 4px; font-size: 12.5px; }
  .xh-workspace-count { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .xh-float { animation: none; }
  .xh-modal { animation: none; }
  .xh-progress-fill, .xh-major-fill, .xh-stock-progress-fill { transition: none; }
}
`

    // 样式必须真正挂到 React 树里才能生效。此前只定义了 CSS 字符串却没有渲染，
    // 结果是所有布局规则丢失（文字堆在左边、SVG 填充退回默认黑色）。
    function StyleTag() {
      return h('style', { 'data-xh-style': 'true' }, CSS)
    }

    /* ------------------------------------------------------------------ 小工具 */

    function cx() {
      const out = []
      for (let i = 0; i < arguments.length; i += 1) {
        const v = arguments[i]
        if (v) out.push(v)
      }
      return out.join(' ')
    }

    function round2(x) {
      return Math.round((Number(x) + Number.EPSILON) * 100) / 100
    }

    function fmtMoney(value) {
      const n = Number(value) || 0
      return '¥' + n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    }

    function fmtPrice(value) {
      return '¥' + (Number(value) || 0).toFixed(2)
    }

    function fmtPct(value, digits) {
      const n = Number(value) || 0
      const d = digits === undefined ? 2 : digits
      return (n > 0 ? '+' : '') + n.toFixed(d) + '%'
    }

    function fmtSignedMoney(value) {
      const n = Number(value) || 0
      return (n > 0 ? '+' : n < 0 ? '-' : '') + fmtMoney(Math.abs(n))
    }

    function fmtShares(shares) {
      return Math.round(Number(shares) || 0).toLocaleString('zh-CN')
    }

    function fmtLots(lots) {
      const n = Number(lots) || 0
      return Number.isInteger(n) ? String(n) : n.toFixed(2)
    }

    function toneClass(value) {
      const n = Number(value) || 0
      return n > 0.0001 ? 'up' : n < -0.0001 ? 'down' : 'flat'
    }

    function valuationInfo(gapPct) {
      const gap = Number(gapPct) || 0
      const abs = Math.abs(gap).toFixed(0)
      if (gap >= 18) {
        return { label: '偏贵', tone: 'hot', hint: '价格比公司合理价值高约 ' + abs + '%：乐观情绪较多，长期有回归压力。' }
      }
      if (gap <= -18) {
        return { label: '偏便宜', tone: 'cool', hint: '价格比公司合理价值低约 ' + abs + '%：悲观情绪较多，长期有修复动力。' }
      }
      return { label: '接近合理', tone: 'neutral', hint: '价格与公司合理价值相差约 ' + abs + '%：估值没有明显偏向。' }
    }

    function temperatureClass(value) {
      const t = Number(value) || 0
      if (t >= 75) return 'xh-temp-hot'
      if (t >= 58) return 'xh-temp-warm'
      if (t <= 25) return 'xh-temp-cold'
      if (t <= 42) return 'xh-temp-cool'
      return 'xh-temp-neutral'
    }

    /* ------------------------------------------------------------------ 图标 */

    function Svg({ size, children, viewBox }) {
      return h(
        'svg',
        {
          width: size || 18,
          height: size || 18,
          viewBox: viewBox || '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        children
      )
    }

    function LogoMark({ size }) {
      return h(
        Svg,
        { size: size || 22, viewBox: '0 0 24 24' },
        h('path', { d: 'M4 4v16h16' }),
        h('path', { d: 'M7.6 15.8v3.2M7.6 13.4h2.8v2.6H7.6z', strokeWidth: 1.5 }),
        h('path', { d: 'M12.6 10.4v5.2M12.6 12h2.8v3.2h-2.8z', strokeWidth: 1.5 }),
        h('path', { d: 'M15.6 13.5l3.6-4.1' }),
        h('path', {
          d: 'M19.5 3.2c.3 1.6.9 2.2 2.4 2.5-1.5.3-2.1.9-2.4 2.4-.3-1.5-.9-2.1-2.4-2.4 1.5-.3 2.1-.9 2.4-2.5Z',
          fill: 'currentColor',
          stroke: 'none',
        })
      )
    }

    function IconX({ size }) {
      return h(Svg, { size: size || 18 }, h('path', { d: 'M6 6l12 12M18 6L6 18' }))
    }
    function IconArrowRight({ size }) {
      return h(Svg, { size: size || 18 }, h('path', { d: 'M5 12h14M13 6l6 6-6 6' }))
    }
    function IconBook({ size }) {
      return h(
        Svg,
        { size: size || 18 },
        h('path', { d: 'M12 6.5C10.5 5.2 8.5 4.7 6 4.8v13c2.5-.1 4.5.4 6 1.7 1.5-1.3 3.5-1.8 6-1.7v-13c-2.5-.1-4.5.4-6 1.7Z' }),
        h('path', { d: 'M12 6.5v13' })
      )
    }
    function IconTrend({ size }) {
      return h(Svg, { size: size || 18 }, h('path', { d: 'M3 17l6-6 4 4 7-8' }), h('path', { d: 'M14 7h6v6' }))
    }
    function IconWallet({ size }) {
      return h(
        Svg,
        { size: size || 18 },
        h('path', { d: 'M4 7.5A2.5 2.5 0 0 1 6.5 5H18v14H6.5A2.5 2.5 0 0 1 4 16.5v-9Z' }),
        h('path', { d: 'M4 8h14' }),
        h('path', { d: 'M15.5 12.5h2.5' })
      )
    }
    function IconLayers({ size }) {
      return h(
        Svg,
        { size: size || 18 },
        h('path', { d: 'M12 3.2 3.4 7.8 12 12.4l8.6-4.6L12 3.2Z' }),
        h('path', { d: 'm3.4 12.2 8.6 4.6 8.6-4.6' }),
        h('path', { d: 'm3.4 16.4 8.6 4.5 8.6-4.5' })
      )
    }
    function IconList({ size }) {
      return h(
        Svg,
        { size: size || 18 },
        h('path', { d: 'M8 6h12M8 12h12M8 18h12' }),
        h('path', { d: 'M4 6h.01M4 12h.01M4 18h.01', strokeWidth: 2.4 })
      )
    }
    function IconTrophy({ size }) {
      return h(
        Svg,
        { size: size || 18 },
        h('path', { d: 'M8 4h8v5a4 4 0 0 1-8 0V4Z' }),
        h('path', { d: 'M8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3' }),
        h('path', { d: 'M12 13v4M8.5 20h7M10 17h4' })
      )
    }
    function IconLock({ size }) {
      return h(
        Svg,
        { size: size || 16 },
        h('rect', { x: 5, y: 10.5, width: 14, height: 9.5, rx: 2.2 }),
        h('path', { d: 'M8 10.5V8a4 4 0 0 1 8 0v2.5' })
      )
    }
    function IconInfo({ size }) {
      return h(Svg, { size: size || 18 }, h('circle', { cx: 12, cy: 12, r: 9 }), h('path', { d: 'M12 11v5M12 8h.01' }))
    }
    function IconCheck({ size }) {
      return h(Svg, { size: size || 16 }, h('path', { d: 'M5 12.5l4.2 4.2L19 6.8' }))
    }
    function IconSpark({ size }) {
      return h(
        Svg,
        { size: size || 18 },
        h('path', { d: 'M12 3.5c.8 4.6 2.2 6 6.8 6.8-4.6.8-6 2.2-6.8 6.8-.8-4.6-2.2-6-6.8-6.8 4.6-.8 6-2.2 6.8-6.8Z' }),
        h('path', { d: 'M19 16.2c.3 1.7.8 2.2 2.5 2.5-1.7.3-2.2.8-2.5 2.5-.3-1.7-.8-2.2-2.5-2.5 1.7-.3 2.2-.8 2.5-2.5Z', fill: 'currentColor', stroke: 'none' })
      )
    }
    function IconRefresh({ size }) {
      return h(Svg, { size: size || 16 }, h('path', { d: 'M20 11a8 8 0 0 0-14.5-4M4 4v4h4' }), h('path', { d: 'M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4' }))
    }
    function IconTarget({ size }) {
      return h(Svg, { size: size || 18 }, h('circle', { cx: 12, cy: 12, r: 8.5 }), h('circle', { cx: 12, cy: 12, r: 4.5 }), h('circle', { cx: 12, cy: 12, r: 1, fill: 'currentColor' }))
    }

    /* ------------------------------------------------------------------ 小组件 */

    function ChangeChip({ value }) {
      return h('span', { className: cx('xh-chip', toneClass(value)) }, fmtPct(value))
    }

    function Sparkline({ bars, trend }) {
      const closes = (bars || []).slice(-22).map((b) => b.close)
      if (closes.length < 2) return h('svg', { className: 'xh-spark', width: 58, height: 22, viewBox: '0 0 58 22', 'aria-hidden': 'true' })
      const lo = Math.min.apply(null, closes)
      const hi = Math.max.apply(null, closes)
      const span = hi - lo || 1
      const pts = closes.map((c, i) => {
        const x = 2 + (i / (closes.length - 1)) * 54
        const y = 20 - ((c - lo) / span) * 17
        return x.toFixed(1) + ',' + y.toFixed(1)
      })
      return h(
        'svg',
        { className: cx('xh-spark', Number(trend) >= 0 ? 'up' : 'down'), width: 58, height: 22, viewBox: '0 0 58 22', 'aria-hidden': 'true' },
        h('polyline', { points: pts.join(' '), fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' })
      )
    }

    function StarsArt() {
      // Decorative "star sea" hero illustration. Ink follows the active theme.
      return h(
        'svg',
        { className: 'xh-orbit-art', viewBox: '0 0 420 300', 'aria-hidden': 'true' },
        h(
          'defs',
          null,
          h('linearGradient', { id: 'xh-hero-area', x1: '0', y1: '0', x2: '0', y2: '1' },
            h('stop', { offset: '0', stopColor: 'var(--dsw-alias-brand-primary)', stopOpacity: '0.34' }),
            h('stop', { offset: '1', stopColor: 'var(--dsw-alias-brand-primary)', stopOpacity: '0' })
          ),
          h('linearGradient', { id: 'xh-hero-line', x1: '0', y1: '1', x2: '1', y2: '0' },
            h('stop', { offset: '0', stopColor: 'var(--dsw-alias-brand-primary)' }),
            h('stop', { offset: '0.62', stopColor: 'var(--dsw-alias-brand-primary)' }),
            h('stop', { offset: '1', stopColor: 'var(--dsw-alias-state-warn-primary)' })
          )
        ),
        h('circle', { cx: 60, cy: 55, r: 2.2, fill: 'var(--dsw-alias-brand-primary)', opacity: '0.7' }),
        h('circle', { cx: 350, cy: 42, r: 2.8, fill: 'var(--dsw-alias-state-warn-primary)', opacity: '0.85' }),
        h('circle', { cx: 382, cy: 118, r: 1.8, fill: 'var(--dsw-alias-brand-primary)', opacity: '0.65' }),
        h('circle', { cx: 38, cy: 156, r: 1.7, fill: 'var(--dsw-alias-brand-primary)', opacity: '0.5' }),
        h('circle', { cx: 308, cy: 70, r: 1.6, fill: 'var(--dsw-alias-label-primary)', opacity: '0.45' }),
        h('circle', { cx: 96, cy: 32, r: 1.4, fill: 'var(--dsw-alias-state-warn-primary)', opacity: '0.6' }),
        h('circle', { cx: 330, cy: 250, r: 2, fill: 'var(--dsw-alias-brand-primary)', opacity: '0.55' }),
        h('circle', { cx: 70, cy: 238, r: 1.8, fill: 'var(--dsw-alias-label-primary)', opacity: '0.35' }),
        h('path', { d: 'M46 142L80 128l34 11 28-24 30 10 24-26 32 8 20-31 30 7 20-27 32-5 20-19V262H46Z', fill: 'url(#xh-hero-area)' }),
        h('path', { d: 'M46 142L80 128l34 11 28-24 30 10 24-26 32 8 20-31 30 7 20-27 32-5 20-19', fill: 'none', stroke: 'url(#xh-hero-line)', strokeWidth: '2.6', strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M46 176L80 165l34 8 28-15 30 13 24-16 32 7 20-18 30 8 20-17 32-2 20-13', fill: 'none', stroke: 'var(--dsw-alias-label-secondary)', strokeWidth: '1.4', strokeLinecap: 'round', strokeLinejoin: 'round', strokeDasharray: '3 6', opacity: '0.7' }),
        h('g', { fill: 'var(--dsw-alias-state-error-primary)' },
          h('rect', { x: 198, y: 196, width: 10, height: 30, rx: 2 }),
          h('line', { x1: 203, y1: 186, x2: 203, y2: 196, stroke: 'var(--dsw-alias-state-error-primary)', strokeWidth: 1.4 }),
          h('line', { x1: 203, y1: 226, x2: 203, y2: 236, stroke: 'var(--dsw-alias-state-error-primary)', strokeWidth: 1.4 })
        ),
        h('g', { fill: 'var(--dsw-alias-state-success-primary)' },
          h('rect', { x: 240, y: 208, width: 10, height: 20, rx: 2 }),
          h('line', { x1: 245, y1: 199, x2: 245, y2: 208, stroke: 'var(--dsw-alias-state-success-primary)', strokeWidth: 1.4 }),
          h('line', { x1: 245, y1: 228, x2: 245, y2: 238, stroke: 'var(--dsw-alias-state-success-primary)', strokeWidth: 1.4 })
        ),
        h('circle', { cx: 354, cy: 60, r: 26, fill: 'none', stroke: 'var(--dsw-alias-state-warn-primary)', strokeWidth: '1', strokeDasharray: '2 5', opacity: '0.7' }),
        h('circle', { cx: 354, cy: 60, r: 5, fill: 'var(--dsw-alias-state-warn-primary)' }),
        h('path', { d: 'M354 28v9M354 83v9M322 60h9M377 60h9', stroke: 'var(--dsw-alias-state-warn-primary)', strokeWidth: '1.4', strokeLinecap: 'round', opacity: '0.75' })
      )
    }

    /* ------------------------------------------------------------------ 顶栏 */

    function TopBar({ view, busy, onAdvance, onOpenReport, onOpenGuide, onOpenReset, onFinish }) {
      const playing = view.status === 'playing'
      const busyAdvance = busy === 'advance'
      const infinite = Boolean(view.rules && view.rules.infinite)
      const finiteDays = Number.isFinite(view.totalDays) && view.totalDays > 0
      const pct = finiteDays ? Math.max(0, Math.min(100, (view.currentDay / view.totalDays) * 100)) : 100
      const reportDisabled = Boolean(busy)
      return h(
        'header',
        { className: 'xh-topbar' },
        h(
          'div',
          { className: 'xh-topbar-in' },
          h(
            'div',
            { className: 'xh-topbar-row' },
            h(
              'div',
              { className: 'xh-brand' },
              h('span', { className: 'xh-brand-mark' }, h(LogoMark, { size: 23 })),
              h(
                'div',
                { style: { minWidth: 0 } },
                h(
                  'div',
                  { className: 'xh-brand-name' },
                  '星海股市',
                  playing ? null : h('span', { className: 'xh-done-pill' }, h(IconCheck, { size: 12 }), '本局已结束')
                ),
                h('div', { className: 'xh-brand-sub' }, '一场有规律、也有你痕迹的模拟股市')
              )
            ),
            h(
              'div',
              { className: 'xh-top-actions' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'xh-btn xh-btn-sm xh-optional',
                  onClick: onOpenReport,
                  disabled: reportDisabled,
                  title: view.lastReport ? '查看本局最新日报、历次月报和成绩单；旧对局在下方“报告档案”' : '还没有收盘报告；打开“报告档案”查看旧对局报告',
                },
                h(IconList, { size: 14 }),
                '报告'
              ),
              h(
                'button',
                { type: 'button', className: 'xh-btn xh-btn-sm xh-optional', onClick: onOpenGuide },
                h(IconBook, { size: 14 }),
                '新手指南'
              ),
              h(
                'button',
                { type: 'button', className: 'xh-btn xh-btn-sm xh-optional', onClick: onOpenReset, disabled: busy === 'new' },
                h(IconRefresh, { size: 13 }),
                '重新开始'
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'xh-btn xh-btn-sm xh-btn-primary',
                  onClick: onAdvance,
                  disabled: Boolean(busy) || !playing,
                  title: playing ? '按今天的收盘价结算，读日报，然后进入下一个交易日' : '本局已经结束',
                },
                busyAdvance ? h('span', { className: 'xh-spinner', style: { width: 13, height: 13, borderWidth: 1.5 } }) : h(IconTrend, { size: 14 }),
                busyAdvance ? '正在收盘…' : playing ? '收盘结算第 ' + view.activeDay + ' 日' : '本局已结束'
              ),
              playing && infinite
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'xh-btn xh-btn-sm xh-btn-quiet xh-finish-btn',
                      onClick: onFinish,
                      disabled: Boolean(busy),
                      title: '按当前最新价立即结算成绩单并归档；结束后不能再交易',
                    },
                    '结束游戏'
                  )
                : null
            )
          ),
          h(
            'div',
            { className: 'xh-progress-row' },
            h('span', { className: 'xh-month-badge' }, infinite ? '第 ' + view.month + ' 月 · ' + view.monthTitle : '第 ' + view.month + ' / ' + view.totalMonths + ' 月 · ' + view.monthTitle),
            finiteDays
              ? h(
                  'div',
                  { className: 'xh-progress-track', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': view.totalDays, 'aria-valuenow': view.currentDay, 'aria-label': '本局交易日进度' },
                  h('div', { className: 'xh-progress-fill', style: { width: pct + '%' } })
                )
              : h('div', { className: 'xh-progress-track xh-progress-track-infinite', 'aria-hidden': 'true' }, h('div', { className: 'xh-progress-fill', style: { width: '100%' } })),
            h('span', { className: 'xh-progress-text' }, infinite ? '无限模式 · 已进行第 ' + view.currentDay + ' 个交易日' : '第 ' + view.currentDay + ' / ' + view.totalDays + ' 个交易日')
          )
        )
      )
    }

    /* ------------------------------------------------------------------ 股票 / 基金 工作台切换 */

    function WorkspaceSwitch({ workspace, onChange, stockCount, fundCount }) {
      const options = [
        { id: 'stocks', label: '股票交易', count: stockCount + ' 只', icon: IconTrend },
        { id: 'funds', label: '基金 · 组合', count: fundCount + ' 只', icon: IconLayers },
      ]
      return h(
        'div',
        { className: 'xh-workspace-bar' },
        h(
          'div',
          { className: 'xh-workspace-switch', role: 'tablist', 'aria-label': '切换股票或基金工作台' },
          options.map((o) =>
            h(
              'button',
              {
                key: o.id,
                type: 'button',
                role: 'tab',
                'data-workspace': o.id,
                'aria-selected': workspace === o.id,
                className: cx('xh-workspace-btn', workspace === o.id && 'is-active'),
                onClick: () => onChange(o.id),
              },
              h(o.icon, { size: 15 }),
              o.label,
              h('span', { className: 'xh-workspace-count' }, o.count)
            )
          )
        ),
        h('span', { className: 'xh-workspace-hint' }, workspace === 'funds' ? '一篮子股票 · 按参考净值申赎 · 不冲击股价' : '看 K 线、下单买卖；也可以切换到基金，让一篮子股票替你分散')
      )
    }

    /* ------------------------------------------------------------------ KPI 行 */

    function StatCards({ view }) {
      const val = valuationInfo(0)
      const tempCls = temperatureClass(view.temperature)
      return h(
        'section',
        { className: 'xh-stats', 'aria-label': '账户与市场概览' },
        h(
          'div',
          { className: 'xh-stat xh-stat-hero' },
          h('div', { className: 'xh-stat-label' }, h(IconWallet, { size: 13 }), '总资产'),
          h('div', { className: 'xh-stat-value' }, fmtMoney(view.totalAssets)),
          h(
            'div',
            { className: 'xh-stat-sub' },
            h('span', { className: toneClass(view.totalReturnPct), style: { fontWeight: 650 } }, '累计 ' + fmtPct(view.totalReturnPct)),
            h('span', null, '·'),
            h('span', null, '相对指数 ' + fmtPct(view.excessReturnPct)),
            h('span', null, '·', ' 初始 ' + fmtMoney(view.initialCash))
          )
        ),
        h(
          'div',
          { className: 'xh-stat' },
          h('div', { className: 'xh-stat-label' }, '可用现金'),
          h('div', { className: 'xh-stat-value' }, fmtMoney(view.cash)),
          h(
            'div',
            { className: 'xh-stat-sub' },
            h('span', null, '持仓市值 ' + fmtMoney(view.holdingsValue)),
            view.fundValue > 0.005 ? h('span', null, '· 基金市值 ' + fmtMoney(view.fundValue)) : null,
            view.debt > 0 ? h('span', null, '· 融资负债 ' + fmtMoney(view.debt)) : null,
            view.shortCollateral > 0 ? h('span', null, '· 空头担保 ' + fmtMoney(view.shortCollateral)) : null,
            view.interestAccrued > 0 ? h('span', null, '· 累计利息 ' + fmtMoney(view.interestAccrued)) : null,
            view.dividendsReceived > 0 ? h('span', null, '· 已收分红 ' + fmtMoney(view.dividendsReceived)) : null
          )
        ),
        h(
          'div',
          { className: 'xh-stat' },
          h('div', { className: 'xh-stat-label' }, '星海综合指数', h('span', { className: 'xh-tag', style: { fontSize: 9.5, padding: '0 5px' } }, '你的基准线')),
          h('div', { className: 'xh-stat-value' }, view.index.value.toFixed(2), h(ChangeChip, { value: view.index.changePct })),
          h(
            'div',
            { className: 'xh-stat-sub' },
            h('span', null, '今日 ' + fmtPct(view.index.changePct)),
            h('span', null, '·'),
            h('span', null, '本局累计 ' + fmtPct(view.index.totalReturnPct))
          )
        ),
        h(
          'div',
          { className: 'xh-stat' },
          h('div', { className: 'xh-stat-label' }, '市场温度'),
          h(
            'div',
            { className: 'xh-stat-value' },
            h('span', { className: cx('xh-temp', tempCls) }, String(Math.round(view.temperature)) + '°'),
            h('span', { style: { fontSize: 16, fontWeight: 650 } }, view.temperatureLabel),
            h(IconInfo, { size: 14, className: 'xh-muted', style: { alignSelf: 'center' } })
          ),
          h(
            'div',
            { className: 'xh-stat-sub' },
            h('span', null, '越热代表情绪越乐观；情绪有惯性，也会回归。')
          ),
          h(
            'div',
            { className: 'xh-temp-meter', 'aria-hidden': 'true' },
            h('div', { className: 'xh-temp-dot', style: { left: Math.max(2, Math.min(98, view.temperature)) + '%' } })
          )
        )
      )
    }

    /* ------------------------------------------------------------------ 行情列表 */

    function StockGrid({ view, selectedCode, onSelect, playing }) {
      return h(
        'div',
        { className: 'xh-stock-grid', role: 'list', 'aria-label': '九只股票行情，点选一只查看' },
        view.stocks.map((s) => {
          const val = valuationInfo(s.valuationGapPct)
          const active = s.code === selectedCode
          return h(
            'button',
            {
              key: s.code,
              type: 'button',
              role: 'listitem',
              className: cx('xh-stock-tile', active && 'is-selected'),
              'aria-pressed': active,
              onClick: () => onSelect(s.code),
              title: s.name + '（' + s.code + '）· 点击查看 K 线与公司小档案',
            },
            h(
              'div',
              { className: 'xh-stock-tile-top' },
              h('span', { className: 'xh-stock-name' }, s.name),
              h('span', { className: 'xh-tag' }, s.industryName)
            ),
            h(
              'div',
              { className: 'xh-stock-tile-mid' },
              h('span', { className: 'xh-stock-price' }, fmtPrice(s.price)),
              h(ChangeChip, { value: s.changePct })
            ),
            h(
              'div',
              { className: 'xh-stock-tile-bot' },
              h(Sparkline, { bars: s.bars, trend: s.changePct }),
              h('span', { className: cx('xh-val', 'val-' + val.tone), title: val.hint }, val.label),
              s.shares > 0 ? h('span', { className: 'xh-held-flag' }, '持 ' + fmtLots(s.shares / 100) + ' 手') : null,
              s.shortShares > 0 ? h('span', { className: 'xh-held-flag xh-short-flag', title: '做空 ' + fmtLots(s.shortShares / 100) + ' 手（未平仓）' }, '做空 ' + fmtLots(s.shortShares / 100) + ' 手') : null
            )
          )
        })
      )
    }

    /* ------------------------------------------------------------------ K 线图 */

    const CHART_W = 720
    const CHART_H = 330
    const RANGES = [
      { value: 20, label: '20 日' },
      { value: 45, label: '45 日' },
      { value: 0, label: '全部' },
    ]

    function StockDetail({ view, stock, playing, activeDay }) {
      const [range, setRange] = useState(45)
      const baseBars = stock.bars || []
      const hasLive = Boolean(playing && activeDay && (!baseBars.length || activeDay > baseBars[baseBars.length - 1].day))
      const allBars = useMemo(() => {
        const list = baseBars.slice()
        if (hasLive) {
          list.push({
            day: activeDay,
            open: stock.open,
            high: Math.max(stock.high, stock.price),
            low: Math.min(stock.low, stock.price),
            close: stock.price,
            volume: stock.volume || 0,
          })
        }
        return list
      }, [baseBars, hasLive, activeDay, stock.open, stock.high, stock.low, stock.price, stock.volume])
      const display = useMemo(() => (range === 0 ? allBars : allBars.slice(-range)), [allBars, range])
      const ma = useMemo(() => {
        const ma5 = {}
        const ma10 = {}
        let sum5 = 0
        let sum10 = 0
        for (let i = 0; i < allBars.length; i += 1) {
          sum5 += allBars[i].close
          sum10 += allBars[i].close
          if (i >= 5) sum5 -= allBars[i - 5].close
          if (i >= 10) sum10 -= allBars[i - 10].close
          if (i >= 4) ma5[allBars[i].day] = sum5 / 5
          if (i >= 9) ma10[allBars[i].day] = sum10 / 10
        }
        return { ma5, ma10 }
      }, [allBars])

      const val = valuationInfo(stock.valuationGapPct)
      const chgAmt = round2(stock.price - stock.prevClose)
      const chgTone = toneClass(chgAmt)
      const quote = h(
        'div',
        { className: 'xh-quote-head' },
        h(
          'div',
          { className: 'xh-quote-title' },
          h(
            'div',
            { className: 'xh-quote-title-row' },
            h('h2', { className: 'xh-quote-name' }, stock.name, h('span', { className: 'xh-quote-code' }, stock.code)),
            h('span', { className: 'xh-tag' }, stock.industryName),
            h('span', { className: 'xh-tag xh-tag-brand', title: val.hint }, val.label)
          ),
          h(
            'div',
            { className: 'xh-quote-line' },
            h('span', { className: cx('xh-quote-price', chgTone) }, fmtPrice(stock.price)),
            h('span', { className: cx('xh-quote-change', chgTone) }, fmtSignedMoney(chgAmt) + '  ' + fmtPct(stock.changePct)),
            h('span', { className: 'xh-quote-asof' }, playing ? '盘中参考价 · 收盘后结算' : '收盘价')
          )
        ),
        h(
          'div',
          { className: 'xh-range-wrap', role: 'group', 'aria-label': 'K 线显示范围' },
          RANGES.map((r) =>
            h(
              'button',
              {
                key: r.value,
                type: 'button',
                className: cx('xh-range-btn', range === r.value && 'is-active'),
                'aria-pressed': range === r.value,
                onClick: () => setRange(r.value),
              },
              r.label
            )
          )
        )
      )
      const ohlc = h(
        'div',
        { className: 'xh-quote-ohlc', 'aria-label': '今日价格摘要' },
        [
          ['今开', stock.open],
          ['最高', stock.high],
          ['最低', stock.low],
          ['昨收', stock.prevClose],
        ].map((pair) =>
          h('div', { key: pair[0], className: 'xh-quote-stat' }, h('span', null, pair[0]), h('b', null, fmtPrice(pair[1])))
        )
      )
      const tail = h(
        React.Fragment,
        null,
        h(ExplainBlock, { view, stock }),
        h(CompanyFacts, { stock })
      )

      if (!display.length) {
        return h(
          'section',
          { className: 'xh-card xh-chart-card', 'aria-label': stock.name + ' 行情与归因' },
          quote,
          ohlc,
          h('div', { className: 'xh-empty' }, '还没有行情数据。'),
          tail
        )
      }

      const L = 46
      const R = 14
      const T = 16
      const PRICE_BOTTOM = 220
      const VOL_TOP = 242
      const VOL_BOTTOM = 296
      const AXIS_Y = 314
      const n = display.length
      const innerW = CHART_W - L - R
      const step = innerW / n
      const cw = Math.max(2.2, Math.min(10, step * 0.58))
      const xAt = (i) => L + (i + 0.5) * step

      let lo = Infinity
      let hi = -Infinity
      let maxVol = 1
      for (let i = 0; i < n; i += 1) {
        const b = display[i]
        if (b.low < lo) lo = b.low
        if (b.high > hi) hi = b.high
        if (b.volume > maxVol) maxVol = b.volume
        const m5 = ma.ma5[b.day]
        const m10 = ma.ma10[b.day]
        if (m5 !== undefined) {
          if (m5 < lo) lo = m5
          if (m5 > hi) hi = m5
        }
        if (m10 !== undefined) {
          if (m10 < lo) lo = m10
          if (m10 > hi) hi = m10
        }
      }
      const span = hi - lo || Math.max(1, hi * 0.1)
      const yMax = hi + span * 0.1
      const yMin = Math.max(0.01, lo - span * 0.1)
      const yPrice = (p) => T + ((yMax - p) / (yMax - yMin)) * (PRICE_BOTTOM - T)
      const yVol = (v) => VOL_BOTTOM - (v / maxVol) * (VOL_BOTTOM - VOL_TOP)

      const gridVals = []
      for (let k = 0; k <= 4; k += 1) gridVals.push(yMax - ((yMax - yMin) * k) / 4)

      const tickIdx = []
      const rawTicks = [0, Math.round((n - 1) / 4), Math.round((n - 1) / 2), Math.round((3 * (n - 1)) / 4), n - 1]
      for (let i = 0; i < rawTicks.length; i += 1) {
        if (tickIdx.indexOf(rawTicks[i]) === -1) tickIdx.push(rawTicks[i])
      }

      const pointsFor = (map) => {
        const pts = []
        for (let i = 0; i < n; i += 1) {
          const value = map[display[i].day]
          if (value !== undefined) pts.push(xAt(i).toFixed(1) + ',' + yPrice(value).toFixed(1))
        }
        return pts
      }
      const ma5Points = pointsFor(ma.ma5)
      const ma10Points = pointsFor(ma.ma10)
      const showPre = display[0].day <= 0

      const gridNodes = gridVals.map((v, i) =>
        h(
          React.Fragment,
          { key: 'g' + i },
          h('line', { x1: L, x2: CHART_W - R, y1: yPrice(v), y2: yPrice(v), className: 'xh-grid-line' }),
          h('text', { x: L - 6, y: yPrice(v) + 3.5, textAnchor: 'end', className: 'xh-axis-text' }, '¥' + v.toFixed(2))
        )
      )
      const axisNode = h('line', { x1: L, x2: CHART_W - R, y1: AXIS_Y - 20, y2: AXIS_Y - 20, className: 'xh-axis-line', opacity: '0.55' })
      const xNodes = tickIdx.map((i) => {
        const b = display[i]
        let label = ''
        if (b.day <= 0) label = i === 0 ? '盘前' : ''
        else label = '第 ' + b.day + ' 日'
        if (!label) return null
        let anchor = 'middle'
        if (i === 0) anchor = 'start'
        else if (i === n - 1) anchor = 'end'
        return h('text', { key: 'x' + i, x: Math.max(L, Math.min(CHART_W - R, xAt(i))), y: AXIS_Y, textAnchor: anchor, className: 'xh-axis-text' }, label)
      })
      const candleNodes = display.map((b, i) => {
        const x = xAt(i)
        const up = b.close > b.open
        const down = b.close < b.open
        const cls = up ? 'up' : down ? 'down' : 'flat'
        const yo = yPrice(b.open)
        const yc = yPrice(b.close)
        const top = Math.min(yo, yc)
        const bodyH = Math.max(1.2, Math.abs(yo - yc))
        const volTop = b.volume > 0 ? yVol(b.volume) : VOL_BOTTOM
        const volH = b.volume > 0 ? Math.max(1, VOL_BOTTOM - volTop) : 0
        return h(
          'g',
          { key: b.day, className: cx('xh-candle', cls) },
          h('line', { x1: x, x2: x, y1: yPrice(b.high), y2: yPrice(b.low), stroke: 'currentColor', strokeWidth: 1.05, opacity: 0.85 }),
          h('rect', { x: x - cw / 2, y: top, width: cw, height: bodyH, rx: cw > 5 ? 1 : 0, fill: cls === 'flat' ? 'none' : 'currentColor', stroke: 'currentColor', strokeWidth: 0.8 }),
          volH > 0 ? h('rect', { x: x - cw / 2, y: volTop, width: cw, height: volH, rx: cw > 5 ? 1 : 0, fill: 'currentColor', opacity: 0.42 }) : null
        )
      })
      const ma5Node = ma5Points.length > 1 ? h('polyline', { points: ma5Points.join(' '), className: 'xh-ma-line' }) : null
      const ma10Node = ma10Points.length > 1 ? h('polyline', { points: ma10Points.join(' '), className: 'xh-ma-line ma10' }) : null

      return h(
        'section',
        { className: 'xh-card xh-chart-card', 'aria-label': stock.name + ' 行情与归因' },
        quote,
        ohlc,
        h(
          'div',
          { className: 'xh-chart-wrap' },
          h(
            'svg',
            {
              className: 'xh-chart-svg',
              viewBox: '0 0 ' + CHART_W + ' ' + CHART_H,
              role: 'img',
              'aria-label': stock.name + ' K 线图，画面内 ' + n + ' 根日 K（' + (hasLive ? '含今天盘中' : showPre ? '含盘前建仓历史' : '截至最近收盘') + '），红涨绿跌，含 5 日均线、10 日均线与成交量',
            },
            gridNodes,
            axisNode,
            xNodes,
            candleNodes,
            ma5Node,
            ma10Node
          )
        ),
        h(
          'div',
          { className: 'xh-chart-legend' },
          h('span', { className: 'xh-legend-item' }, h('span', { className: 'xh-legend-swatch up' }), '上涨'),
          h('span', { className: 'xh-legend-item' }, h('span', { className: 'xh-legend-swatch down' }), '下跌'),
          h('span', { className: 'xh-legend-item' }, h('span', { className: 'xh-legend-swatch ma' }), 'MA5 5 日均线'),
          h('span', { className: 'xh-legend-item' }, h('span', { className: 'xh-legend-swatch ma10' }), 'MA10 10 日均线'),
          h('span', { className: 'xh-legend-item' }, h('span', { style: { width: 8, height: 8, borderRadius: 2, background: 'var(--dsw-alias-label-secondary)', opacity: .5, display: 'inline-block' } }), '成交量'),
          showPre ? h('span', { className: 'xh-legend-item' }, '· 盘前为开局前的建仓历史') : null
        ),
        tail
      )
    }

    /* ------------------------------------------------------------------ 涨跌归因 + 公司档案 */

    function ExplainBlock({ view, stock }) {
      const report = view.lastReport
      const data = report && report.stocks ? report.stocks[stock.code] : null
      if (!data) {
        return h(
          'div',
          { className: 'xh-explain' },
          h('div', { className: 'xh-explain-head' }, h('div', { className: 'xh-explain-title' }, h(IconSpark, { size: 14 }), '涨跌归因'), h('span', { className: 'xh-explain-when' }, '收盘后揭晓')),
          h('p', { className: 'xh-explain-empty' }, '收盘后，这里会拆解 ' + stock.name + ' 今天为什么涨、为什么跌：多少来自参考价值（估值锚）、行业、情绪、趋势，多少来自你自己的单子。')
        )
      }
      const rising = data.changePct >= 0
      const drivers = (data.drivers || [])
        .filter((d) => Math.abs(d.pct) >= 0.05)
        .sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))
      const shown = drivers.length ? drivers.slice(0, 6) : (data.drivers || []).slice().sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, 4)
      const player = (data.drivers || []).find((d) => d.key === 'player')
      return h(
        'div',
        { className: 'xh-explain' },
        h(
          'div',
          { className: 'xh-explain-head' },
          h('div', { className: 'xh-explain-title' }, h(IconSpark, { size: 14 }), '第 ' + report.day + ' 日 · 它为什么' + (rising ? '涨' : '跌') + '？'),
          h('span', { className: 'xh-explain-when' }, '涨跌幅 ' + fmtPct(data.changePct) + (data.dividendPerShare > 0 ? ' · 含分红总回报 ' + fmtPct(data.totalReturnPct) : ''))
        ),
        h('p', { className: 'xh-explain-text' }, data.reason || '这一天没有特别突出的单一原因。'),
        shown.length
          ? h(
              'div',
              { className: 'xh-driver-tags' },
              shown.map((d) => h('span', { key: d.key, className: cx('xh-driver', toneClass(d.pct)) }, d.label + ' ' + fmtPct(d.pct)))
            )
          : null,
        player && Math.abs(player.pct) >= 0.05
          ? h('p', { className: 'xh-driver-note' }, '“你的交易冲击”是这笔单子把股价推离原价位的那部分；它已经包含在今日涨跌幅里，不是额外赠送的收益。')
          : null,
        h('p', { className: 'xh-driver-note' }, '每一项是各类力量对当日涨跌幅的估算贡献，合计约等于涨跌幅；利好不等于一定上涨，利空也不等于一定下跌。')
      )
    }

    function CompanyFacts({ stock }) {
      const val = valuationInfo(stock.valuationGapPct)
      const gap = Number(stock.valuationGapPct) || 0
      const d1 = Number(stock.dividends && stock.dividends[0]) || 0
      const d2 = Number(stock.dividends && stock.dividends[1]) || 0
      return h(
        'div',
        { className: 'xh-company' },
        h('div', { className: 'xh-company-row' }, h('b', null, '公司业务'), h('span', null, stock.business || '')),
        h(
          'div',
          { className: 'xh-company-row' },
          h('b', null, '估值温度'),
          h('span', null, '当前价格比公司合理价值' + (gap >= 0 ? '高' : '低') + '约 ' + Math.abs(gap).toFixed(1) + '%（' + val.label + '）。' + val.hint + ' 合理价值是根据公司长期赚钱能力估算的“锚”，不是精确答案。')
        ),
        h(
          'div',
          { className: 'xh-company-row' },
          h('b', null, '分红计划'),
          h('span', null, (stock.dividendNote || '') + ' 第 60 天每股 ¥' + d1.toFixed(2) + '，第 120 天每股 ¥' + d2.toFixed(2) + '（收盘后发放，股价会相应除息）。')
        ),
        h(
          'div',
          { className: 'xh-company-row' },
          h('b', null, '流通盘'),
          h('span', null, fmtShares(stock.floatLots) + ' 手（1 手 = 100 股）· 你目前持有流通盘的 ' + Number(stock.ownershipPct || 0).toFixed(2) + '% · 持股达到 70% 会获得“大股东”标记（长期彩蛋目标，本局通常达不到）')
        )
      )
    }

    /* ------------------------------------------------------------------ 接口 */

    function errorMessageOf(payload, fallback) {
      if (payload && payload.error && typeof payload.error.message === 'string' && payload.error.message) return payload.error.message
      return fallback
    }

    async function apiRequest(path, options) {
      const opts = options || {}
      const init = { method: opts.method || 'GET', credentials: 'same-origin', cache: 'no-store', headers: {} }
      if (opts.body !== undefined) {
        init.headers['content-type'] = 'application/json'
        init.body = JSON.stringify(opts.body)
      }
      let response
      try {
        response = await fetch(API + path, init)
      } catch (error) {
        const err = new Error('连接不到本机插件服务。请确认 DSH 仍在运行，然后重试；如果刚更新过插件，请刷新页面。')
        err.code = 'network'
        err.status = 0
        throw err
      }
      let payload = null
      try {
        payload = await response.json()
      } catch (error) {
        payload = null
      }
      if (!response.ok || !payload || payload.ok !== true) {
        const fallback = response.status === 404
          ? '插件接口没有注册成功。请在插件管理里重新启用“星海股市”，然后刷新页面。'
          : '操作没有成功，请稍后再试。'
        const err = new Error(errorMessageOf(payload, fallback))
        err.code = payload && payload.error && payload.error.code ? payload.error.code : 'http'
        err.status = response.status
        throw err
      }
      return payload
    }

    /* ------------------------------------------------------------------ 下单预估（镜像 engine.planTrade） */

    function feeRateOf(view) {
      const pct = view && view.trading ? Number(view.trading.feeRatePct) : 0.1
      return (Number.isFinite(pct) ? pct : 0.1) / 100
    }

    // 返回 { error } 或与 engine.planTrade 相同的成交预估字段（含做空、买回还券、杠杆）。
    function calcOrder(stock, action, lots, view, leverage) {
      if (!Number.isInteger(lots) || lots < 1) return { error: '请输入整数手数，至少 1 手（100 股）。' }
      if (lots > 50000) return { error: '单笔最多 50000 手，请分几笔下单。' }
      const act = ['buy', 'sell', 'short', 'cover'].indexOf(action) >= 0 ? action : 'buy'
      const rules = view && view.rules ? view.rules : {}
      if ((act === 'short' || act === 'cover') && !rules.short) {
        return { error: '这一局没有启用做空。想试试的话，可以在“重新开始”时勾选“启用做空”。' }
      }
      let lev = 1
      if (act === 'buy') {
        const raw = leverage === undefined || leverage === null ? 1 : Number(leverage)
        if (!Number.isInteger(raw) || (raw !== 1 && raw !== 2 && raw !== 3 && raw !== 5)) {
          return { error: '可以选择的杠杆倍数是 2×、3×、5×（或者不使用杠杆）。' }
        }
        if (raw > 1) {
          if (!rules.leverage) return { error: '这一局没有启用杠杆。想使用杠杆的话，可以在“重新开始”时勾选“启用杠杆”。' }
          lev = raw
        }
      }
      const buyerSide = act === 'buy' || act === 'cover'
      const priceBefore = stock.price
      const floatShares = stock.floatShares
      const requestedShares = lots * 100
      const holdingShares = Number(stock.shares) || 0
      const todayBought = Number(stock.todayBought) || 0
      const shortShares = Number(stock.shortShares) || 0
      const shortToday = Number(stock.shortToday) || 0
      let fillShares = 0
      let partial = false
      let fillReason = null

      if (act === 'buy' && shortShares > 0) {
        return { error: '你正在做空 ' + stock.name + '，需要先买回还券，才能再买入做多。' }
      }
      if (act === 'sell' && shortShares > 0) {
        return { error: '你正在做空 ' + stock.name + '，不能直接卖出；请用“买回还券”平掉空头。' }
      }
      if (act === 'short' && holdingShares > 0) {
        return { error: '你持有 ' + stock.name + ' 的多头仓位，需要先卖出平仓，才能做空。' }
      }

      if (act === 'buy') {
        const availableFloat = Math.max(0, floatShares - holdingShares)
        if (availableFloat < 100) return { error: '流通盘已经全部在你手里，没有更多股票可以买了。' }
        if (priceBefore >= stock.limitUp - 0.0001) {
          return { error: stock.name + ' 已经涨停，卖盘很少，这笔买单暂时无法成交。可以等下一个交易日再试。' }
        }
        const capImpact = Math.max(0, stock.limitUp / priceBefore - 1)
        const byLimit = Math.floor((capImpact * floatShares) / stock.impact / 100) * 100
        const maxFillShares = Math.max(0, Math.min(availableFloat, byLimit))
        fillShares = Math.min(requestedShares, maxFillShares)
        if (fillShares < 100) {
          return { error: stock.name + ' 已经贴近涨停，再买一手就会把价格推到涨停板之外，暂时无法成交。' }
        }
        partial = fillShares < requestedShares
        if (partial) fillReason = '涨停附近卖盘不足，只成交了一部分，未成交部分已自动撤销。'
      } else if (act === 'sell') {
        const sellable = Math.max(0, holdingShares - todayBought)
        if (sellable < 100) {
          if (todayBought > 0 && holdingShares > 0) {
            return { error: '今天买入的 ' + Math.floor(todayBought / 100) + ' 手要明天才能卖（T+1 规则）。当前没有可卖出的老股。' }
          }
          return { error: '你没有持有 ' + stock.name + '，没有股票可以卖。' }
        }
        if (requestedShares > sellable) {
          return { error: '按 T+1 规则，你现在最多可卖 ' + Math.floor(sellable / 100) + ' 手' + (todayBought > 0 ? '（今天买入的 ' + Math.floor(todayBought / 100) + ' 手明天才能卖）' : '') + '。' }
        }
        if (priceBefore <= stock.limitDown + 0.0001) {
          return { error: stock.name + ' 已经跌停，买盘很少，这笔卖单暂时无法成交。可以等下一个交易日再试。' }
        }
        const capImpact = Math.max(0, 1 - stock.limitDown / priceBefore)
        const byLimit = Math.floor((capImpact * floatShares) / stock.impact / 100) * 100
        fillShares = Math.min(requestedShares, Math.max(0, byLimit))
        if (fillShares < 100) {
          return { error: stock.name + ' 已经贴近跌停，再卖一手就会把价格砸到跌停板之外，暂时无法成交。' }
        }
        partial = fillShares < requestedShares
        if (partial) fillReason = '跌停附近买盘不足，只成交了一部分，未成交部分已自动撤销。'
      } else if (act === 'short') {
        if (priceBefore <= stock.limitDown + 0.0001) {
          return { error: stock.name + ' 已经跌停，买盘很少，这笔做空卖单暂时无法成交。可以等下一个交易日再试。' }
        }
        const capImpact = Math.max(0, 1 - stock.limitDown / priceBefore)
        const byLimit = Math.floor((capImpact * floatShares) / stock.impact / 100) * 100
        fillShares = Math.min(requestedShares, Math.max(0, byLimit))
        if (fillShares < 100) {
          return { error: stock.name + ' 已经贴近跌停，再做空一手就会把价格砸到跌停板之外，暂时无法成交。' }
        }
        partial = fillShares < requestedShares
        if (partial) fillReason = '跌停附近买盘不足，只成交了一部分，未成交部分已自动撤销。'
      } else {
        const coverable = Math.max(0, shortShares - shortToday)
        if (coverable < 100) {
          if (shortShares > 0 && shortToday > 0) {
            return { error: '今天开空的 ' + Math.floor(shortToday / 100) + ' 手要明天才能买回还券（T+1 规则）。当前没有可平的空头。' }
          }
          return { error: '你没有做空 ' + stock.name + '，不需要买回还券。' }
        }
        if (requestedShares > coverable) {
          return { error: '按 T+1 规则，你现在最多可买回 ' + Math.floor(coverable / 100) + ' 手' + (shortToday > 0 ? '（今天开空的 ' + Math.floor(shortToday / 100) + ' 手要明天才能买回）' : '') + '。' }
        }
        if (priceBefore >= stock.limitUp - 0.0001) {
          return { error: stock.name + ' 已经涨停，卖盘很少，这笔买回还券单暂时无法成交。可以等下一个交易日再试。' }
        }
        const capImpact = Math.max(0, stock.limitUp / priceBefore - 1)
        const byLimit = Math.floor((capImpact * floatShares) / stock.impact / 100) * 100
        fillShares = Math.min(requestedShares, Math.max(0, byLimit))
        if (fillShares < 100) {
          return { error: stock.name + ' 已经贴近涨停，再买回一手就会把价格推到涨停板之外，暂时无法成交。' }
        }
        partial = fillShares < requestedShares
        if (partial) fillReason = '涨停附近卖盘不足，只成交了一部分，未成交部分已自动撤销。'
      }

      const feeRate = feeRateOf(view)
      const actualImpact = (stock.impact * fillShares) / floatShares
      const avgPrice = round2(buyerSide ? priceBefore * (1 + actualImpact / 2) : priceBefore * (1 - actualImpact / 2))
      const gross = round2(avgPrice * fillShares)
      const fee = round2(gross * feeRate)
      let priceAfter = round2(buyerSide ? priceBefore * (1 + actualImpact) : priceBefore * (1 - actualImpact))
      priceAfter = buyerSide ? Math.min(stock.limitUp, priceAfter) : Math.max(stock.limitDown, priceAfter)
      const impactPct = (priceAfter / priceBefore - 1) * 100
      const avgSlippagePct = (avgPrice / priceBefore - 1) * 100
      const cashBefore = Number(view.cash) || 0

      let total = 0
      let marginRequired = 0
      let loanAmount = 0
      let debtRepaid = 0
      let collateralReleased = 0
      let marginReleased = 0
      let realizedPnl = null
      let cashAfter = cashBefore

      if (act === 'buy') {
        total = round2(gross + fee)
        marginRequired = lev > 1 ? round2(total / lev) : total
        loanAmount = round2(total - marginRequired)
        cashAfter = round2(cashBefore - marginRequired)
        if (marginRequired > cashBefore + 0.0001) {
          const needed = round2(marginRequired - cashBefore)
          if (lev > 1) {
            return { error: '可用现金 ' + fmtMoney(cashBefore) + ' 不够支付这笔 ' + (fillShares / 100) + ' 手买单的自有保证金（' + lev + '× 杠杆约需 ' + fmtMoney(marginRequired) + '，其中含手续费 ' + fmtMoney(fee) + '，还差 ' + fmtMoney(needed) + '）。可以减少手数或降低杠杆再试。' }
          }
          return { error: '可用现金 ' + fmtMoney(cashBefore) + ' 不够支付这笔 ' + Math.floor(fillShares / 100) + ' 手买单（含手续费约需 ' + fmtMoney(total) + '，还差 ' + fmtMoney(needed) + '）。可以减少手数再试。' }
        }
      } else if (act === 'sell') {
        total = round2(gross - fee)
        const ratio = holdingShares > 0 ? fillShares / holdingShares : 0
        debtRepaid = round2((Number(stock.debt) || 0) * ratio)
        marginReleased = round2((Number(stock.margin) || 0) * ratio)
        realizedPnl = round2(total - (Number(stock.avgCost) || 0) * fillShares)
        cashAfter = round2(cashBefore + total - debtRepaid)
      } else if (act === 'short') {
        total = round2(gross + fee)
        marginRequired = gross
        cashAfter = round2(cashBefore - total)
        if (total > cashBefore + 0.0001) {
          const needed = round2(total - cashBefore)
          return { error: '可用现金 ' + fmtMoney(cashBefore) + ' 不够为这笔 ' + (fillShares / 100) + ' 手做空提供 100% 保证金并支付手续费（约需 ' + fmtMoney(total) + '，还差 ' + fmtMoney(needed) + '）。可以减少手数再试。' }
        }
      } else {
        total = round2(gross + fee)
        const ratio = shortShares > 0 ? fillShares / shortShares : 0
        collateralReleased = round2((Number(stock.shortMargin) || 0) * 2 * ratio)
        marginReleased = round2((Number(stock.shortMargin) || 0) * ratio)
        realizedPnl = round2(((Number(stock.shortAvgPrice) || 0) - avgPrice) * fillShares - fee)
        cashAfter = round2(cashBefore + collateralReleased - total)
      }

      return {
        action: act,
        code: stock.code,
        name: stock.name,
        requestedLots: lots,
        requestedShares,
        fillShares,
        filledLots: fillShares / 100,
        partial,
        fillReason,
        priceBefore,
        avgPrice,
        priceAfter,
        impactPct,
        avgSlippagePct,
        gross,
        fee,
        total,
        proceeds: gross,
        leverage: lev,
        marginRequired,
        loanAmount,
        debtRepaid,
        collateralReleased,
        marginReleased,
        realizedPnl,
        cashBefore,
        cashAfter,
        availableFloatShares: act === 'buy' ? Math.max(0, floatShares - holdingShares) : 0,
        sellableShares: act === 'sell' ? Math.max(0, holdingShares - todayBought) : 0,
        coverableShares: act === 'cover' ? Math.max(0, shortShares - shortToday) : 0,
        holdingShares,
        holdingTodayBought: todayBought,
        shortShares,
        shortToday,
        shortSellable: Math.max(0, shortShares - shortToday),
        shortMargin: round2(Number(stock.shortMargin) || 0),
      }
    }

    function maxBuyLots(stock, view, leverage) {
      if (!view || view.status !== 'playing') return 0
      const lev = Number(leverage) || 1
      const feeRate = feeRateOf(view)
      const spendingPower = Math.max(0, view.cash) * lev
      let hi = Math.min(50000, Math.floor(spendingPower / (stock.price * (1 + feeRate)) / 100))
      let lo = 1
      let best = 0
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2)
        const p = calcOrder(stock, 'buy', mid, view, lev)
        if (!p.error && p.marginRequired <= view.cash + 0.0001) {
          best = mid
          lo = mid + 1
        } else {
          hi = mid - 1
        }
      }
      return best
    }

    function maxSellLots(stock) {
      return Math.min(50000, Math.max(0, Math.floor((stock.shares - (stock.todayBought || 0)) / 100)))
    }

    function maxShortLots(stock, view) {
      if (!view || view.status !== 'playing' || !(view.rules && view.rules.short)) return 0
      const feeRate = feeRateOf(view)
      let hi = Math.min(50000, Math.floor(Math.max(0, view.cash) / (stock.price * (1 + feeRate)) / 100))
      let lo = 1
      let best = 0
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2)
        const p = calcOrder(stock, 'short', mid, view)
        if (!p.error && p.total <= view.cash + 0.0001) {
          best = mid
          lo = mid + 1
        } else {
          hi = mid - 1
        }
      }
      return best
    }

    function maxCoverLots(stock) {
      return Math.min(50000, Math.max(0, Math.floor((stock.shortShares - (stock.shortToday || 0)) / 100)))
    }

    /* ------------------------------------------------------------------ 弹窗基础设施 */

    function useDialog(modalRef, onClose, busy) {
      const closeRef = useRef(onClose)
      const busyRef = useRef(busy)
      closeRef.current = onClose
      busyRef.current = busy
      useEffect(() => {
        const previous = document.activeElement
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        const node = modalRef.current
        const focusables = () => {
          if (!node) return []
          const list = node.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
          const out = []
          for (let i = 0; i < list.length; i += 1) {
            if (list[i].offsetParent !== null) out.push(list[i])
          }
          return out
        }
        if (node) {
          const first = focusables()[0]
          if (first) first.focus()
          else node.focus()
        }
        const onKey = (event) => {
          if (event.key === 'Escape') {
            if (!busyRef.current) {
              event.stopPropagation()
              closeRef.current()
            }
            return
          }
          if (event.key === 'Tab') {
            const items = focusables()
            if (!items.length) {
              event.preventDefault()
              return
            }
            const idx = items.indexOf(document.activeElement)
            if (event.shiftKey) {
              if (idx <= 0) {
                event.preventDefault()
                items[items.length - 1].focus()
              }
            } else if (idx === items.length - 1 || idx === -1) {
              event.preventDefault()
              items[0].focus()
            }
          }
        }
        document.addEventListener('keydown', onKey, true)
        return () => {
          document.removeEventListener('keydown', onKey, true)
          document.body.style.overflow = previousOverflow
          try {
            if (previous && typeof previous.focus === 'function') previous.focus()
          } catch (error) { /* focus restoration is best-effort */ }
        }
      }, [])
    }

    function Modal({ size, onClose, busy, labelledBy, children }) {
      const modalRef = useRef(null)
      useDialog(modalRef, onClose, Boolean(busy))
      return h(
        'div',
        {
          className: 'xh-overlay',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget && !busy) onClose()
          },
        },
        h(
          'div',
          {
            ref: modalRef,
            className: cx('xh-modal', size ? 'xh-modal-' + size : null),
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': labelledBy,
            tabIndex: -1,
          },
          children
        )
      )
    }

    function ModalCloseButton({ onClose, label, disabled }) {
      return h(
        'button',
        { type: 'button', className: 'xh-icon-btn xh-btn-x', onClick: onClose, 'aria-label': label || '关闭', disabled: Boolean(disabled) },
        h(IconX, { size: 17 })
      )
    }

    /* ------------------------------------------------------------------ 交易台 */

    function TradePanel({ view, stock, busy, onSubmit }) {
      const playing = view.status === 'playing'
      const rules = view.rules || {}
      const canShort = Boolean(rules.short)
      const canLeverage = Boolean(rules.leverage)
      const [action, setAction] = useState('buy')
      const [leverage, setLeverage] = useState(1)
      const [lotsStr, setLotsStr] = useState('1')

      useEffect(() => {
        setAction('buy')
        setLeverage(1)
        setLotsStr('1')
      }, [stock.code])

      useEffect(() => {
        if (!canShort && (action === 'short' || action === 'cover')) setAction('buy')
        if (!canLeverage && leverage !== 1) setLeverage(1)
      }, [canShort, canLeverage, action, leverage])

      const isBuy = action === 'buy'
      const isSell = action === 'sell'
      const isShort = action === 'short'
      const isCover = action === 'cover'
      const lots = lotsStr === '' ? NaN : Number(lotsStr)
      const preview = useMemo(() => {
        if (!playing) return { error: '本局已经结束，不能再交易了。' }
        return calcOrder(stock, action, lots, view, isBuy ? leverage : 1)
      }, [stock, action, lots, view, playing, leverage, isBuy])
      const buyMax = useMemo(() => maxBuyLots(stock, view, leverage), [stock, view, leverage])
      const sellMax = useMemo(() => maxSellLots(stock), [stock])
      const shortMax = useMemo(() => maxShortLots(stock, view), [stock, view])
      const coverMax = useMemo(() => maxCoverLots(stock), [stock])
      const maxLots = isBuy ? buyMax : isSell ? sellMax : isShort ? shortMax : coverMax
      const submitting = busy === 'trade'
      const levChoices = [1].concat(Array.isArray(view.trading && view.trading.leverageTiers) ? view.trading.leverageTiers : [2, 3, 5])
      const shortLots = Number(stock.shortShares) || 0
      const shortToday = Number(stock.shortToday) || 0
      const shortLockedLots = Math.max(0, Math.floor(shortToday / 100))
      const shortAvailLots = Math.max(0, Math.floor((shortLots - shortToday) / 100))

      function setLots(next) {
        const n = Math.max(1, Math.min(50000, Math.round(Number(next) || 1)))
        setLotsStr(String(n))
      }

      function onLotsInput(event) {
        const digits = String(event.target.value || '').replace(/[^\d]/g, '').slice(0, 5)
        setLotsStr(digits)
      }

      function onLotsBlur() {
        if (lotsStr === '' || Number(lotsStr) < 1) setLotsStr('1')
        else if (Number(lotsStr) > 50000) setLotsStr('50000')
        else setLotsStr(String(Number(lotsStr)))
      }

      function switchAction(next) {
        if (next === action) return
        setAction(next)
        setLotsStr('1')
        if (next !== 'buy') setLeverage(1)
      }

      async function submit() {
        if (submitting || preview.error || !playing) return
        const order = { action: action, code: stock.code, lots: Number(lots) }
        if (isBuy && leverage > 1) order.leverage = leverage
        const ok = await onSubmit(order)
        if (ok) setLotsStr('1')
      }

      const availSellLots = Math.max(0, Math.floor((stock.shares - (stock.todayBought || 0)) / 100))
      const ownedLots = Math.floor(stock.shares / 100)
      const lockedLots = Math.max(0, Math.floor((stock.todayBought || 0) / 100))
      const ownPct = Number(stock.ownershipPct) || 0
      const isMajor = ownPct >= MAJOR_HOLDER_PCT
      const lotsToMajor = Math.max(0, Math.ceil((MAJOR_HOLDER_PCT / 100 * stock.floatShares - stock.shares) / 100))
      const majorProgress = Math.max(0, Math.min(100, (ownPct / MAJOR_HOLDER_PCT) * 100))
      const sideWord = { buy: '买入', sell: '卖出', short: '做空', cover: '买回还券' }[action]
      const failWord = { buy: '买入', sell: '卖出', short: '做空', cover: '买回还券' }[action]

      let submitLabel = ''
      if (submitting) submitLabel = '正在提交订单…'
      else if (!playing) submitLabel = '本局已结束'
      else if (preview.error) submitLabel = '暂时无法' + failWord
      else if (isBuy) submitLabel = leverage > 1
        ? '买入 ' + lots + ' 手 · ' + leverage + '× · 保证金 ' + fmtMoney(preview.marginRequired)
        : '买入 ' + lots + ' 手 · 预计 ' + fmtMoney(preview.total)
      else if (isSell) submitLabel = '卖出 ' + lots + ' 手 · 预计到账 ' + fmtMoney(preview.total)
      else if (isShort) submitLabel = '做空 ' + lots + ' 手 · 冻结保证金 ' + fmtMoney(preview.total)
      else submitLabel = '买回还券 ' + lots + ' 手 · 预计 ' + fmtMoney(preview.total)

      let impactText = ''
      if (!preview.error) {
        const abs = Math.abs(preview.impactPct)
        const shareOfFloat = (preview.fillShares / stock.floatShares) * 100
        const base = '这笔单预计占流通盘 ' + shareOfFloat.toFixed(2) + '%，成交后股价约从 ' + fmtPrice(preview.priceBefore) + ' ' + (preview.impactPct >= 0 ? '升至' : '降至') + ' ' + fmtPrice(preview.priceAfter) + '。'
        if (abs < 0.05) impactText = '这笔单相对流通盘很小，价格冲击不到 0.05%，几乎不会推动股价。' + base
        else if (abs < 0.5) impactText = base + ' 冲击不大，但已经能在分时里看到。'
        else impactText = base + ' 流通盘越小的股票，同样一笔钱的影响越大。'
      }
      const sizePreview = !preview.error && preview.partial
        ? '涨跌停附近的可成交量不够：预计只成交 ' + fmtLots(preview.filledLots) + ' 手（你点了 ' + preview.requestedLots + ' 手），未成交部分会自动撤销。'
        : ''

      let errorHint = ''
      if (isBuy) errorHint = '小提示：手数越多，均价越高，可能越买越贵；可以减少手数，或者先看看别的机会。'
      else if (isSell) errorHint = '小提示：T+1 规则下，今天买入的股票明天才能卖；有融资欠款时，卖出会先还欠款。'
      else if (isShort) errorHint = '小提示：做空先卖后买，股价上涨会亏钱，还要冻结 100% 保证金；T+1 下今天开空明天才能买回。'
      else errorHint = '小提示：T+1 规则下，今天开空的仓位明天才能买回；买回会推高股价。'

      const holdingStrip = stock.shares > 0
        ? h(
            React.Fragment,
            null,
            h('span', null, '持有 ', h('b', null, ownedLots + ' 手'), ' · 成本 ', h('b', null, fmtPrice(stock.avgCost)), ' · 浮盈 ', h('b', { className: toneClass(stock.pnl) }, fmtSignedMoney(stock.pnl)), Number(stock.debt) > 0 ? ' · 融资负债 ' + fmtMoney(stock.debt) : ''),
            h('span', null, '可卖 ', h('b', null, availSellLots + ' 手'), lockedLots > 0 ? ' · T+1 锁定 ' + lockedLots + ' 手' : '')
          )
        : shortLots > 0
          ? h(
              React.Fragment,
              null,
              h('span', null, '做空 ', h('b', null, Math.floor(shortLots / 100) + ' 手'), ' · 成本 ', h('b', null, fmtPrice(stock.shortAvgPrice)), ' · 浮盈 ', h('b', { className: toneClass(stock.shortPnl) }, fmtSignedMoney(stock.shortPnl)), ' · 保证金 ' + fmtMoney(stock.shortMargin)),
              h('span', null, '可买回 ', h('b', null, shortAvailLots + ' 手'), shortLockedLots > 0 ? ' · T+1 锁定 ' + shortLockedLots + ' 手' : '')
            )
          : h('span', null, (canShort ? '你还没有持有或做空 ' : '你还没有持有 ') + stock.name)

      const row = (key, label, value, strong) => h(
        'div',
        { key: key, className: cx('xh-prev-row', strong && 'xh-prev-strong') },
        h('span', null, label),
        h('span', null, value)
      )
      const previewRows = []
      if (!preview.error) {
        const avgNode = h('span', null, '¥' + preview.avgPrice.toFixed(2), '  ', h('span', { className: cx('xh-muted', toneClass(preview.avgSlippagePct)) }, fmtPct(preview.avgSlippagePct)))
        previewRows.push(row('avg', '预估成交均价（含滑点）', avgNode))
        if (isBuy) {
          previewRows.push(row('gross', '成交金额', fmtMoney(preview.gross)))
          previewRows.push(row('fee', '手续费（0.1%，买卖都收）', fmtMoney(preview.fee)))
          if (leverage > 1) {
            previewRows.push(row('margin', '预计自有保证金（' + leverage + '×）', fmtMoney(preview.marginRequired), true))
            previewRows.push(row('loan', '其中借入资金', fmtMoney(preview.loanAmount)))
          }
          previewRows.push(row('net', '预计现金减少', '−' + fmtMoney(leverage > 1 ? preview.marginRequired : preview.total), true))
        } else if (isSell) {
          previewRows.push(row('gross', '成交金额', fmtMoney(preview.gross)))
          previewRows.push(row('fee', '手续费（0.1%，买卖都收）', fmtMoney(preview.fee)))
          if (preview.debtRepaid > 0) previewRows.push(row('debt', '先还融资欠款', '−' + fmtMoney(preview.debtRepaid)))
          previewRows.push(row('net', '预计现金到账', '+' + fmtMoney(preview.total), true))
        } else if (isShort) {
          previewRows.push(row('gross', '成交金额', fmtMoney(preview.gross)))
          previewRows.push(row('fee', '手续费（0.1%，买卖都收）', fmtMoney(preview.fee)))
          previewRows.push(row('margin', '冻结保证金（100%）', fmtMoney(preview.marginRequired), true))
          previewRows.push(row('net', '预计现金减少', '−' + fmtMoney(preview.total), true))
        } else {
          previewRows.push(row('gross', '买回金额', fmtMoney(preview.gross)))
          previewRows.push(row('fee', '手续费（0.1%，买卖都收）', fmtMoney(preview.fee)))
          previewRows.push(row('col', '释放担保品', '+' + fmtMoney(preview.collateralReleased)))
          previewRows.push(row('pnl', '平仓盈亏（估）', h('span', { className: toneClass(preview.realizedPnl) }, fmtSignedMoney(preview.realizedPnl))))
          previewRows.push(row('net', '预计现金变化', h('span', { className: toneClass(preview.cashAfter - preview.cashBefore) }, fmtSignedMoney(preview.cashAfter - preview.cashBefore)), true))
        }
        previewRows.push(row('impact', '价格冲击', h('span', { className: toneClass(preview.impactPct) }, '约 ' + fmtPct(preview.impactPct) + ' → ' + fmtPrice(preview.priceAfter))))
      }

      const actionButtons = [
        { id: 'buy', label: '买入', cls: 'is-buy' },
        { id: 'sell', label: '卖出', cls: 'is-sell' },
      ]
      if (canShort) {
        actionButtons.push({ id: 'short', label: '做空', cls: 'is-short' })
        actionButtons.push({ id: 'cover', label: '买回还券', cls: 'is-cover' })
      }

      return h(
        'section',
        { className: 'xh-card xh-trade', 'aria-label': '交易台' },
        h(
          'div',
          { className: 'xh-trade-head' },
          h(
            'div',
            { style: { minWidth: 0 } },
            h('div', { className: 'xh-eyebrow' }, '交易台'),
            h('h2', { className: 'xh-trade-name' }, stock.name),
            h(
              'div',
              { className: 'xh-trade-tags', style: { marginTop: 5 } },
              h('span', { className: 'xh-tag' }, stock.industryName),
              h('span', { className: 'xh-tag', title: '一手 = 100 股' }, '1 手 = 100 股'),
              canLeverage ? h('span', { className: 'xh-tag xh-tag-rule' }, '可杠杆') : null,
              canShort ? h('span', { className: 'xh-tag xh-tag-rule' }, '可做空') : null
            )
          ),
          h(
            'div',
            { className: 'xh-trade-quote' },
            h('strong', null, fmtPrice(stock.price)),
            h('div', null, h(ChangeChip, { value: stock.changePct })),
            h('div', { style: { fontSize: 10, color: 'var(--dsw-alias-label-secondary)', marginTop: 3 } }, playing ? '盘中价 · 尚未收盘' : '最终收盘价')
          )
        ),
        h('div', { className: 'xh-holding-strip', role: 'status' }, holdingStrip),
        h(
          'div',
          { className: cx('xh-seg', canShort && 'xh-seg-four'), role: 'tablist', 'aria-label': '选择交易方向' },
          actionButtons.map((item) => h(
            'button',
            {
              key: item.id,
              type: 'button',
              role: 'tab',
              'aria-selected': action === item.id,
              className: cx('xh-seg-btn', item.cls, action === item.id && 'is-active'),
              onClick: () => switchAction(item.id),
              disabled: !playing,
            },
            item.label
          ))
        ),
        canLeverage && isBuy
          ? h(
              'div',
              { className: 'xh-lev-row' },
              h('div', { className: 'xh-lev-head' }, h('span', null, '做多杠杆'), h('span', { className: 'xh-lev-note' }, '借入资金按日计息，维持担保不足会强平')),
              h(
                'div',
                { className: 'xh-lev-opts', role: 'group', 'aria-label': '选择杠杆倍数' },
                levChoices.map((n) => h(
                  'button',
                  {
                    key: n,
                    type: 'button',
                    className: cx('xh-quick-btn', 'xh-lev-btn', leverage === n && 'is-active'),
                    'aria-pressed': leverage === n,
                    onClick: () => { setLeverage(n); setLotsStr('1') },
                    disabled: !playing || submitting,
                  },
                  n === 1 ? '1× 不借' : n + '×'
                ))
              )
            )
          : null,
        h(
          'div',
          null,
          h(
            'div',
            { className: 'xh-lots-top' },
            h('label', { htmlFor: 'xh-lots-input' }, { buy: '买入手数', sell: '卖出手数', short: '做空手数', cover: '买回手数' }[action]),
            h('span', { title: '按整手交易' }, isBuy ? '最多可买 ' + buyMax + ' 手' : isSell ? '最多可卖 ' + sellMax + ' 手' : isShort ? '最多可做空 ' + shortMax + ' 手' : '最多可买回 ' + coverMax + ' 手')
          ),
          h(
            'div',
            { className: 'xh-lots-row', style: { marginTop: 5 } },
            h(
              'button',
              { type: 'button', className: 'xh-step-btn', onClick: () => setLots((lots || 1) - 1), disabled: !playing || !(lots > 1), 'aria-label': '减少 1 手', title: '减少 1 手' },
              '−'
            ),
            h('input', {
              id: 'xh-lots-input',
              className: 'xh-lots-input',
              type: 'text',
              inputMode: 'numeric',
              autoComplete: 'off',
              value: lotsStr,
              onChange: onLotsInput,
              onBlur: onLotsBlur,
              onKeyDown: (event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void submit()
                }
              },
              disabled: !playing,
              'aria-label': { buy: '买入手数', sell: '卖出手数', short: '做空手数', cover: '买回手数' }[action],
            }),
            h('span', { className: 'xh-lots-unit' }, '手'),
            h(
              'button',
              { type: 'button', className: 'xh-step-btn', onClick: () => setLots((Number.isFinite(lots) ? lots : 0) + 1), disabled: !playing || lots >= 50000, 'aria-label': '增加 1 手', title: '增加 1 手（按住 Shift 点一次加 10 手）' },
              '+'
            )
          )
        ),
        h(
          'div',
          { className: 'xh-quick-row' },
          h('button', { type: 'button', className: 'xh-quick-btn', onClick: () => setLots(1), disabled: !playing || lots === 1 }, '1 手'),
          h('button', { type: 'button', className: 'xh-quick-btn', onClick: () => setLots(10), disabled: !playing || maxLots < 10 }, '10 手'),
          h(
            'button',
            { type: 'button', className: 'xh-quick-btn', onClick: () => setLots(maxLots), disabled: !playing || maxLots < 1, title: isBuy ? '按可用现金、杠杆与滑点估算的最大可买手数' : isSell ? '当前符合 T+1 的全部可卖手数' : isShort ? '按可用现金与滑点估算的最大可做空手数' : '当前符合 T+1 的全部可买回手数' },
            { buy: '最大可买', sell: '全部可卖', short: '最大可空', cover: '全部可还' }[action]
          )
        ),
        preview.error
          ? h(
              'div',
              { className: 'xh-preview', role: 'status' },
              h('div', { className: 'xh-prev-hint xh-prev-err' }, preview.error),
              h('div', { className: 'xh-prev-hint' }, errorHint)
            )
          : h(
              'div',
              { className: 'xh-preview' },
              previewRows,
              h(
                'div',
                { className: 'xh-impact-track', 'aria-hidden': 'true' },
                h('span', { className: 'xh-impact-zero' }),
                h('span', {
                  className: cx('xh-impact-bar', preview.impactPct >= 0 ? 'up' : 'down'),
                  style: { '--xh-impact-w': Math.min(50, Math.abs(preview.impactPct) * 4) + '%' },
                })
              ),
              sizePreview ? h('div', { className: 'xh-prev-hint xh-prev-warn' }, sizePreview) : null,
              h('div', { className: 'xh-prev-hint' }, impactText)
            ),
        h(
          'button',
          { type: 'button', className: 'xh-btn xh-btn-primary xh-trade-submit', onClick: submit, disabled: Boolean(busy) || !playing || Boolean(preview.error), 'aria-busy': submitting },
          submitting ? h('span', { className: 'xh-spinner', style: { width: 14, height: 14, borderWidth: 1.6 } }) : null,
          submitLabel
        ),
        !playing
          ? h('div', { className: 'xh-finished-note' }, '本局已经结束。你仍然可以点开股票复习走势、在下方读知识卡或查看报告；要再玩一局，点右上角“重新开始”。')
          : h(
              'p',
              { className: 'xh-trade-rule' },
              canShort || canLeverage
                ? '订单按当前价立即撮合，按下一份行情（收盘）结算；T+1，涨跌停 ±10%' + (canShort ? '；做空先卖后买，冻结 100% 保证金，今天开空明天才能买回' : '') + (canLeverage ? '；做多可加杠杆，借入资金按日计息，维持担保不足会被强制平仓' : '') + '。'
                : '订单按当前价立即撮合，按下一份行情（收盘）结算；T+1，涨跌停 ±10%，仅做多。'
            ),
        h(
          'div',
          { className: 'xh-major' },
          h(
            'div',
            { className: 'xh-major-head' },
            h('b', null, isMajor ? '★ 你是这家公司的大股东' : '大股东之路'),
            h('span', null, '持股占流通盘 ' + ownPct.toFixed(2) + '%' + (isMajor ? '' : ' / ' + MAJOR_HOLDER_PCT + '%'))
          ),
          h('div', { className: 'xh-major-track', 'aria-hidden': 'true' }, h('div', { className: 'xh-major-fill', style: { width: majorProgress + '%' } })),
          h(
            'span',
            null,
            isMajor
              ? '你已获得这家公司的“大股东”标记（长期彩蛋）。第一版不模拟投票、决策或额外分红；分红对所有股东按持股数同比例发放。卖出时同样会砸出价格冲击——集中持股不是“稳赢”。'
              : ownPct > 0
                ? '距离长期彩蛋“大股东”还差约 ' + fmtLots(lotsToMajor) + ' 手。按 50 万本金，本局通常达不到 70%；所有股东按持股数同比例分红，第一版不模拟决策权。慢慢买比一口气砸进去更省成本。'
                : '把单只股票的流通盘买到 70% 会获得“大股东”标记，但这是长期彩蛋：最便宜的极光游戏也要买 630 手（63,000 股），按 14.60 元的初始定价算就要约 92 万元，已经超过 50 万本金，而且一路买入的价格冲击还会继续推高成本。第一版不模拟投票或额外分红；所有股东按持股数同比例分红，卖出时同样会砸出价格冲击。'
          )
        )
      )
    }

    /* ------------------------------------------------------------------ 知识卡弹窗 */

    function ArticleModal({ chapter, card, onClose, onRead }) {
      const [saving, setSaving] = useState(false)
      const [failed, setFailed] = useState(false)
      const already = Boolean(card.read)
      const chars = (card.body || []).join('').length
      const minutes = Math.max(1, Math.ceil(chars / 260))

      async function finish() {
        if (already) {
          onClose()
          return
        }
        if (saving) return
        setSaving(true)
        setFailed(false)
        let ok = false
        try {
          ok = await onRead(card.id)
        } finally {
          setSaving(false)
        }
        if (ok) onClose()
        else setFailed(true)
      }

      return h(
        Modal,
        { size: 'md', onClose: onClose, busy: saving, labelledBy: 'xh-article-title' },
        h(
          'div',
          { className: 'xh-modal-head' },
          h(
            'div',
            { className: 'xh-modal-titles' },
            h('div', { className: 'xh-eyebrow' }, '第 ' + chapter.month + ' 月 · 知识卡'),
            h('h2', { className: 'xh-modal-title', id: 'xh-article-title' }, card.title)
          ),
          h(ModalCloseButton, { onClose: onClose, label: '关闭知识卡', disabled: saving })
        ),
        h(
          'div',
          { className: 'xh-modal-body' },
          h(
            'div',
            { className: 'xh-article-meta' },
            h('span', { className: 'xh-tag xh-tag-brand' }, '本月主题：' + chapter.tagline),
            h('span', { className: 'xh-tag' }, '约 ' + minutes + ' 分钟'),
            already ? h('span', { className: 'xh-tag' }, h(IconCheck, { size: 11 }), ' 已读') : null
          ),
          failed
            ? h('div', { className: 'xh-error-banner', role: 'alert' }, h('span', { className: 'xh-error-text' }, '“已读”状态没有保存成功。请检查连接后再点一次；你的游戏进度没有丢失。'))
            : null,
          h(
            'div',
            { className: 'xh-article-body' },
            (card.body || []).map((para, i) => h('p', { key: i }, para))
          ),
          card.takeaway
            ? h('div', { className: 'xh-takeaway' }, h('div', { className: 'xh-eyebrow' }, '带走一句话'), h('p', null, card.takeaway))
            : null,
          card.inGame
            ? h('div', { className: 'xh-ingame' }, h('div', { className: 'xh-eyebrow' }, '在星海股市里怎么用'), h('p', null, card.inGame))
            : null
        ),
        h(
          'div',
          { className: 'xh-modal-foot' },
          h('div', { className: 'xh-foot-note' }, already ? '这张卡已经读过了，随时可以回来重读。' : '读完后，本月知识卡进度会前进一格；月报会提醒你还有哪些没读。'),
          h(
            'div',
            { className: 'xh-foot-actions' },
            h('button', { type: 'button', className: 'xh-btn', onClick: onClose, disabled: saving }, already ? '关闭' : '稍后再读'),
            h(
              'button',
              { type: 'button', className: 'xh-btn xh-btn-primary', onClick: finish, disabled: saving },
              saving ? h('span', { className: 'xh-spinner', style: { width: 13, height: 13, borderWidth: 1.5 } }) : h(IconCheck, { size: 14 }),
              saving ? '正在记录…' : already ? '返回' : '读完了'
            )
          )
        )
      )
    }

    /* ------------------------------------------------------------------ 交易小票 */

    function FundReceiptModal({ receipt, onClose }) {
      const buy = receipt.action === 'fund-buy'
      const hasRealized = !buy && typeof receipt.realizedPnl === 'number'
      const row = (label, value, strong, tone) =>
        h(
          'div',
          { className: cx('xh-prev-row', strong && 'xh-prev-strong') },
          h('span', null, label),
          h('span', { className: tone !== undefined ? toneClass(tone) : undefined }, value)
        )
      return h(
        Modal,
        { size: 'sm', onClose: onClose, labelledBy: 'xh-receipt-title' },
        h(
          'div',
          { className: 'xh-modal-head' },
          h(
            'div',
            { className: 'xh-modal-titles' },
            h('div', { className: 'xh-eyebrow' }, '基金回执 · 已自动保存'),
            h('h2', { className: 'xh-modal-title', id: 'xh-receipt-title' }, receipt.title || (buy ? '基金申购成功' : '基金赎回成功'))
          ),
          h(ModalCloseButton, { onClose: onClose, label: '关闭基金回执' })
        ),
        h(
          'div',
          { className: 'xh-modal-body' },
          h(
            'div',
            { className: 'xh-receipt-hero' },
            h('span', { className: cx('xh-side-pill', buy ? 'buy' : 'sell') }, buy ? '申购' : '赎回'),
            h('strong', null, receipt.name),
            h('span', { className: 'xh-quote-code' }, receipt.code)
          ),
          h(
            'div',
            { className: 'xh-receipt-big' },
            h('div', null, h('span', null, '成交净值'), h('strong', null, Number(receipt.nav || 0).toFixed(4))),
            h('div', null, h('span', null, '成交份额'), h('strong', null, Number(receipt.units || 0).toFixed(2) + ' 份')),
            h('div', null, h('span', null, buy ? '申购扣款' : '赎回到账'), h('strong', { style: { fontSize: 18 } }, (buy ? '−' : '+') + fmtMoney(receipt.total || 0)))
          ),
          h(
            'div',
            { className: 'xh-receipt-rows' },
            row('成交金额', fmtMoney(receipt.gross || 0)),
            row('手续费（0.1%）', '−' + fmtMoney(receipt.fee || 0)),
            buy ? row('申购扣款（含手续费）', '−' + fmtMoney(receipt.total || 0), true) : row('赎回到账（扣手续费）', '+' + fmtMoney(receipt.total || 0), true),
            hasRealized ? row('本笔已实现盈亏', fmtSignedMoney(receipt.realizedPnl), true, receipt.realizedPnl) : null,
            row('成交后可用现金', fmtMoney(receipt.cashAfter || 0))
          ),
          h('p', { className: 'xh-driver-note', style: { marginTop: 9 } }, '基金按当日参考净值成交，不直接冲击任何股票的价格；管理费按日计提，已经包含在净值里。' + (buy ? '今天申购的份额要下一个交易日才能赎回（T+1）。' : '赎回款立即到账，T+1 的份额今天不能赎回。'))
        ),
        h(
          'div',
          { className: 'xh-modal-foot' },
          h('div', { className: 'xh-foot-note' }, '这笔基金成交已经写进持仓与交易流水。'),
          h('div', { className: 'xh-foot-actions' }, h('button', { type: 'button', className: 'xh-btn xh-btn-primary', onClick: onClose }, '知道了 · 继续'))
        )
      )
    }

    function ReceiptModal({ receipt, onClose }) {
      if (receipt && receipt.kind === 'fund') return h(FundReceiptModal, { receipt, onClose })
      const action = receipt.action
      const buy = action === 'buy'
      const sell = action === 'sell'
      const short = action === 'short'
      const cover = action === 'cover'
      const hasRealized = (sell || cover) && typeof receipt.realizedPnl === 'number'
      const slip = Number(receipt.avgSlippagePct) || 0
      const sideLabel = buy ? '买入' : sell ? '卖出' : short ? '做空' : '买回还券'
      const sideClass = buy ? 'buy' : sell ? 'sell' : 'short'
      const cashOut = buy
        ? (Number(receipt.leverage) > 1 ? receipt.marginRequired : receipt.total)
        : null
      const row = (label, value, strong, tone) =>
        h(
          'div',
          { className: cx('xh-prev-row', strong && 'xh-prev-strong') },
          h('span', null, label),
          h('span', { className: tone ? toneClass(tone) : undefined }, value)
        )
      return h(
        Modal,
        { size: 'sm', onClose: onClose, labelledBy: 'xh-receipt-title' },
        h(
          'div',
          { className: 'xh-modal-head' },
          h(
            'div',
            { className: 'xh-modal-titles' },
            h('div', { className: 'xh-eyebrow' }, '交易回执 · 已自动保存'),
            h('h2', { className: 'xh-modal-title', id: 'xh-receipt-title' }, receipt.title || (buy ? '买入成功' : '卖出成功'))
          ),
          h(ModalCloseButton, { onClose: onClose, label: '关闭交易回执' })
        ),
        h(
          'div',
          { className: 'xh-modal-body' },
          h(
            'div',
            { className: 'xh-receipt-hero' },
            h('span', { className: cx('xh-side-pill', sideClass) }, sideLabel),
            h('strong', null, receipt.name),
            h('span', { className: 'xh-quote-code' }, receipt.code)
          ),
          h(
            'div',
            { className: 'xh-receipt-big' },
            h('div', null, h('span', null, '成交均价'), h('strong', null, fmtPrice(receipt.avgPrice))),
            h(
              'div',
              null,
              h('span', null, '成交数量'),
              h('strong', null, fmtLots(receipt.filledLots) + ' 手'),
              receipt.partial && receipt.requestedLots && receipt.requestedLots !== receipt.filledLots
                ? h('div', { style: { fontSize: 11, color: 'var(--dsw-alias-state-warn-primary)', marginTop: 2 } }, '你点了 ' + receipt.requestedLots + ' 手，只成交了一部分')
                : null
            ),
            h(
              'div',
              null,
              h('span', null, '成交额'),
              h('strong', { style: { fontSize: 18 } }, fmtMoney(receipt.gross))
            )
          ),
          h(
            'div',
            { className: 'xh-receipt-rows' },
            h('div', { className: 'xh-prev-row' }, h('span', null, '成交均价滑点'), h('span', { className: toneClass(slip) }, fmtPct(slip))),
            h('div', { className: 'xh-prev-row' }, h('span', null, '手续费（0.1%）'), h('span', null, '−' + fmtMoney(receipt.fee))),
            buy ? row('现金减少', '−' + fmtMoney(cashOut), true) : null,
            buy && Number(receipt.leverage) > 1
              ? row('其中：自有保证金（' + receipt.leverage + '×）', '−' + fmtMoney(receipt.marginRequired))
              : null,
            buy && Number(receipt.leverage) > 1
              ? row('其中：向券商借入', '+' + fmtMoney(receipt.loanAmount))
              : null,
            sell
              ? row('卖出到手（扣手续费）', '+' + fmtMoney(receipt.total))
              : null,
            sell && Number(receipt.debtRepaid) > 0
              ? row('先偿还融资欠款', '−' + fmtMoney(receipt.debtRepaid))
              : null,
            sell
              ? row('现金到账', '+' + fmtMoney(Math.max(0, round2(receipt.total - (Number(receipt.debtRepaid) || 0)))), true)
              : null,
            short
              ? row('冻结自有保证金（100%）', '−' + fmtMoney(receipt.marginRequired))
              : null,
            short ? row('现金减少', '−' + fmtMoney(receipt.total), true) : null,
            cover
              ? row('释放担保品', '+' + fmtMoney(receipt.collateralReleased))
              : null,
            cover ? row('买回支出（含手续费）', '−' + fmtMoney(receipt.total)) : null,
            cover
              ? row('现金净变动', fmtSignedMoney(round2(receipt.collateralReleased - receipt.total)), true, round2(receipt.collateralReleased - receipt.total))
              : null,
            h('div', { className: 'xh-prev-row' }, h('span', null, '成交后可用现金'), h('span', null, fmtMoney(receipt.cashAfter))),
            h('div', { className: 'xh-prev-row' }, h('span', null, '股价变化'), h('span', null, fmtPrice(receipt.priceBefore) + ' → ' + fmtPrice(receipt.priceAfter))),
            hasRealized
              ? h(
                  'div',
                  { className: 'xh-prev-row xh-prev-strong' },
                  h('span', null, '本次已实现盈亏'),
                  h('span', { className: toneClass(receipt.realizedPnl) }, fmtSignedMoney(receipt.realizedPnl))
                )
              : null
          ),
          receipt.impactNote
            ? h(
                'div',
                { className: 'xh-receipt-impact' },
                h('b', null, '你的订单改变了价格：'),
                receipt.impactNote,
                h('div', { style: { marginTop: 3 } }, h('span', { className: cx('xh-chip', toneClass(receipt.impactPct)) }, '价格冲击 ' + fmtPct(receipt.impactPct)))
              )
            : null,
          buy
            ? h('p', { className: 'xh-driver-note', style: { marginTop: 9 } }, '持仓按成交后的最新价估值，所以账户里可能马上出现一部分账面浮盈；卖出时同样有价格冲击，这部分浮盈未必能落袋。买入手续费已计入持仓成本。')
            : null,
          buy && Number(receipt.leverage) > 1
            ? h('p', { className: 'xh-driver-note', style: { marginTop: 9 } }, '杠杆部分来自向券商借入的资金，按日计息；股价下跌或维持担保比例不足时，会先被提醒，仍不足则被强制卖出部分持仓。')
            : null,
          short
            ? h('p', { className: 'xh-driver-note', style: { marginTop: 9 } }, '做空是先借券卖出、等价格跌了再买回还券：股价下跌才赚钱，股价上涨会亏损；冻结的保证金与卖出所得共同作为担保，维持担保不足时会被强制买回。')
            : null,
          cover
            ? h('p', { className: 'xh-driver-note', style: { marginTop: 9 } }, '买回还券后，对应的借券与保证金一并结清；已实现盈亏已扣除买卖两边的手续费。')
            : null,
          receipt.partial && receipt.message
            ? h('div', { className: 'xh-receipt-message' }, receipt.message)
            : null,
          sell && typeof receipt.realizedPnl === 'number' && receipt.realizedPnl < 0
            ? h('p', { className: 'xh-driver-note', style: { marginTop: 9 } }, '卖出价低于你的持仓成本，所以这次落袋为亏损。买卖手续费也计入了已实现盈亏。')
            : null
        ),
        h(
          'div',
          { className: 'xh-modal-foot' },
          h('div', { className: 'xh-foot-note' }, '这笔成交已经写进持仓与交易流水，并按你的成交价改变了当前股价。'),
          h('div', { className: 'xh-foot-actions' }, h('button', { type: 'button', className: 'xh-btn xh-btn-primary', onClick: onClose }, '知道了 · 继续'))
        )
      )
    }

    /* ------------------------------------------------------------------ 新手指南 */

    function GuideModal({ onClose, onOpenLearn }) {
      const steps = [
        ['选一只股票', '9 只虚拟股票分属 3 个行业。点行情卡片或列表，就能看它的 K 线、估值和小档案。'],
        ['在交易台下单', '买入或卖出按“手”计算，1 手 = 100 股。输入手数，先看预估成交价、手续费和价格冲击，再确认。'],
        ['想省心？看看基金', '点页面上方的“基金 · 组合”切到基金工作台：里面有 4 只基金（1 只宽基指数基金和 3 只行业组合），按参考净值申购赎回，不直接冲击股价，也不能加杠杆或做空。'],
        ['点右上角收盘按钮', '每个交易日结束时，系统按当天所有买卖与情绪结算收盘价，生成一份涨跌归因日报。'],
        ['读日报与新闻', '看它为什么涨、为什么跌：多少来自参考价值（估值锚）、行业、情绪、趋势，多少来自你的订单。'],
        ['每月看月报', '每 20 个交易日是一章。月报有收益对比、回撤、本月最猛与最弱，还有一个复盘问题。'],
        ['读知识卡', '每个月有 2 张卡，按主题解锁。读完再对照自己的操作，会比只背术语记得牢。'],
      ]
      return h(
        Modal,
        { size: 'lg', onClose: onClose, labelledBy: 'xh-guide-title' },
        h(
          'div',
          { className: 'xh-modal-head' },
          h(
            'div',
            { className: 'xh-modal-titles' },
            h('div', { className: 'xh-eyebrow' }, '第一次来星海？'),
            h('h2', { className: 'xh-modal-title', id: 'xh-guide-title' }, '三分钟新手指南')
          ),
          h(ModalCloseButton, { onClose: onClose, label: '关闭新手指南' })
        ),
        h(
          'div',
          { className: 'xh-modal-body' },
          h('p', { className: 'xh-guide-lead' }, '欢迎来到星海股市。这里不是预测明天的水晶球，而是一间可以反复试错的模拟练习场：价格背后有公司、有情绪，也有你自己的订单。'),
          h(
            'div',
            { className: 'xh-guide-steps' },
            steps.map((step, i) =>
              h(
                'div',
                { key: i, className: 'xh-guide-step' },
                h('span', { className: 'xh-step-no' }, i + 1),
                h('div', null, h('b', null, step[0]), step[1])
              )
            )
          ),
          h(
            'div',
            { className: 'xh-guide-block' },
            h('h4', null, '价格为什么会动？——不是纯随机，也不保证一直涨'),
            h(
              'p',
              null,
              '这是一套教学简化模型，用三层力量解释价格：① ',
              h('b', null, '参考价值（估值锚）'),
              ' 会随公司盈利预期类新闻和随机经营波动缓慢变化，长期把价格往合理价值附近拉，但并没有预设“好公司一定涨”；② ',
              h('b', null, '行业与市场情绪'),
              ' 有惯性，会把价格推得高于或低于价值；③ ',
              h('b', null, '订单流'),
              '——你的买卖和 AI 参与者的买卖——直接吃掉卖盘或买盘，大单会把价格推离原来的位置。',
              h('br', null),
              '所以趋势可以持续一段时间，但不会永远持续；新闻是当天的一股力量，不是“利好一定涨、利空一定跌”的按钮。',
              h('br', null),
              '这是教学简化模型：不预设“好公司一定涨”，也不预测真实市场。'
            )
          ),
          h(
            'div',
            { className: 'xh-guide-block' },
            h('h4', null, '你在玩什么？'),
            h(
              'ul',
              null,
              h('li', null, h('b', null, '完整一局：'), '每局拿 50 万元虚拟资金起步。默认 120 个交易日，等于 6 个游戏月，每月 20 天。重新开始时也可以自己填交易日数，或选无限时间；目标是体验一个完整的周期。'),
              h('li', null, h('b', null, '对照基准：'), '星海综合指数代表“什么都不操作、只跟着市场”的结果。你的总资产或累计收益率跑赢它，说明你的主动交易有超额收益。'),
              h('li', null, h('b', null, '大股东路线（长期彩蛋）：'), '把单只股票的流通盘买到 70% 会获得“大股东”标记与成就，但按 50 万本金本局几乎达不到：最便宜的极光游戏也要买 630 手（63,000 股），按 14.60 元的初始定价算就要约 92 万元，而且一路买入的价格冲击还会继续推高成本。第一版不模拟投票或额外分红；所有股东按持股数同比例拿到分红，卖出时也会砸出价格冲击。'),
              h('li', null, h('b', null, '知识卡：'), '默认每个月 2 张按主题解锁；若开启“知识卡无需解锁”，六章的 12 张卡都能直接读。它们不直接加属性，只帮你做自己的判断。')
            )
          ),
          h(
            'div',
            { className: 'xh-guide-block' },
            h('h4', null, '规则速查'),
            h(
              'div',
              { className: 'xh-rules-grid' },
              h('div', { className: 'xh-rule' }, h('b', null, 'T+1'), '今天买入的股票，下一个交易日才能卖。'),
              h('div', { className: 'xh-rule' }, h('b', null, '1 手 = 100 股'), '只能按整数手买卖；单笔最多 50000 手。'),
              h('div', { className: 'xh-rule' }, h('b', null, '涨跌停 ±10%'), '以昨日收盘价为基准。涨停时可能买不到，跌停时可能卖不出。'),
              h('div', { className: 'xh-rule' }, h('b', null, '手续费 0.1%'), '买入、卖出都按成交金额收取，没有其他税费。'),
              h('div', { className: 'xh-rule' }, h('b', null, '分红与除息'), '每 60 个交易日（第 60、120、180……日）收盘结算时，持有股票就有现金分红；当天收盘价就按每股分红除息下调，所以除息造成的下跌不是亏损，分红也不是凭空多出来的钱。'),
              h('div', { className: 'xh-rule' }, h('b', null, '交易方向'), '默认仅做多；勾选“启用杠杆”或“启用做空”后，交易台会解锁相应功能，具体规则见交易台提示和知识卡。'),
              h('div', { className: 'xh-rule' }, h('b', null, '基金组合'), '4 只基金按当日参考净值成交，不冲击股价；申购、赎回各收 0.1% 手续费，管理费 0.002%/日已含在净值里；T+1，单笔最少申购 100 份，不能加杠杆或做空。')
            )
          ),
          h(
            'div',
            { className: 'xh-guide-block' },
            h('h4', null, '几个可能会问的问题'),
            h(
              'ul',
              null,
              h('li', null, h('b', null, '为什么我的股票还没卖，账户就显示亏损？'), '持仓按当前价计算浮动盈亏。价格在变，浮盈浮亏就跟着变；只有卖出（或拿到分红）才真正兑现。'),
              h('li', null, h('b', null, '为什么同样买 10 手，价格会越买越高？'), '你的买单要吃掉卖盘，成交均价会高于下单价之前的价位。订单相对流通盘越大，冲击和滑点越明显。'),
              h('li', null, h('b', null, '基金和直接买股票有什么不同？'), '基金是把一篮子股票打包成份额，净值随整个组合涨跌，不用自己挑单只公司；但行业或市场下跌时，基金也会一起跌。基金按参考净值成交，不冲击股价，也不能加杠杆或做空。'),
              h('li', null, h('b', null, '如果我真的买下流通盘的 70%，为什么不一定赚钱？'), '你只是把筹码从别人手里接过来，成交价被自己推高了；如果估值太高、行业景气退潮，或者你想卖出时没人接，价格会跌。集中持股要承担流动性和判断风险。'),
              h('li', null, h('b', null, '无限时间或自定交易日怎么结束？'), '有限天数走到最后一天会自动结算；无限模式随时可以点顶栏“结束游戏”。确认后立即按当时最新价结算成绩单并归档，之后不能继续交易，但可以看报告和重新开始。')
            )
          ),
          h(
            'div',
            { className: 'xh-ingame' },
            h('div', { className: 'xh-eyebrow' }, '关于真实市场'),
            h('p', null, '这是一款教学模拟游戏：所有公司、价格、新闻都是虚拟的，不构成任何投资建议。真实市场的规则更复杂，也有更多不确定性。')
          )
        ),
        h(
          'div',
          { className: 'xh-modal-foot' },
          h('div', { className: 'xh-foot-note' }, '建议先读第 1 个月的两张知识卡，再用 1–10 手小单试第一笔交易。'),
          h(
            'div',
            { className: 'xh-foot-actions' },
            onOpenLearn
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'xh-btn',
                    onClick: () => {
                      onOpenLearn()
                    },
                  },
                  h(IconBook, { size: 14 }),
                  '去读知识卡'
                )
              : null,
            h('button', { type: 'button', className: 'xh-btn xh-btn-primary', onClick: onClose }, h(IconCheck, { size: 14 }), '开始探索')
          )
        )
      )
    }

    function FinishModal({ view, error, onClose, onConfirm }) {
      const [submitting, setSubmitting] = useState(false)
      const [localError, setLocalError] = useState('')
      const playing = view.status === 'playing'

      async function confirm() {
        setLocalError('')
        setSubmitting(true)
        let ok = false
        try {
          ok = await onConfirm()
        } finally {
          setSubmitting(false)
        }
        if (ok) onClose()
      }

      return h(
        Modal,
        { size: 'sm', onClose: onClose, busy: submitting, labelledBy: 'xh-finish-title' },
        h(
          'div',
          { className: 'xh-modal-head' },
          h(
            'div',
            { className: 'xh-modal-titles' },
            h('div', { className: 'xh-eyebrow' }, '结束本局'),
            h('h2', { className: 'xh-modal-title', id: 'xh-finish-title' }, '现在结束这局游戏吗？')
          ),
          h(ModalCloseButton, { onClose: onClose, label: '关闭结束游戏弹窗', disabled: submitting })
        ),
        h(
          'div',
          { className: 'xh-modal-body' },
          h('p', { style: { margin: '0 0 11px', fontSize: 12.5, lineHeight: 1.8, color: 'var(--dsw-alias-label-secondary)' } }, '结束后本局就不能再交易或收盘了。'),
          h(
            'div',
            { className: 'xh-finish-summary' },
            h('div', { className: 'xh-finish-row' }, h('span', null, '当前交易日'), h('strong', null, '第 ' + view.currentDay + ' 个交易日')),
            h('div', { className: 'xh-finish-row' }, h('span', null, '当前总资产'), h('strong', null, fmtMoney(view.totalAssets))),
            h('div', { className: 'xh-finish-row' }, h('span', null, '累计收益'), h('strong', { className: toneClass(view.totalReturnPct) }, fmtPct(view.totalReturnPct))),
            view.debt > 0 ? h('div', { className: 'xh-finish-row' }, h('span', null, '融资负债'), h('strong', null, fmtMoney(view.debt))) : null,
            view.shortCollateral > 0 ? h('div', { className: 'xh-finish-row' }, h('span', null, '空头担保品'), h('strong', null, fmtMoney(view.shortCollateral))) : null
          ),
          h(
            'p',
            { style: { margin: '11px 0 0', fontSize: 12, lineHeight: 1.8, color: 'var(--dsw-alias-label-secondary)' } },
            '确认后会立刻按当前最新价结算成绩单，标记为“主动结束于第 ' + view.currentDay + ' 日”，并自动存入“报告档案”。旧对局的报告不会丢失。'
          ),
          localError || error
            ? h('div', { className: 'xh-error-banner', role: 'alert', style: { marginTop: 11, marginBottom: 0 } }, h('span', { className: 'xh-error-text' }, localError || error))
            : null
        ),
        h(
          'div',
          { className: 'xh-modal-foot' },
          h('div', { className: 'xh-foot-note' }, '结束后仍可查看报告与档案，也能重新开始。'),
          h(
            'div',
            { className: 'xh-foot-actions' },
            h('button', { type: 'button', className: 'xh-btn', onClick: onClose, disabled: submitting }, '再想想'),
            h(
              'button',
              { type: 'button', className: 'xh-btn xh-btn-primary', onClick: confirm, disabled: submitting || !playing },
              submitting ? h('span', { className: 'xh-spinner', style: { width: 13, height: 13, borderWidth: 1.5 } }) : h(IconCheck, { size: 14 }),
              submitting ? '正在结算…' : '确认结束 · 按当前价结算'
            )
          )
        )
      )
    }

    /* ------------------------------------------------------------------ 重新开始弹窗 */

    function ResetModal({ view, meta, error, onClose, onConfirm }) {
      const [mode, setMode] = useState('random')
      const [seedText, setSeedText] = useState('')
      const [localError, setLocalError] = useState('')
      const [submitting, setSubmitting] = useState(false)
      const [leverage, setLeverage] = useState(false)
      const [short, setShort] = useState(false)
      const [infinite, setInfinite] = useState(false)
      const [cardsManual, setCardsManual] = useState(false)
      const [daysText, setDaysText] = useState('120')
      const existing = Boolean(view)
      const unlocked = Boolean(meta && meta.optionsUnlocked)
      const defaultDays = Number(meta && meta.defaultDays) || 120
      const minDays = Number(meta && meta.minDays) || 1
      const maxDays = Number(meta && meta.maxDays) || 1000
      const cardsChecked = infinite ? true : cardsManual

      async function confirm() {
        let seed
        if (mode === 'custom') {
          const trimmed = seedText.trim()
          if (!/^\d+$/.test(trimmed)) {
            setLocalError('种子需要是正整数，例如 12345 或 20261221。')
            return
          }
          const n = Number(trimmed)
          if (!Number.isSafeInteger(n) || n < 1 || n > 4294967295) {
            setLocalError('种子需要是 1 到 4294967295 之间的整数，例如 12345。')
            return
          }
          seed = n
        }
        let days = defaultDays
        if (unlocked && !infinite) {
          const trimmedDays = String(daysText).trim()
          if (!/^\d+$/.test(trimmedDays)) {
            setLocalError('交易日需要是 ' + minDays + ' 到 ' + maxDays + ' 之间的整数，例如 120。')
            return
          }
          days = Number(trimmedDays)
          if (!Number.isSafeInteger(days) || days < minDays || days > maxDays) {
            setLocalError('交易日需要是 ' + minDays + ' 到 ' + maxDays + ' 之间的整数，例如 120。')
            return
          }
        }
        let options
        if (unlocked) {
          const isDefault = !leverage && !short && !infinite && !cardsChecked && days === defaultDays
          if (!isDefault) {
            options = { leverage: leverage, short: short, infinite: infinite, cardsUnlocked: cardsChecked, days: infinite ? defaultDays : days }
          }
        }
        setLocalError('')
        setSubmitting(true)
        let ok = false
        try {
          ok = await onConfirm(seed, options)
        } finally {
          setSubmitting(false)
        }
        if (ok) onClose()
      }

      const optDisabled = submitting || !unlocked

      return h(
        Modal,
        { size: 'sm', onClose: onClose, busy: submitting, labelledBy: 'xh-reset-title' },
        h(
          'div',
          { className: 'xh-modal-head' },
          h(
            'div',
            { className: 'xh-modal-titles' },
            h('div', { className: 'xh-eyebrow' }, existing ? '重新开始' : '开始新的一局'),
            h('h2', { className: 'xh-modal-title', id: 'xh-reset-title' }, existing ? '要重新开始一局吗？' : '开始新的一局')
          ),
          h(ModalCloseButton, { onClose: onClose, label: '关闭重新开始弹窗', disabled: submitting })
        ),
        h(
          'div',
          { className: 'xh-modal-body' },
          existing
            ? h(
                'p',
                { className: 'xh-style-note', style: { margin: '0 0 12px', fontSize: 12.5, lineHeight: 1.8, color: 'var(--dsw-alias-label-secondary)' } },
                '新的一局会覆盖当前存档（',
                view.status === 'finished' ? '已结束的本局成绩单' : '已进行到第 ' + view.currentDay + ' 个交易日，资产 ' + fmtMoney(view.totalAssets),
                '），覆盖后无法恢复。旧对局的报告仍可在“报告档案”里查看。'
              )
            : null,
          h(
            'div',
            { className: 'xh-seg', role: 'tablist', 'aria-label': '选择初始行情的种子方式' },
            h(
              'button',
              { type: 'button', role: 'tab', 'aria-selected': mode === 'random', className: cx('xh-seg-btn', mode === 'random' && 'is-active'), onClick: () => { setMode('random'); setLocalError('') }, disabled: submitting, style: mode === 'random' ? { background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)' } : null },
              '随机行情'
            ),
            h(
              'button',
              { type: 'button', role: 'tab', 'aria-selected': mode === 'custom', className: cx('xh-seg-btn', mode === 'custom' && 'is-active'), onClick: () => { setMode('custom'); setLocalError('') }, disabled: submitting, style: mode === 'custom' ? { background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)' } : null },
              '指定种子'
            )
          ),
          mode === 'custom'
            ? h(
                'div',
                { style: { marginTop: 10 } },
                h('input', {
                  className: 'xh-seed-input',
                  style: { width: '100%', height: 40, marginTop: 2 },
                  type: 'text',
                  inputMode: 'numeric',
                  placeholder: '输入整数种子，例如 12345',
                  value: seedText,
                  onChange: (event) => { setSeedText(String(event.target.value || '').slice(0, 24)); setLocalError('') },
                  disabled: submitting,
                  'aria-label': '行情种子',
                  autoFocus: true,
                }),
                h('p', { style: { margin: '6px 0 0', fontSize: 11, lineHeight: 1.7, color: 'var(--dsw-alias-label-secondary)' } }, '同一个种子 + 同样的操作，会得到同一段行情，适合和同学比一比。行情确定，结果仍会因买卖而不同。')
              )
            : h('p', { style: { margin: '10px 0 0', fontSize: 11, lineHeight: 1.7, color: 'var(--dsw-alias-label-secondary)' } }, '随机选一个全新的初始行情。每局仍然有规律可循，只是不会重复。'),
          h(
            'div',
            { className: 'xh-reset-options' },
            h('div', { className: 'xh-eyebrow', style: { marginBottom: 7 } }, '玩法选项'),
            h(
              'div',
              { className: 'xh-opt-grid' },
              h(
                'label',
                { className: cx('xh-opt-check', !unlocked && 'is-locked'), title: '做多时可以借入资金，可选 2× / 3× / 5× 杠杆' },
                h('input', { type: 'checkbox', 'data-opt': 'leverage', checked: unlocked && leverage, onChange: (event) => setLeverage(Boolean(event.target.checked)), disabled: optDisabled }),
                h('span', null, '启用杠杆')
              ),
              h(
                'label',
                { className: cx('xh-opt-check', !unlocked && 'is-locked'), title: '先卖后买，冻结 100% 保证金；股价上涨会亏损' },
                h('input', { type: 'checkbox', 'data-opt': 'short', checked: unlocked && short, onChange: (event) => setShort(Boolean(event.target.checked)), disabled: optDisabled }),
                h('span', null, '启用做空')
              ),
              h(
                'label',
                { className: cx('xh-opt-check', !unlocked && 'is-locked'), title: '不用等到对应月份，开局就能读全部 12 张知识卡' },
                h('input', { type: 'checkbox', 'data-opt': 'cards', checked: unlocked && cardsChecked, onChange: (event) => { if (!infinite) setCardsManual(Boolean(event.target.checked)) }, disabled: optDisabled || infinite }),
                h('span', null, '查阅知识卡无需解锁')
              )
            ),
            h(
              'div',
              { className: 'xh-days-row' },
              h('label', { htmlFor: 'xh-reset-days' }, '交易日：'),
              h('input', {
                id: 'xh-reset-days',
                className: 'xh-days-input',
                type: 'text',
                inputMode: 'numeric',
                value: infinite ? '∞' : daysText,
                onChange: (event) => { setDaysText(String(event.target.value || '').replace(/[^\d]/g, '').slice(0, 4)); setLocalError('') },
                disabled: optDisabled || infinite,
                'aria-label': '交易日数量',
                placeholder: String(defaultDays),
              }),
              h('span', { className: 'xh-days-unit' }, '日'),
              h(
                'label',
                { className: cx('xh-opt-check', 'xh-infinite-check', !unlocked && 'is-locked') },
                h('input', { type: 'checkbox', 'data-opt': 'infinite', checked: unlocked && infinite, onChange: (event) => setInfinite(Boolean(event.target.checked)), disabled: optDisabled }),
                h('span', null, '无限')
              )
            ),
            !unlocked
              ? h(
                  'div',
                  { className: 'xh-opt-lock', role: 'note' },
                  h(IconLock, { size: 13 }),
                  h('span', null, '完成第一局后解锁。第一局固定为 120 个交易日、只做多、无杠杆、知识卡按月份解锁。')
                )
              : h(
                  'p',
                  { className: 'xh-opt-note' },
                  '默认什么都不选：120 个交易日、只做多、无杠杆、知识卡按月份解锁。玩法只对即将开始的新一局生效；无限模式会一直继续、保留每 20 日的月报，并自动让你可读全部知识卡。'
                )
          ),
            h('p', { style: { margin: '9px 0 0', fontSize: 11, lineHeight: 1.7, color: 'var(--dsw-alias-label-secondary)' } }, '你仍然拿 50 万元虚拟资金，从第 1 个交易日开始；此前的操作记录、知识卡已读与报告会重新开始。'),
          localError || error
            ? h('div', { className: 'xh-error-banner', role: 'alert', style: { marginTop: 11, marginBottom: 0 } }, h('span', { className: 'xh-error-text' }, localError || error))
            : null
        ),
        h(
          'div',
          { className: 'xh-modal-foot' },
          h('div', { className: 'xh-foot-note' }, '这只是模拟游戏，不涉及真实资金。'),
          h(
            'div',
            { className: 'xh-foot-actions' },
            h('button', { type: 'button', className: 'xh-btn', onClick: onClose, disabled: submitting }, '取消'),
            h(
              'button',
              { type: 'button', className: 'xh-btn xh-btn-danger', onClick: confirm, disabled: submitting },
              submitting ? h('span', { className: 'xh-spinner', style: { width: 13, height: 13, borderWidth: 1.5 } }) : h(IconRefresh, { size: 14 }),
              submitting ? '正在生成新行情…' : existing ? '覆盖存档 · 重新开始' : '开始新的一局'
            )
          )
        )
      )
    }

    /* ================================================================== 学习 */

    function LearnTab({ view, onOpenArticle }) {
      const chapters = view.curriculum || []
      const lastChapterMonth = chapters.reduce((max, c) => Math.max(max, c.month), 1)
      const currentMonth = Math.min(view.month || 1, lastChapterMonth)
      const [activeMonth, setActiveMonth] = useState(currentMonth)
      useEffect(() => {
        setActiveMonth(currentMonth)
      }, [currentMonth])
      const unlocked = chapters.filter((c) => c.unlocked)
      const chapter = chapters.find((c) => c.unlocked && c.month === activeMonth) || chapters.find((c) => c.month === currentMonth) || chapters[0]
      if (!chapter) {
        return h('div', { className: 'xh-empty' }, h('b', null, '知识卡暂时没有加载出来'), h('div', null, '刷新页面或重新打开插件后再试试。'))
      }
      const locked = chapters.filter((c) => !c.unlocked)
      const readInChapter = chapter.cards.filter((c) => c.read).length
      const totalRead = (view.readCards || []).length
      const totalCards = chapters.reduce((sum, c) => sum + c.cards.length, 0)
      const rules = [
        ['一手 = 100 股', '买入必须是 100 股的整数倍；卖出时也按整手卖。'],
        ['T+1 交收', '今天买入的股票，下一个交易日才能卖出。当天买的不能当天卖。'],
        ['涨跌停 ±10%', '单日价格最多涨跌 10%。封板时，买单或卖单可能排不上队。'],
        ['手续费 0.1%', '买入、卖出都按成交金额收取；频繁买卖会悄悄累积成本。'],
        ['你也是市场', '大额买卖会吃掉卖盘或买盘，推动股价；单子越大，价格冲击通常越明显。'],
        ['分红与除息', '公司把现金分给股东，分红到账；当天收盘价会按每股分红除息下调。'],
      ]
      if (view.rules && view.rules.leverageEnabled) {
        rules.push(['融资杠杆', '买入时可选杠杆倍数放大盈亏；融资按日计息，维持担保比例太低会被强制平仓。'])
      }
      if (view.rules && view.rules.shortEnabled) {
        rules.push(['做空交易', '先借券卖出、等价格跌了再买回还券；价格上涨会亏钱，保证金不足也可能被强制平仓。'])
      }
      return h(
        'div',
        { className: 'xh-learn' },
        h(
          'div',
          { className: 'xh-learn-top' },
          h(
            'div',
            null,
            h('h3', { className: 'xh-learn-month' }, '第 ' + chapter.month + ' 月 · ' + chapter.title),
            h('p', { className: 'xh-learn-tagline' }, chapter.tagline)
          ),
          h('span', { className: 'xh-progress-pill' }, h(IconBook, { size: 13 }), '本月已读 ' + readInChapter + ' / ' + chapter.cards.length + ' · 全课 ' + totalRead + ' / ' + totalCards)
        ),
        h('p', { className: 'xh-learn-intro' }, chapter.intro),
        unlocked.length > 1
          ? h(
              'div',
              { className: 'xh-rtabs', role: 'tablist', 'aria-label': '选择学习月份' },
              unlocked.map((c) => {
                const unread = c.cards.filter((x) => !x.read).length
                return h(
                  'button',
                  {
                    key: c.month,
                    type: 'button',
                    role: 'tab',
                    'aria-selected': c.month === chapter.month,
                    className: cx('xh-rtab', c.month === chapter.month && 'is-active'),
                    onClick: () => setActiveMonth(c.month),
                  },
                  '第 ' + c.month + ' 月' + (unread > 0 ? ' · ' + unread + ' 张未读' : '')
                )
              })
            )
          : null,
        h(
          'div',
          { className: 'xh-card-grid' },
          chapter.cards.map((card, idx) =>
            h(
              'button',
              {
                key: card.id,
                type: 'button',
                className: 'xh-lesson',
                onClick: () => onOpenArticle({ chapter, card }),
                'aria-label': '打开知识卡：' + card.title + (card.read ? '（已读）' : '（未读）'),
              },
              h(
                'div',
                { className: 'xh-lesson-top' },
                h('span', { className: 'xh-lesson-num' }, '知识卡 ' + String(idx + 1).padStart(2, '0')),
                h('span', { className: cx('xh-read-flag', card.read && 'is-done') }, card.read ? h(IconCheck, { size: 11 }) : null, card.read ? '已读' : '未读 · 约 ' + (card.minutes || 3) + ' 分钟')
              ),
              h('h4', { className: 'xh-lesson-title' }, card.title),
              h('p', { className: 'xh-lesson-preview' }, (card.body && card.body[0]) || card.takeaway || ''),
              h('span', { className: 'xh-lesson-foot' }, card.read ? '再读一遍' : '打开知识卡', h(IconArrowRight, { size: 12 }))
            )
          )
        ),
        locked.length
          ? h(
              'div',
              { className: 'xh-chapter' },
              locked.map((c) =>
                h(
                  'div',
                  { key: c.month, className: 'xh-chapter-locked' },
                  h('span', null, h(IconLock, { size: 13, style: { verticalAlign: '-2px', marginRight: 6 } }), '第 ' + c.month + ' 月 · ' + c.title + '：' + c.tagline),
                  h('span', null, '进入第 ' + c.month + ' 月后解锁')
                )
              )
            )
          : null,
        h(
          'div',
          { className: 'xh-rules' },
          h('h4', null, '规则速查'),
          h(
            'div',
            { className: 'xh-rules-grid' },
            rules.map((r) => h('div', { key: r[0], className: 'xh-rule' }, h('b', null, r[0]), r[1]))
          )
        )
      )
    }

    /* ================================================================== 持仓 */

    function HoldingsTab({ view, onSelect }) {
      const held = view.stocks.filter((s) => s.shares > 0 || s.shortShares > 0)
      const floatPnl = round2(held.reduce((sum, s) => sum + (s.pnl || 0) + (s.shortPnl || 0), 0))
      const shortPnl = round2(held.reduce((sum, s) => sum + (s.shortPnl || 0), 0))
      const hasShort = held.some((s) => s.shortShares > 0)
      const fundHeld = (view.funds || []).filter((f) => f.units > 0.005)
      const fundPnl = round2(fundHeld.reduce((sum, f) => sum + (f.pnl || 0), 0))
      const emptyTitle = view.rules && view.rules.shortEnabled ? '你还没有持仓、空头或基金' : '你还没有持仓或基金'
      if (!held.length && !fundHeld.length) {
        return h(
          'div',
          { className: 'xh-empty' },
          h('div', { className: 'xh-empty-icon' }, h(IconWallet, { size: 22 })),
          h('b', null, emptyTitle),
            h('div', null, '去上面的行情列表点一只股票，在右侧交易台买入' + (view.rules && view.rules.shortEnabled ? '或做空' : '') + '；想先试试基金，可以点页面上方的“基金 · 组合”用少量金额申购。第一笔不必急，先熟悉规则。')
        )
      }
      return h(
        'div',
        null,
        h(
          'div',
          { className: 'xh-holdings-summary' },
          h('span', null, '持仓市值', h('b', null, fmtMoney(view.holdingsValue))),
          h('span', null, '持仓浮动盈亏', h('b', { className: toneClass(floatPnl) }, fmtSignedMoney(floatPnl))),
          view.debt > 0.005 ? h('span', null, '融资负债', h('b', null, fmtMoney(view.debt))) : null,
          view.shortCollateral > 0.005 ? h('span', null, '空头担保', h('b', null, fmtMoney(view.shortCollateral))) : null,
          hasShort ? h('span', null, '空头浮盈', h('b', { className: toneClass(shortPnl) }, fmtSignedMoney(shortPnl))) : null,
          view.fundValue > 0.005 ? h('span', null, '基金市值', h('b', null, fmtMoney(view.fundValue))) : null,
          view.fundValue > 0.005 ? h('span', null, '基金浮动盈亏', h('b', { className: toneClass(fundPnl) }, fmtSignedMoney(fundPnl))) : null,
          h('span', null, '已实现盈亏', h('b', { className: toneClass(view.realizedPnl) }, fmtSignedMoney(view.realizedPnl))),
          h('span', null, '累计分红', h('b', null, fmtMoney(view.dividendsReceived)))
        ),
        h(
          'div',
          { className: 'xh-holding-list' },
          held.map((s) => {
            const lotSize = view.trading.lotSize
            const isMajor = s.ownershipPct >= view.trading.majorHolderPct
            return h(
              'button',
              { key: s.code, type: 'button', className: 'xh-holding-item', onClick: () => onSelect(s.code), title: '查看 ' + s.name + ' 的走势并继续交易' },
              h(
                'div',
                { className: 'xh-holding-main' },
                h(
                  'div',
                  { className: 'xh-holding-name' },
                  s.name,
                  h('span', { className: 'xh-muted', style: { fontSize: 10.5, fontWeight: 400 } }, s.code),
                  isMajor
                    ? h('span', { className: 'xh-tag xh-tag-brand' }, '大股东')
                    : s.shares > 0 && s.ownershipPct >= 30
                      ? h('span', { className: 'xh-tag' }, '持股 ' + s.ownershipPct.toFixed(1) + '%')
                      : null,
                  s.shares > 0 && s.debt > 0.005 ? h('span', { className: 'xh-tag' }, '融资 ' + s.leverage.toFixed(1) + '×') : null,
                  s.shortShares > 0 ? h('span', { className: 'xh-tag' }, '空头') : null
                ),
                s.shares > 0
                  ? h(
                      'div',
                      { className: 'xh-holding-pos' },
                      h(
                        'div',
                        { className: 'xh-holding-sub' },
                        '持有 ' + fmtLots(s.shares / lotSize) + ' 手 · 成本 ' + fmtPrice(s.avgCost) + ' · 现价 ' + fmtPrice(s.price) + ' · 可卖 ' + fmtShares(s.availableShares) + ' 股' + (s.debt > 0.005 ? ' · 融资负债 ' + fmtMoney(s.debt) + ' · 保证金 ' + fmtMoney(s.margin) : '')
                      ),
                      h(
                        'div',
                        { className: 'xh-holding-nums' },
                        h('div', { className: 'xh-holding-num' }, '市值', h('b', null, fmtMoney(s.marketValue))),
                        h(
                          'div',
                          { className: 'xh-holding-num' },
                          '浮动盈亏',
                          h('b', { className: toneClass(s.pnl) }, fmtSignedMoney(s.pnl), ' ', h('span', { style: { fontSize: 10.5, fontWeight: 500 } }, fmtPct(s.pnlPct)))
                        ),
                        h('div', { className: 'xh-holding-num' }, '今日涨跌', h('b', { className: toneClass(s.changePct) }, fmtPct(s.changePct))),
                        h('div', { className: 'xh-holding-num' }, '持仓占比', h('b', null, s.ownershipPct.toFixed(2) + '%'))
                      )
                    )
                  : null,
                s.shortShares > 0
                  ? h(
                      'div',
                      { className: 'xh-holding-pos xh-holding-short' },
                      h(
                        'div',
                        { className: 'xh-holding-sub' },
                        '做空 ' + fmtLots(s.shortShares / lotSize) + ' 手 · 开仓均价 ' + fmtPrice(s.shortAvgPrice) + ' · 现价 ' + fmtPrice(s.price) + ' · 可还券 ' + fmtShares(s.shortSellable) + ' 股'
                      ),
                      h(
                        'div',
                        { className: 'xh-holding-nums' },
                        h('div', { className: 'xh-holding-num' }, '空头担保', h('b', null, fmtMoney(s.shortMargin))),
                        h(
                          'div',
                          { className: 'xh-holding-num' },
                          '空头浮盈',
                          h('b', { className: toneClass(s.shortPnl) }, fmtSignedMoney(s.shortPnl), ' ', h('span', { style: { fontSize: 10.5, fontWeight: 500 } }, fmtPct(s.shortPnlPct)))
                        ),
                        h('div', { className: 'xh-holding-num' }, '空头权益', h('b', null, fmtMoney(s.shortEquity))),
                        h('div', { className: 'xh-holding-num' }, '今日涨跌', h('b', { className: toneClass(s.changePct) }, fmtPct(s.changePct)))
                      )
                    )
                  : null
              )
            )
          })
        ),
        fundHeld.length
          ? h(
              'div',
              { className: 'xh-fund-hold-list' },
              fundHeld.map((f) =>
                h(
                  'div',
                  { key: f.code, className: 'xh-fund-hold' },
                  h(
                    'div',
                    { className: 'xh-holding-main' },
                    h(
                      'div',
                      { className: 'xh-holding-name' },
                      f.name,
                      h('span', { className: 'xh-muted', style: { fontSize: 10.5, fontWeight: 400 } }, f.code),
                      h('span', { className: 'xh-tag' }, '基金')
                    ),
                    h(
                      'div',
                      { className: 'xh-holding-sub' },
                      '持有 ' + fmtMoney(f.marketValue) + ' · 份额 ' + f.units.toFixed(2) + ' 份 · 成本 ' + f.avgCost.toFixed(4) + ' · 参考净值 ' + f.nav.toFixed(4) + ' · 可赎回 ' + f.sellableUnits.toFixed(2) + ' 份'
                    ),
                    h(
                      'div',
                      { className: 'xh-holding-nums' },
                      h(
                        'div',
                        { className: 'xh-holding-num' },
                        '浮动盈亏',
                        h('b', { className: toneClass(f.pnl) }, fmtSignedMoney(f.pnl), ' ', h('span', { style: { fontSize: 10.5, fontWeight: 500 } }, fmtPct(f.pnlPct)))
                      ),
                      h('div', { className: 'xh-holding-num' }, '今日涨跌', h('b', { className: toneClass(f.changePct) }, fmtPct(f.changePct))),
                      h('div', { className: 'xh-holding-num' }, '持有占比', h('b', null, view.totalAssets > 0 ? ((f.marketValue / view.totalAssets) * 100).toFixed(1) + '%' : '0.0%'))
                    )
                  )
                )
              )
            )
          : null,
        view.status === 'finished'
          ? h('p', { className: 'xh-muted', style: { fontSize: 11, lineHeight: 1.7, margin: '11px 0 0' } }, '本局已结束，持仓、空头和基金都按结束时的最新价格或参考净值计算市值。')
          : h('p', { className: 'xh-muted', style: { fontSize: 11, lineHeight: 1.7, margin: '11px 0 0' } }, '点任意一行，可以跳到上面的行情区看它的 K 线和走势。')
      )
    }

    /* ================================================================== 基金 */

    function FundTab({ view, busy, onSubmit }) {
      const funds = view.funds || []
      const [code, setCode] = useState(funds[0] ? funds[0].code : '')
      const [side, setSide] = useState('buy')
      const [amount, setAmount] = useState('1000')
      const [units, setUnits] = useState('')
      const [localError, setLocalError] = useState('')

      useEffect(() => {
        if (funds.length && !funds.some((f) => f.code === code)) setCode(funds[0].code)
      }, [funds, code])

      const selected = funds.find((f) => f.code === code) || funds[0]
      if (!selected) {
        return h('div', { className: 'xh-empty' }, h('div', { className: 'xh-empty-icon' }, h(IconTrend, { size: 22 })), h('b', null, '基金还没准备好'), h('div', null, '刷新一下页面再看看；这一局的股票交易不受影响。'))
      }

      const playing = view.status === 'playing'
      const locked = !!busy || !playing
      const minUnits = view.trading.fundMinUnits || 100
      const feeRate = (view.trading.fundFeeRatePct || 0.1) / 100
      const minAmount = round2(minUnits * selected.nav)
      const sellable = round2(selected.sellableUnits || 0)

      let preview = null
      let previewError = ''
      if (!playing) {
        previewError = '本局已经结束，基金也按结束时的参考净值计入成绩单，不能再申购或赎回。'
      } else if (side === 'buy') {
        const raw = Number(amount)
        if (amount.trim() === '') previewError = '输入想申购的金额。'
        else if (!Number.isFinite(raw) || raw <= 0) previewError = '请输入大于 0 的申购金额。'
        else {
          const requested = round2(raw)
          const boughtUnits = Math.floor((requested / selected.nav + 1e-9) * 100) / 100
          if (!(boughtUnits >= minUnits)) {
            previewError = '单笔最少申购 ' + minUnits + ' 份（按当前净值约 ' + fmtMoney(minAmount) + '，不含手续费）。'
          } else {
            const gross = round2(boughtUnits * selected.nav)
            const fee = round2(gross * feeRate)
            const total = round2(gross + fee)
            if (total > view.cash + 1e-9) {
              previewError = '可用现金不足：这笔申购含手续费共需 ' + fmtMoney(total) + '，当前可用 ' + fmtMoney(view.cash) + '。'
            } else {
              preview = { kind: 'buy', units: boughtUnits, gross, fee, total, cashAfter: round2(view.cash - total) }
            }
          }
        }
      } else {
        const raw = Number(units)
        if (!(selected.units > 0.005)) previewError = '你还没有持有 ' + selected.name + '。'
        else if (units.trim() === '') previewError = '输入想赎回的份额，或者点上面的“全部”。'
        else if (!Number.isFinite(raw) || raw <= 0) previewError = '请输入大于 0 的赎回份额。'
        else {
          const wanted = round2(raw)
          if (wanted > selected.units + 1e-9) previewError = '你只持有 ' + selected.units.toFixed(2) + ' 份 ' + selected.name + '，不能赎回 ' + wanted.toFixed(2) + ' 份。'
          else if (wanted > sellable + 1e-9) previewError = '今天申购的份额要下一个交易日才能赎回（T+1）；当前可赎回 ' + sellable.toFixed(2) + ' 份。'
          else {
            const gross = round2(wanted * selected.nav)
            const fee = round2(gross * feeRate)
            const proceeds = round2(gross - fee)
            const costRemoved = round2(selected.costTotal * (wanted / selected.units))
            const realizedPnl = round2(proceeds - costRemoved)
            preview = { kind: 'sell', units: wanted, gross, fee, proceeds, realizedPnl, cashAfter: round2(view.cash + proceeds) }
          }
        }
      }

      const chooseFund = (nextCode) => {
        setCode(nextCode)
        setUnits('')
        setLocalError('')
      }

      const chooseSide = (nextSide) => {
        setSide(nextSide)
        setLocalError('')
        if (nextSide === 'sell') {
          const f = funds.find((x) => x.code === selected.code)
          if (f && f.sellableUnits > 0) setUnits(String(f.sellableUnits))
          else setUnits('')
        }
      }

      const handleSubmit = async (event) => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        if (locked || !preview || previewError) {
          if (previewError) setLocalError(previewError)
          return
        }
        setLocalError('')
        const payload = side === 'buy'
          ? { action: 'buy', code: selected.code, amount: round2(Number(amount)) }
          : { action: 'sell', code: selected.code, units: round2(Number(units)) }
        await onSubmit(payload)
      }

      const quickAmounts = [1000, 5000, 10000]
      const quickSells = [
        ['全部', sellable],
        ['1/2', round2(sellable / 2)],
        ['1/4', round2(sellable / 4)],
      ]
      const submitLabel = side === 'buy'
        ? (preview ? '申购 ' + preview.units.toFixed(2) + ' 份 · 预计扣款 ' + fmtMoney(preview.total) : '申购')
        : (preview ? '赎回 ' + preview.units.toFixed(2) + ' 份 · 预计到账 ' + fmtMoney(preview.proceeds) : '赎回')

      return h(
        'div',
        { className: 'xh-fund' },
        h('p', { className: 'xh-tab-lead' }, '基金是把一篮子股票打包在一起：买基金等于同时持有一组公司，净值随这一篮子的表现涨跌。这里不能给基金加杠杆或做空，也不会因为你的申购赎回直接改变任何一只股票的价格。'),
        h(
          'div',
          { className: 'xh-fund-grid', role: 'list', 'aria-label': '基金列表' },
          funds.map((f) =>
            h(
              'button',
              {
                key: f.code,
                type: 'button',
                role: 'listitem',
                'data-fund': f.code,
                'aria-pressed': f.code === selected.code,
                className: cx('xh-fund-card', f.code === selected.code && 'is-selected'),
                onClick: () => chooseFund(f.code),
              },
              h(
                'div',
                { className: 'xh-fund-card-top' },
                h('span', { className: 'xh-fund-name' }, f.name),
                f.units > 0.005 ? h('span', { className: 'xh-fund-badge' }, '持有') : null
              ),
              h('span', { className: 'xh-fund-code' }, f.code + ' · ' + (f.kind === 'index' ? '宽基指数' : '行业组合')),
              h('div', { className: 'xh-fund-nav-row' }, h('strong', { className: 'xh-fund-nav' }, f.nav.toFixed(4)), h(ChangeChip, { value: f.changePct })),
              h('div', { className: 'xh-fund-spark' }, h(Sparkline, { bars: (f.history || []).slice(-22).map((p) => ({ close: p.nav })), trend: f.changePct })),
              h('span', { className: 'xh-fund-card-meta' }, f.units > 0.005 ? '持有 ' + fmtMoney(f.marketValue) + ' · 浮盈 ' + fmtSignedMoney(f.pnl) : '成立以来 ' + fmtPct(f.totalReturnPct))
            )
          )
        ),
        h(
          'div',
          { className: 'xh-fund-work' },
          h(
            'div',
            { className: 'xh-fund-panel xh-fund-about' },
            h(
              'div',
              { className: 'xh-fund-detail-head' },
              h(
                'div',
                null,
                h('div', { className: 'xh-fund-eyebrow' }, selected.code + ' · ' + (selected.kind === 'index' ? '宽基指数基金' : '行业主题基金')),
                h('h4', { className: 'xh-fund-title' }, selected.name),
                h('div', { className: 'xh-fund-tagline' }, selected.tagline)
              ),
              h('div', { className: 'xh-fund-quote' }, h('strong', null, selected.nav.toFixed(4)), h('span', null, '参考净值'), h(ChangeChip, { value: selected.changePct }))
            ),
            h('p', { className: 'xh-fund-desc' }, selected.desc),
            h(
              'div',
              { className: 'xh-fund-members' },
              h('span', { className: 'xh-fund-members-label' }, '这一篮子装着'),
              (selected.members || []).map((m) => h('span', { key: m.code, className: 'xh-fund-member' }, m.name + (m.weight ? ' · ' + m.weight : '')))
            ),
            h(
              'div',
              { className: 'xh-fund-meta' },
              h('div', null, '交易方式：按当日参考净值申购/赎回；今天申购的份额要下一个交易日才能赎回（T+1）。'),
              h('div', null, '费用：申购和赎回各按成交金额 ' + (view.trading.fundFeeRatePct || 0.1) + '% 收取手续费；管理费 ' + (view.trading.fundManagementFeeDailyPct || 0.002) + '%/日，已经按日从净值里扣除。'),
              h('div', null, '单笔最少申购 ' + minUnits + ' 份；赎回没有最低份额限制。基金不占用股票交易的杠杆或做空额度，也不计入股票成交额。')
            ),
            selected.units > 0.005
              ? h(
                  'div',
                  { className: 'xh-fund-holding' },
                  h('div', { className: 'xh-fund-holding-title' }, '你持有的 ' + selected.shortName),
                  h(
                    'div',
                    { className: 'xh-fund-holding-grid' },
                    h('span', null, '持有份额', h('b', null, selected.units.toFixed(2) + ' 份')),
                    h('span', null, '参考市值', h('b', null, fmtMoney(selected.marketValue))),
                    h('span', null, '持有成本', h('b', null, selected.avgCost.toFixed(4))),
                    h('span', null, '浮动盈亏', h('b', { className: toneClass(selected.pnl) }, fmtSignedMoney(selected.pnl) + '（' + fmtPct(selected.pnlPct) + '）')),
                    h('span', null, '可赎回', h('b', null, sellable.toFixed(2) + ' 份')),
                    h('span', null, '今日涨跌', h('b', { className: toneClass(selected.changePct) }, fmtPct(selected.changePct)))
                  )
                )
              : h('div', { className: 'xh-fund-holding xh-fund-holding-empty' }, '你还没有持有这只基金。可以先小额申购 1000 元，观察它和单只股票有什么不同。')
          ),
          h(
            'form',
            { className: 'xh-fund-panel xh-fund-trade', onSubmit: handleSubmit, noValidate: true },
            h(
              'div',
              { className: 'xh-trade-head' },
              h('div', null, h('h4', { className: 'xh-fund-trade-title' }, '申购 / 赎回'), h('div', { className: 'xh-watch-sub' }, '按参考净值成交 · 不冲击股价')),
              h('div', { className: 'xh-trade-quote' }, h('strong', null, fmtMoney(view.cash)), h('span', { className: 'xh-fund-cash-label' }, '可用现金'))
            ),
            h(
              'div',
              { className: 'xh-seg', role: 'tablist', 'aria-label': '选择基金操作' },
              h('button', { type: 'button', role: 'tab', 'aria-selected': side === 'buy', 'data-fund-side': 'buy', className: cx('xh-seg-btn', 'is-buy', side === 'buy' && 'is-active'), onClick: () => chooseSide('buy'), disabled: locked }, '申购'),
              h('button', { type: 'button', role: 'tab', 'aria-selected': side === 'sell', 'data-fund-side': 'sell', className: cx('xh-seg-btn', 'is-sell', side === 'sell' && 'is-active'), onClick: () => chooseSide('sell'), disabled: locked }, '赎回')
            ),
            h(
              'div',
              { className: 'xh-lots-top' },
              h('label', { htmlFor: side === 'buy' ? 'xh-fund-amount' : 'xh-fund-units' }, side === 'buy' ? '申购金额' : '赎回份额'),
              h('span', { className: 'xh-fund-limit' }, side === 'buy' ? '最少 ' + minUnits + ' 份 · 约 ' + fmtMoney(minAmount) : '可赎回 ' + sellable.toFixed(2) + ' 份')
            ),
            h(
              'div',
              { className: 'xh-lots-row' },
              h('input', {
                id: side === 'buy' ? 'xh-fund-amount' : 'xh-fund-units',
                className: 'xh-lots-input',
                type: 'text',
                inputMode: 'decimal',
                autoComplete: 'off',
                value: side === 'buy' ? amount : units,
                onChange: (event) => { setLocalError(''); if (side === 'buy') setAmount(event.target.value); else setUnits(event.target.value) },
                disabled: locked,
                placeholder: side === 'buy' ? '例如 1000' : '输入份额',
                'aria-label': side === 'buy' ? '申购金额（元）' : '赎回份额',
              }),
              h('span', { className: 'xh-lots-unit' }, side === 'buy' ? '元' : '份')
            ),
            h(
              'div',
              { className: 'xh-quick-row' },
              side === 'buy'
                ? quickAmounts.map((v) => h('button', { key: v, type: 'button', className: 'xh-quick-btn', 'data-fund-quick': 'amount-' + v, onClick: () => { setAmount(String(v)); setLocalError('') }, disabled: locked || v > view.cash + 1e-9 }, '¥' + v.toLocaleString('en-US')))
                : quickSells.map(([label, value]) => h('button', { key: label, type: 'button', className: 'xh-quick-btn', 'data-fund-quick': 'sell-' + label, onClick: () => { setUnits(String(value)); setLocalError('') }, disabled: locked || !(value > 0) }, label))
            ),
            previewError || localError
              ? h('div', { className: 'xh-preview' }, h('div', { className: 'xh-prev-row xh-prev-err' }, h('span', null, '还不能提交'), h('span', null, localError || previewError)))
              : preview
                ? h(
                    'div',
                    { className: 'xh-preview' },
                    h('div', { className: 'xh-prev-row' }, h('span', null, '参考净值'), h('span', null, selected.nav.toFixed(4) + '（' + fmtPct(selected.changePct) + '）')),
                    preview.kind === 'buy'
                      ? h(
                          React.Fragment,
                          null,
                          h('div', { className: 'xh-prev-row' }, h('span', null, '预计成交份额'), h('span', null, preview.units.toFixed(2) + ' 份')),
                          h('div', { className: 'xh-prev-row' }, h('span', null, '成交金额'), h('span', null, fmtMoney(preview.gross))),
                          h('div', { className: 'xh-prev-row' }, h('span', null, '手续费（' + (view.trading.fundFeeRatePct || 0.1) + '%）'), h('span', null, fmtMoney(preview.fee))),
                          h('div', { className: 'xh-prev-row xh-prev-strong' }, h('span', null, '预计扣款'), h('span', null, '−' + fmtMoney(preview.total))),
                          h('div', { className: 'xh-prev-row' }, h('span', null, '申购后可用现金'), h('span', null, fmtMoney(preview.cashAfter))),
                          h('div', { className: 'xh-prev-hint' }, '单笔最少申购 ' + minUnits + ' 份；今天申购的份额要下一个交易日才能赎回（T+1）。实际成交以提交时的参考净值为准。')
                        )
                      : h(
                          React.Fragment,
                          null,
                          h('div', { className: 'xh-prev-row' }, h('span', null, '成交金额'), h('span', null, fmtMoney(preview.gross))),
                          h('div', { className: 'xh-prev-row' }, h('span', null, '手续费（' + (view.trading.fundFeeRatePct || 0.1) + '%）'), h('span', null, fmtMoney(preview.fee))),
                          h('div', { className: 'xh-prev-row xh-prev-strong' }, h('span', null, '预计到账'), h('span', null, '+' + fmtMoney(preview.proceeds))),
                          h('div', { className: 'xh-prev-row' }, h('span', null, '本笔已实现盈亏'), h('span', { className: toneClass(preview.realizedPnl) }, fmtSignedMoney(preview.realizedPnl))),
                          h('div', { className: 'xh-prev-row' }, h('span', null, '赎回后可用现金'), h('span', null, fmtMoney(preview.cashAfter))),
                          h('div', { className: 'xh-prev-hint' }, '今天申购的份额要下一个交易日才能赎回（T+1）；按持有成本结算已实现盈亏，赎回同样不冲击股价。')
                        )
                  )
                : null,
            h('button', { type: 'submit', className: 'xh-btn xh-btn-primary xh-trade-submit xh-fund-submit', disabled: locked || !!previewError || !preview }, submitLabel),
            h('p', { className: 'xh-trade-rule' }, playing ? '基金不占用股票交易额度。管理费按日计提，已包含在参考净值里。' : '本局已结束：基金按结束时的参考净值计入成绩单，不能再交易。')
          )
        )
      )
    }

    /* ================================================================== 账本 */

    function LedgerTab({ view }) {
      const trades = view.trades || []
      if (!trades.length) {
        return h(
          'div',
          { className: 'xh-empty' },
          h('div', { className: 'xh-empty-icon' }, h(IconList, { size: 22 })),
          h('b', null, '还没有交易记录'),
          h('div', null, '你的每一笔买入、卖出、做空、买回还券、基金申购/赎回、部分成交和手续费都会记在这里。先做第一笔交易试试看吧。')
        )
      }
      return h(
        'div',
        null,
        h(
          'div',
          { className: 'xh-holdings-summary' },
          h('span', null, '成交笔数', h('b', null, view.totalTrades + ' 笔')),
          h('span', null, '累计手续费', h('b', null, fmtMoney(view.feesPaid))),
          h('span', null, '已实现盈亏', h('b', { className: toneClass(view.realizedPnl) }, fmtSignedMoney(view.realizedPnl))),
          h('span', null, '累计分红', h('b', null, fmtMoney(view.dividendsReceived)))
        ),
        h('p', { className: 'xh-tab-lead' }, '最新的一笔在最上面。买入/做空/基金申购记录现金流出，卖出/买回还券/基金赎回记录现金到账；平仓（卖出、买回还券、强制平仓）和基金赎回才会结算已实现盈亏。'),
        h(
          'div',
          { className: 'xh-ledger' },
          trades.map((t) => {
            if (t.kind === 'fund' || t.action === 'fund-buy' || t.action === 'fund-sell') {
              const isBuy = t.action === 'fund-buy'
              const cashDelta = round2(t.cashDelta || 0)
              const hasRealized = t.realizedPnl !== null && t.realizedPnl !== undefined
              return h(
                'div',
                { key: t.id, className: 'xh-trade-row' },
                h('span', { className: 'xh-trade-day' }, '第 ' + t.day + ' 日'),
                h('span', { className: cx('xh-side-pill', isBuy ? 'buy' : 'sell') }, isBuy ? '申购' : '赎回'),
                h(
                  'div',
                  { className: 'xh-trade-main' },
                  h(
                    'div',
                    { className: 'xh-trade-title' },
                    t.name,
                    h('span', { className: 'xh-muted', style: { fontWeight: 400, fontSize: 10.5 } }, t.code),
                    h('span', { className: 'xh-tag' }, '基金')
                  ),
                  h('div', { className: 'xh-trade-sub' }, '成交净值 ' + (t.nav || 0).toFixed(4) + ' · 成交份额 ' + (t.units || 0).toFixed(2) + ' 份 · 成交额 ' + fmtMoney(t.gross || 0) + ' · 手续费 ' + fmtMoney(t.fee || 0)),
                  h('div', { className: 'xh-trade-sub' }, '按参考净值成交，不直接冲击股价；也不计入股票成交额。')
                ),
                h(
                  'div',
                  { className: 'xh-trade-nums' },
                  h('b', null, (cashDelta >= 0 ? '+' : '−') + fmtMoney(Math.abs(cashDelta))),
                  h('span', { className: 'xh-muted' }, cashDelta >= 0 ? '现金到账' : '现金减少'),
                  hasRealized ? h('span', { style: { display: 'block', marginTop: 2 } }, h('span', { className: cx('xh-chip', toneClass(t.realizedPnl)) }, '已实现 ' + fmtSignedMoney(t.realizedPnl))) : null
                )
              )
            }
            const label = t.forced ? (t.action === 'cover' ? '强平还券' : '强平') : t.action === 'buy' ? '买入' : t.action === 'sell' ? '卖出' : t.action === 'short' ? '做空' : t.action === 'cover' ? '买回还券' : t.action
            const sideClass = t.action === 'buy' || t.action === 'cover' ? 'buy' : t.action === 'short' ? 'short' : 'sell'
            let cashDelta = t.total || 0
            if (t.action === 'buy' || t.action === 'short') cashDelta = -(t.total || 0)
            else if (t.action === 'sell' && t.forced) cashDelta = round2((t.total || 0) - (t.debtRepaid || 0))
            else if (t.action === 'cover') cashDelta = round2((t.collateralReleased || 0) - (t.total || 0))
            const cashLabel = cashDelta >= 0 ? (t.forced ? '还融资后到账' : '现金到账') : t.action === 'short' ? '现金减少 · 冻结保证金' : t.action === 'buy' ? '现金减少' : '现金支出'
            const hasRealized = t.realizedPnl !== null && t.realizedPnl !== undefined
            const extra = []
            if (t.leverage > 1) extra.push('融资 ' + fmtMoney(t.loanAmount || 0) + ' · 保证金 ' + fmtMoney(t.marginRequired || 0))
            else if (t.action === 'short') extra.push('冻结保证金 ' + fmtMoney(t.marginRequired || 0))
            else if (t.action === 'cover') extra.push('释放保证金 ' + fmtMoney(t.marginReleased || 0) + ' · 释放担保 ' + fmtMoney(t.collateralReleased || 0))
            if (t.forced) extra.push('强制平仓：' + (t.forcedReason || '维持保证金不足'))
            return h(
              'div',
              { key: t.id, className: 'xh-trade-row' },
              h('span', { className: 'xh-trade-day' }, '第 ' + t.day + ' 日'),
              h('span', { className: cx('xh-side-pill', sideClass) }, label),
              h(
                'div',
                { className: 'xh-trade-main' },
                h(
                  'div',
                  { className: 'xh-trade-title' },
                  t.name,
                  h('span', { className: 'xh-muted', style: { fontWeight: 400, fontSize: 10.5 } }, t.code),
                  t.partial ? h('span', { className: 'xh-tag', style: { color: 'var(--dsw-alias-state-warn-primary)' } }, '部分成交 ' + fmtLots(t.filledLots) + ' / ' + fmtLots(t.requestedLots) + ' 手') : null
                ),
                h('div', { className: 'xh-trade-sub' }, '成交均价 ' + fmtPrice(t.avgPrice) + ' · 成交额 ' + fmtMoney(t.gross) + ' · 手续费 ' + fmtMoney(t.fee)),
                h('div', { className: 'xh-trade-sub' }, '股价 ' + fmtPrice(t.priceBefore) + ' → ' + fmtPrice(t.priceAfter) + ' · ' + (t.impactNote || '这笔单子的冲击较小。')),
                extra.length ? h('div', { className: 'xh-trade-sub' }, extra.join(' · ')) : null
              ),
              h(
                'div',
                { className: 'xh-trade-nums' },
                h('b', null, (cashDelta >= 0 ? '+' : '−') + fmtMoney(Math.abs(cashDelta))),
                h('span', { className: 'xh-muted' }, cashLabel),
                hasRealized ? h('span', { style: { display: 'block', marginTop: 2 } }, h('span', { className: cx('xh-chip', toneClass(t.realizedPnl)) }, '已实现 ' + fmtSignedMoney(t.realizedPnl))) : null
              )
            )
          })
        )
      )
    }

    /* ================================================================== 成绩 */

    function ScoreCell({ label, value, tone }) {
      const color = tone === 'up' ? 'var(--dsw-alias-state-error-primary)' : tone === 'down' ? 'var(--dsw-alias-state-success-primary)' : undefined
      return h('div', { className: 'xh-score-cell' }, h('span', null, label), h('b', { style: color ? { color } : undefined }, value))
    }

    function ScoreTab({ view, onOpenFinal, onOpenMonthReport }) {
      const final = view.finalSummary
      const months = view.monthReports || []
      const rules = view.rules || {}
      const infinite = !!rules.infinite
      const finalDay = final ? (final.endedDay || view.finishedDay || view.currentDay) : 0
      const finalEndNote = final ? (final.endedBy === 'manual' ? '主动结束于第 ' + finalDay + ' 个交易日' : '第 ' + finalDay + ' 个交易日结束') : ''
      const monthsCount = infinite ? '已记录 ' + months.length + ' 份' : '共 ' + months.length + ' / ' + view.totalMonths + ' 份'
      const owned = view.stocks.filter((s) => s.shares > 0).sort((a, b) => b.ownershipPct - a.ownershipPct)
      const totalRead = (view.readCards || []).length
      const totalCards = (view.curriculum || []).reduce((sum, c) => sum + c.cards.length, 0)
      const majorTarget = view.trading.majorHolderPct
      return h(
        'div',
        null,
        final
          ? h(
              'div',
              { className: 'xh-month-hero' },
              h(
                'div',
                { className: 'xh-month-hero-top' },
                h('h3', null, finalEndNote + ' · 成绩单已生成'),
                h('button', { type: 'button', className: 'xh-btn xh-btn-sm xh-btn-primary', onClick: onOpenFinal }, h(IconTrophy, { size: 14 }), '查看完整成绩单')
              ),
              h('p', null, '你从 ' + fmtMoney(view.initialCash) + ' 出发，走到了 ' + fmtMoney(final.totalAssets) + '。累计收益 ' + fmtPct(final.totalReturnPct) + '，同期星海指数 ' + fmtPct(final.indexReturnPct) + '，超额收益 ' + fmtPct(final.excessReturnPct) + '。')
            )
          : infinite
            ? h(
                'div',
                { className: 'xh-month-hero' },
                h('div', { className: 'xh-month-hero-top' }, h('h3', null, '本局进度：已进行第 ' + view.currentDay + ' 个交易日（无限模式）'), h('span', { className: 'xh-tag' }, '无限 · 第 ' + view.month + ' 月')),
                h('p', null, '无限模式没有固定终点：可以一直收盘，也可以随时点顶栏“结束游戏”按最新价结算。每 20 个交易日仍会生成一份月度复盘。')
              )
            : h(
              'div',
              { className: 'xh-month-hero' },
              h('div', { className: 'xh-month-hero-top' }, h('h3', null, '本局进度：第 ' + view.currentDay + ' / ' + view.totalDays + ' 个交易日'), h('span', { className: 'xh-tag' }, view.month + ' / ' + view.totalMonths + ' 月')),
              h('p', null, '完成全部 ' + view.totalDays + ' 个交易日后，这里会出现你的完整成绩单。现在可以随时看看资产、回撤和知识卡进度。')
            ),
        h(
          'div',
          { className: 'xh-report-section' },
          h('div', { className: 'xh-report-h' }, h('h4', null, '关键数字'), h('span', null, '成本价口径 · 已含分红与手续费')),
          h(
            'div',
            { className: 'xh-score-grid' },
            h(ScoreCell, { label: '总资产', value: fmtMoney(view.totalAssets) }),
            h(ScoreCell, { label: '累计收益', value: fmtPct(view.totalReturnPct), tone: toneClass(view.totalReturnPct) }),
            h(ScoreCell, { label: '相对指数', value: fmtPct(view.excessReturnPct), tone: toneClass(view.excessReturnPct) }),
            h(ScoreCell, { label: '最大回撤', value: view.maxDrawdownPct > 0.005 ? '−' + view.maxDrawdownPct.toFixed(2) + '%' : '0.00%' })
          )
        ),
        h(
          'div',
          { className: 'xh-report-section' },
          h('div', { className: 'xh-report-h' }, h('h4', null, '月度复盘'), h('span', null, monthsCount)),
          months.length
            ? h(
                'div',
                { className: 'xh-report-list' },
                months.map((m, idx) =>
                  h(
                    'button',
                    { key: m.month, type: 'button', className: 'xh-report-link', onClick: () => onOpenMonthReport(idx), title: '打开第 ' + m.month + ' 月月报' },
                    h('span', null, '第 ' + m.month + ' 月 · ' + m.title, h('br'), h('small', null, '你 ' + fmtPct(m.monthReturnPct) + ' · 指数 ' + fmtPct(m.indexReturnPct) + ' · 超额 ' + fmtPct(m.excessReturnPct))),
                    h('span', { className: cx('xh-chip', toneClass(m.monthReturnPct)) }, fmtPct(m.monthReturnPct)),
                    h(IconArrowRight, { size: 14 })
                  )
                )
              )
            : h('p', { className: 'xh-muted', style: { fontSize: 11.5, lineHeight: 1.75, margin: '6px 0 0' } }, '还没有月报。第 20 个交易日收盘后，会生成第一份月度复盘。')
        ),
        h(
          'div',
          { className: 'xh-report-section' },
          h('div', { className: 'xh-report-h' }, h('h4', null, '大股东之路（长期彩蛋）'), h('span', null, '目标：单只股票流通盘的 ' + majorTarget + '%')),
          owned.length
            ? h(
                'div',
                { className: 'xh-stock-progress-list' },
                owned.map((s) => {
                  const isMajor = s.ownershipPct >= majorTarget
                  return h(
                    'div',
                    { key: s.code, className: 'xh-stock-progress' },
                    h('span', { className: 'xh-stock-progress-name' }, s.name),
                    h('div', { className: 'xh-stock-progress-track', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': majorTarget, 'aria-valuenow': s.ownershipPct, 'aria-label': s.name + ' 持股进度' }, h('div', { className: 'xh-stock-progress-fill', style: { width: Math.min(100, (s.ownershipPct / majorTarget) * 100) + '%' } })),
                    h('span', { className: cx('xh-stock-progress-val', isMajor && 'is-major') }, s.ownershipPct.toFixed(1) + '% / ' + majorTarget + '%' + (isMajor ? ' · 已达成' : ''))
                  )
                })
              )
              : h('p', { className: 'xh-muted', style: { fontSize: 11.5, lineHeight: 1.75, margin: '6px 0 0' } }, '买入并持有单只股票 ' + majorTarget + '% 的流通盘会获得“大股东”标记（长期彩蛋）。按 50 万本金，本局几乎达不到——最便宜的极光游戏也要 63,000 股、按初始价至少约 425 万元。第一版不模拟投票或额外分红；所有股东按持股数同比例分红。'),
              h('p', { className: 'xh-muted', style: { fontSize: 11.5, lineHeight: 1.75, margin: '6px 0 0' } }, '这是长期彩蛋目标：按 50 万本金，本局通常达不到 70%；第一版不模拟投票、额外分红等权益，所有股东按持股数同比例分红。')
        ),
        h(
          'div',
          { className: 'xh-report-section' },
          h('div', { className: 'xh-report-h' }, h('h4', null, '知识卡进度'), h('span', null, '已读 ' + totalRead + ' / ' + totalCards + ' 张')),
          h('p', { className: 'xh-muted', style: { fontSize: 11.5, lineHeight: 1.75, margin: '6px 0 0' } }, totalRead >= totalCards && totalCards > 0 ? '你已经读完这一局的所有知识卡。去“学习”页再读一遍，也许会有新的发现。' : (rules.cardsUnlocked ? '本局已开启“知识卡无需解锁”，六个月的 12 张知识卡现在都可以读。读一张只要几分钟，也会帮你更清楚自己为什么赚钱、为什么亏钱。' : '知识卡每月解锁一章。读一张只要几分钟，但会帮你更清楚自己为什么赚钱、为什么亏钱。'))
        )
      )
    }

    /* ================================================================== 报告 */

    function Kpi({ label, main, sub }) {
      return h('div', { className: 'xh-kpi' }, h('span', null, label), h('strong', null, main, sub ? h('small', null, sub) : null))
    }

    function DailyReport({ report, view, onPickStock, onOpenMonth, onOpenFinal }) {
      const rows = Object.keys(report.stocks || {})
        .map((code) => ({ ...report.stocks[code], stock: view.stocks.find((s) => s.code === code) }))
        .sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))
      const news = report.news || []
      const dividends = report.dividends || []
      const funds = report.funds || []
      const signedColor = toneClass(report.totalReturnPct) === 'up' ? 'var(--dsw-alias-state-error-primary)' : toneClass(report.totalReturnPct) === 'down' ? 'var(--dsw-alias-state-success-primary)' : undefined
      return h(
        'div',
        null,
        h(
          'div',
          { className: 'xh-report-kpis' },
          h(Kpi, { label: '星海指数', main: fmtPrice(report.index.value), sub: report.index.changePct > 0 ? '今日 +' + report.index.changePct.toFixed(2) + '%' : '今日 ' + report.index.changePct.toFixed(2) + '%' }),
          h(Kpi, { label: '你的总资产', main: fmtMoney(report.totalAssets), sub: '可用现金 ' + fmtMoney(report.cash) }),
          h(Kpi, { label: '累计收益', main: h('span', { style: { color: signedColor } }, fmtPct(report.totalReturnPct)), sub: '指数同期 ' + fmtPct(report.index.totalReturnPct) }),
          h(Kpi, { label: '市场温度', main: report.temperature.value + '°', sub: report.temperature.label + ' · ' + report.upCount + ' 涨 ' + report.downCount + ' 跌 ' + report.flatCount + ' 平' })
        ),
        h(
          'div',
          { className: 'xh-report-section' },
          h('div', { className: 'xh-report-h' }, h('h4', null, '今日新闻'), h('span', null, news.length ? '共 ' + news.length + ' 条 · 会改变情绪与预期' : '今天没有新消息')),
          news.length
            ? h(
                'div',
                { className: 'xh-news-list' },
                news.map((n, idx) =>
                  h(
                    'div',
                    { key: n.id || idx, className: cx('xh-news-item', n.tone === 'good' ? 'tone-good' : 'tone-bad') },
                    h('span', { className: 'xh-news-tone' }, n.tone === 'good' ? '利好' : '利空'),
                    h('div', { className: 'xh-news-body' }, h('strong', null, n.title), h('p', null, n.detail || ''))
                  )
                )
              )
            : h('p', { className: 'xh-muted', style: { fontSize: 11.5, lineHeight: 1.75, margin: '4px 0 0' } }, '今天没有新闻。价格主要跟着公司合理价值、市场情绪、行业热度和真实买卖走。')
        ),
        funds.length
          ? h(
              'div',
              { className: 'xh-report-section' },
              h('div', { className: 'xh-report-h' }, h('h4', null, '基金参考净值'), h('span', null, '一篮子组合 · 申购赎回不直接冲击股价')),
              h(
                'div',
                { className: 'xh-fund-review' },
                funds.map((f) =>
                  h(
                    'div',
                    { key: f.code, className: 'xh-fund-review-row' },
                    h(
                      'div',
                      { className: 'xh-fund-review-main' },
                      h('span', { className: 'xh-fund-review-name' }, f.name),
                      h('span', { className: 'xh-fund-review-code' }, f.code + ' · ' + (f.kind === 'index' ? '宽基指数' : '行业组合'))
                    ),
                    h('span', { className: 'xh-fund-review-nav' }, h('b', null, f.nav.toFixed(4)), h('span', null, '净值')),
                    h(ChangeChip, { value: f.changePct })
                  )
                )
              ),
              h('p', { className: 'xh-muted', style: { fontSize: 11, lineHeight: 1.75, margin: '7px 0 0' } }, '基金按参考净值成交，不直接在盘口吃掉个股的买卖盘。净值涨跌来自它篮子里的股票；基金有管理费，可以在页面上方的“基金 · 组合”里查看和申购。')
            )
          : null,
        dividends.length
          ? h(
              'div',
              { className: 'xh-dividend-box' },
              h('b', null, '今日分红到账'),
              '：今天是除息日。',
              dividends.map((d) => d.name + ' 每股派 ¥' + d.perShare.toFixed(2) + '，你持有 ' + fmtShares(d.shares) + ' 股，收到现金 ' + fmtMoney(d.amount) + '。').join(' '),
              ' 分红已经进入可用现金；同时股价按每股分红金额除息下调，所以除息造成的价格下跌并不等于你亏了这笔钱。'
            )
          : null,
        h(
          'div',
          { className: 'xh-report-section' },
          h('div', { className: 'xh-report-h' }, h('h4', null, '涨跌归因 · 点一只股票看看'), h('span', null, '按今日涨跌幅绝对值排序')),
          h(
            'div',
            { className: 'xh-reason-list' },
            rows.map((r) =>
              h(
                'button',
                { key: r.code, type: 'button', className: 'xh-reason-item', onClick: () => onPickStock(r.code), title: '关闭报告并查看 ' + r.name + ' 的行情与交易台' },
                h(
                  'div',
                  { className: 'xh-reason-top' },
                  h(
                    'span',
                    { className: 'xh-reason-name' },
                    r.name,
                    h('em', null, r.code),
                    r.limitHit === 'up' ? h('span', { className: 'xh-tag', style: { color: 'var(--dsw-alias-state-error-primary)' } }, '涨停') : null,
                    r.limitHit === 'down' ? h('span', { className: 'xh-tag', style: { color: 'var(--dsw-alias-state-success-primary)' } }, '跌停') : null,
                    r.dividendPerShare > 0 ? h('span', { className: 'xh-tag' }, '除息 ¥' + r.dividendPerShare.toFixed(2)) : null
                  ),
                  h(
                    'span',
                    { className: 'xh-reason-badges' },
                    r.playerImpactPct !== undefined && Math.abs(r.playerImpactPct) >= 0.01
                      ? h('span', { className: 'xh-tag xh-tag-brand', title: '你的买卖对今天这只股票价格的贡献；不含手续费' }, '你的订单 ' + fmtPct(r.playerImpactPct))
                      : null,
                    h(ChangeChip, { value: r.changePct })
                  )
                ),
                h('p', { className: 'xh-reason-text' }, r.reason || '今天没有特别突出的单一消息。')
              )
            )
          )
        ),
        report.isMonthEnd
          ? h(
              'div',
              { className: 'xh-review-q' },
              h('b', null, report.isFinalDay ? '最后一月收官' : '本月收官'),
              h(
                'div',
                null,
                report.isFinalDay ? '第 ' + report.day + ' 个交易日已经收盘，本局成绩单已生成。' : '第 ' + report.month + ' 月结束了，月度复盘已经生成。',
                h(
                  'div',
                  { style: { marginTop: 7 } },
                  h(
                    'button',
                    { type: 'button', className: 'xh-btn xh-btn-sm xh-btn-primary', onClick: report.isFinalDay ? onOpenFinal : onOpenMonth },
                    report.isFinalDay ? '查看本局成绩单' : '查看第 ' + report.month + ' 月月报',
                    h(IconArrowRight, { size: 13 })
                  )
                )
              )
            )
          : null
      )
    }

    function MonthReport({ report, view, onOpenLearn, onOpenFinal }) {
      const chapter = (view.curriculum || []).find((c) => c.month === report.month)
      const unread = report.unreadCards || []
      const fundMonthly = report.fundMonthly || []
      const latestMonth = (view.monthReports || []).reduce((max, m) => Math.max(max, m.month), 0)
      const isFinalMonthReport = !!(view.finalSummary && report.month === latestMonth)
      const isLastChapter = report.month >= 6
      const endingNote = isFinalMonthReport
        ? '第 ' + (view.finalSummary.endedDay || view.finishedDay || report.endDay) + ' 个交易日，这一局的旅程到这里结束了。'
        : isLastChapter
          ? '官方六章知识卡已经结束；之后每 20 个交易日仍会生成月报，可以继续用复盘问题检验自己的交易。'
          : report.nextMonthTitle
            ? '下个月将进入第 ' + (report.month + 1) + ' 月：' + report.nextMonthTitle + '。新的主题知识卡也会同步解锁。'
            : '这一局到这里告一段落。'
      return h(
        'div',
        null,
        h(
          'div',
          { className: 'xh-month-hero' },
          h(
            'div',
            { className: 'xh-month-hero-top' },
            h('div', null, h('div', { className: 'xh-eyebrow' }, '第 ' + report.month + ' 月 · 第 ' + report.startDay + '–' + report.endDay + ' 个交易日'), h('h3', null, report.title)),
            h('span', { className: cx('xh-chip', toneClass(report.monthReturnPct)) }, '本月 ' + fmtPct(report.monthReturnPct))
          ),
          h('p', null, report.tagline)
        ),
        h(
          'div',
          { className: 'xh-report-kpis' },
          h(Kpi, { label: '本月收益', main: h(ChangeChip, { value: report.monthReturnPct }), sub: '月初资产 → 月底 ' + fmtMoney(report.totalAssets) }),
          h(Kpi, { label: '指数同月', main: h(ChangeChip, { value: report.indexReturnPct }), sub: '星海综合指数' }),
          h(Kpi, { label: '超额收益', main: h(ChangeChip, { value: report.excessReturnPct }), sub: '你 − 指数' }),
          h(Kpi, { label: '月内最大回撤', main: h('span', { style: { color: report.maxDrawdownPct > 0.005 ? 'var(--dsw-alias-state-success-primary)' : undefined } }, report.maxDrawdownPct > 0.005 ? '−' + report.maxDrawdownPct.toFixed(2) + '%' : '0.00%'), sub: '从月内高点的最大回落' })
        ),
        h(
          'div',
          { className: 'xh-holdings-summary' },
          h('span', null, '月底总资产', h('b', null, fmtMoney(report.totalAssets))),
          h('span', null, '本月交易', h('b', null, report.monthTrades + ' 笔')),
          h('span', null, '手续费', h('b', null, fmtMoney(report.monthFees))),
          h('span', null, '分红', h('b', null, fmtMoney(report.monthDividends))),
          h('span', null, '可用现金', h('b', null, fmtMoney(report.cash))),
          report.fundValue !== undefined ? h('span', null, '基金市值', h('b', null, fmtMoney(report.fundValue))) : null
        ),
        h(
          'div',
          { className: 'xh-report-section' },
          h('div', { className: 'xh-report-h' }, h('h4', null, '本月个股涨跌榜'), h('span', null, '已把分红计入收益 · 共 9 只')),
          report.best && report.worst
            ? h('p', { className: 'xh-tab-lead', style: { marginBottom: 8 } }, '本月最强：' + report.best.name + ' ' + fmtPct(report.best.returnPct) + '；最弱：' + report.worst.name + ' ' + fmtPct(report.worst.returnPct) + '。同样的市场里，不同公司的命运可以差很多。')
            : null,
          h(
            'div',
            { className: 'xh-rank-list' },
            (report.stockMonthly || []).map((s, idx) =>
              h(
                'div',
                { key: s.code, className: 'xh-rank-row' },
                h('span', { className: 'xh-rank-index' }, String(idx + 1).padStart(2, '0')),
                h('span', { className: 'xh-rank-name' }, s.name, h('span', { className: 'xh-muted', style: { fontWeight: 400, fontSize: 10, marginLeft: 6 } }, s.code + ' · ' + fmtPrice(s.price))),
                h('span', { className: cx('xh-chip', toneClass(s.returnPct)) }, fmtPct(s.returnPct))
              )
            )
          )
        ),
        fundMonthly.length
          ? h(
              'div',
              { className: 'xh-report-section' },
              h('div', { className: 'xh-report-h' }, h('h4', null, '本月基金表现'), h('span', null, '组合一篮子 · 与单只股票对比看看')),
              h(
                'div',
                { className: 'xh-fund-review' },
                fundMonthly.map((f) =>
                  h(
                    'div',
                    { key: f.code, className: 'xh-fund-review-row' },
                    h(
                      'div',
                      { className: 'xh-fund-review-main' },
                      h('span', { className: 'xh-fund-review-name' }, f.name),
                      h('span', { className: 'xh-fund-review-code' }, f.code + ' · ' + (f.kind === 'index' ? '宽基指数' : '行业组合'))
                    ),
                    h('span', { className: 'xh-fund-review-nav' }, h('b', null, f.nav.toFixed(4)), h('span', null, '月末净值')),
                    h(ChangeChip, { value: f.returnPct })
                  )
                )
              ),
              h('p', { className: 'xh-muted', style: { fontSize: 11, lineHeight: 1.75, margin: '7px 0 0' } }, '基金收益按“月末净值 ÷ 上月末净值 − 1”计算，已扣除按日计提的管理费；还没有算你申购赎回的手续费和买卖时点。')
            )
          : null,
        h('div', { className: 'xh-review-q' }, h('b', null, '想一想'), h('div', null, report.reviewQuestion || '这个月，你做对了什么？又犯了什么错？')),
        chapter
          ? h(
              'div',
              { className: 'xh-report-section' },
              h('div', { className: 'xh-report-h' }, h('h4', null, '本月知识卡'), h('span', null, unread.length ? '还有 ' + unread.length + ' 张未读' : '本章已读完')),
              unread.length
                ? h(
                    'div',
                    null,
                    h('p', { className: 'xh-tab-lead', style: { marginBottom: 8 } }, '还没读：' + unread.map((c) => '《' + c.title + '》').join('、') + '。花几分钟读完，再进入下个月，会更有方向。'),
                    report.month === view.month && onOpenLearn
                      ? h('button', { type: 'button', className: 'xh-btn xh-btn-sm', onClick: onOpenLearn }, h(IconBook, { size: 14 }), '去读本月知识卡')
                      : null
                  )
                : h('p', { className: 'xh-tab-lead', style: { marginBottom: 0 } }, '这一章的知识卡已经全部读完。你可以在“学习”页随时再读一遍。')
            )
          : null,
        h(
          'div',
          { className: 'xh-review-q' },
          h('b', null, isFinalMonthReport ? '旅程终点' : isLastChapter ? '继续观察' : '下月预告'),
          h(
            'div',
            null,
            endingNote,
            isFinalMonthReport && onOpenFinal
              ? h('div', { style: { marginTop: 7 } }, h('button', { type: 'button', className: 'xh-btn xh-btn-sm xh-btn-primary', onClick: onOpenFinal }, h(IconTrophy, { size: 14 }), '查看本局成绩单'))
              : null
          )
        )
      )
    }

    function FinalReport({ view, summary }) {
      const s = summary
      const months = view.monthReports || []
      const tone = toneClass(s.totalReturnPct)
      const color = tone === 'up' ? 'var(--dsw-alias-state-error-primary)' : tone === 'down' ? 'var(--dsw-alias-state-success-primary)' : undefined
      const best = s.bestTrade
      const worst = s.worstTrade
      const hasSells = s.closedSellCount > 0
      const hasShort = (view.trades || []).some((t) => t.action === 'short' || t.action === 'cover')
      const endedDay = s.endedDay || view.finishedDay || view.totalDays
      const customRun = !!s.infinite || (view.totalDays !== null && view.totalDays !== 120) || (s.endedBy === 'manual' && endedDay !== 120)
      const monthsTitle = customRun ? '月度轨迹' : '六个月的轨迹'
      const monthsSub = s.infinite ? '每 20 个交易日一份复盘' : (view.rules && view.rules.cardsUnlocked ? '每月一份复盘' : '每月一个学习主题')
      const reviewHeading = hasShort ? '平仓交易回顾' : '卖出交易回顾'
      const reviewLabel = '共 ' + s.closedSellCount + ' 笔已结算' + (hasShort ? '平仓' : '卖出')
      const reviewNote = hasShort ? '已实现盈亏只统计已经卖出或买回还券的部分；还没平掉的持仓按期末最新价计入总资产，不在上面重复计算。' : '已实现盈亏只统计已经卖出的部分；还没卖出的持仓按期末收盘价计入总资产，不在上面重复计算。'
      const fundsHeld = (view.funds || []).filter((f) => f.units > 0.005)
      return h(
        'div',
        null,
        h(
          'div',
          { className: 'xh-final-hero' },
          h('div', { className: 'xh-eyebrow' }, (s.endedBy === 'manual' ? '主动结束于第 ' : '第 ') + endedDay + ' 个交易日 · 本局成绩单'),
          h('div', { className: 'xh-final-score', style: color ? { color } : undefined }, fmtPct(s.totalReturnPct)),
          h('div', { className: 'xh-final-verdict' }, '期末总资产 ' + fmtMoney(s.totalAssets) + ' · 同期星海指数 ' + fmtPct(s.indexReturnPct) + ' · 超额收益 ' + fmtPct(s.excessReturnPct) + '。收益率 =（期末总资产 − 初始 ' + fmtMoney(view.initialCash) + '）÷ 初始资金。')
        ),
        h(
          'div',
          { className: 'xh-score-grid' },
          h(ScoreCell, { label: '总资产', value: fmtMoney(s.totalAssets) }),
          h(ScoreCell, { label: '累计收益', value: fmtPct(s.totalReturnPct), tone: toneClass(s.totalReturnPct) }),
          h(ScoreCell, { label: '指数同期', value: fmtPct(s.indexReturnPct), tone: toneClass(s.indexReturnPct) }),
          h(ScoreCell, { label: '超额收益', value: fmtPct(s.excessReturnPct), tone: toneClass(s.excessReturnPct) }),
          h(ScoreCell, { label: '最大回撤', value: s.maxDrawdownPct > 0.005 ? '−' + s.maxDrawdownPct.toFixed(2) + '%' : '0.00%' }),
          h(ScoreCell, { label: '成交笔数', value: s.totalTrades + ' 笔' }),
          h(ScoreCell, { label: '累计手续费', value: fmtMoney(s.feesPaid) }),
          h(ScoreCell, { label: '累计分红', value: fmtMoney(s.dividendsReceived) }),
          h(ScoreCell, { label: '已实现盈亏', value: fmtSignedMoney(s.realizedPnl), tone: toneClass(s.realizedPnl) }),
          h(ScoreCell, { label: '已读知识卡', value: s.readCardCount + ' / ' + s.totalCards }),
          h(ScoreCell, { label: '盈利的卖出', value: s.winSellCount + ' 笔' }),
          h(ScoreCell, { label: '亏损的卖出', value: s.loseSellCount + ' 笔' })
        ),
        h(
          'div',
          { className: 'xh-comment-box' },
          h('p', null, h('b', null, '风格点评：'), s.styleComment),
          h('p', null, h('b', null, '这一局的提醒：'), s.lesson)
        ),
        hasSells
          ? h(
              'div',
              { className: 'xh-report-section' },
              h('div', { className: 'xh-report-h' }, h('h4', null, reviewHeading), h('span', null, reviewLabel)),
              h(
                'div',
                { className: 'xh-comment-box', style: { marginTop: 0 } },
                best && best.realizedPnl !== null && best.realizedPnl !== undefined
                  ? h('p', null, h('b', null, '已实现盈亏最高的一笔：'), best.name + '（' + best.code + '），' + fmtSignedMoney(best.realizedPnl) + '。')
                  : null,
                worst && worst.realizedPnl !== null && worst.realizedPnl !== undefined
                  ? h('p', null, h('b', null, '已实现盈亏最低的一笔：'), worst.name + '（' + worst.code + '），' + fmtSignedMoney(worst.realizedPnl) + '。')
                  : null,
                h('p', { className: 'xh-muted', style: { fontSize: 11, margin: 0 } }, reviewNote)
              )
            )
          : h('p', { className: 'xh-muted', style: { fontSize: 11.5, lineHeight: 1.75, margin: '11px 0 0' } }, hasShort ? '这一局没有已结算的平仓交易，所以还没有已实现盈亏可以回顾。' : '这一局没有已结算的卖出交易，所以还没有已实现盈亏可以回顾。'),
        months.length
          ? h(
              'div',
              { className: 'xh-report-section' },
              h('div', { className: 'xh-report-h' }, h('h4', null, monthsTitle), h('span', null, monthsSub)),
              h(
                'div',
                { className: 'xh-rank-list' },
                months.map((m, idx) =>
                  h(
                    'div',
                    { key: m.month, className: 'xh-rank-row' },
                    h('span', { className: 'xh-rank-index' }, String(idx + 1).padStart(2, '0')),
                    h('span', { className: 'xh-rank-name' }, '第 ' + m.month + ' 月 · ' + m.title),
                    h('span', { className: 'xh-muted', style: { fontSize: 10.5, whiteSpace: 'nowrap' } }, '超额 ' + fmtPct(m.excessReturnPct) + ' '),
                    h('span', { className: cx('xh-chip', toneClass(m.monthReturnPct)) }, fmtPct(m.monthReturnPct))
                  )
                )
              )
            )
          : null,
        view.majorHolders && view.majorHolders.length
          ? h('div', { className: 'xh-comment-box' }, h('p', null, h('b', null, '大股东成就：'), '你成为了 ' + view.majorHolders.map((m) => m.name + '（持股 ' + m.ownershipPct.toFixed(1) + '%）').join('、') + ' 的大股东。'))
          : null,
        fundsHeld.length
          ? h(
              'div',
              { className: 'xh-report-section' },
              h('div', { className: 'xh-report-h' }, h('h4', null, '基金持仓（期末）'), h('span', null, '按结束时参考净值估值 · 基金市值 ' + fmtMoney(view.fundValue || 0))),
              h(
                'div',
                { className: 'xh-fund-review' },
                fundsHeld.map((f) =>
                  h(
                    'div',
                    { key: f.code, className: 'xh-fund-review-row' },
                    h(
                      'div',
                      { className: 'xh-fund-review-main' },
                      h('span', { className: 'xh-fund-review-name' }, f.name),
                      h('span', { className: 'xh-fund-review-code' }, f.units.toFixed(2) + ' 份 · 成本 ' + fmtMoney(f.costTotal) + ' · 净值 ' + f.nav.toFixed(4))
                    ),
                    h('span', { className: 'xh-fund-review-nav' }, h('b', null, fmtMoney(f.marketValue)), h('span', { className: toneClass(f.pnl) }, fmtSignedMoney(f.pnl) + '（' + fmtPct(f.pnlPct) + '）')),
                    h('span', { className: 'xh-tag' }, '持有')
                  )
                )
              ),
              h('p', { className: 'xh-muted', style: { fontSize: 11, lineHeight: 1.75, margin: '7px 0 0' } }, '基金申购、赎回和管理费都已经反映在期末可用现金和基金市值中。')
            )
          : null,
        h('p', { className: 'xh-muted', style: { fontSize: 10.5, lineHeight: 1.7, margin: '13px 0 0' } }, '本局种子：' + s.seed + '。重新开始时输入同一个种子，就可以再走一遍同一段初始行情——但你的每个决定仍然会改变后面的故事。')
      )
    }

    /* ------------------------------------------------------------------ 报告档案 */

    function archiveTime(value) {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return '—'
      const p = (n) => String(n).padStart(2, '0')
      return date.getFullYear() + '-' + p(date.getMonth() + 1) + '-' + p(date.getDate()) + ' ' + p(date.getHours()) + ':' + p(date.getMinutes())
    }

    function ArchiveTab({ view }) {
      const [data, setData] = useState(null)
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState('')
      const [selectedId, setSelectedId] = useState('')
      const [report, setReport] = useState(null)
      const [reportLoading, setReportLoading] = useState('')
      const [reportError, setReportError] = useState('')
      const [copied, setCopied] = useState('')
      const reportTick =
        (view && view.lastReport ? view.lastReport.day : 0) +
        ':' +
        (view && view.monthReports ? view.monthReports.length : 0) +
        ':' +
        (view && view.finalSummary ? 'f' : '')

      const load = useCallback(async () => {
        setLoading(true)
        setError('')
        try {
          const payload = await apiRequest('/archive')
          const games = payload && Array.isArray(payload.games) ? payload.games : []
          setData({ dir: (payload && payload.dir) || '', currentGameId: (payload && payload.currentGameId) || '', games })
          setSelectedId((prev) => {
            if (prev && games.some((g) => g.id === prev)) return prev
            const current = games.find((g) => g.current)
            return current ? current.id : games[0] ? games[0].id : ''
          })
        } catch (err) {
          setError((err && err.message) || '读取报告档案失败，请稍后再试。')
        } finally {
          setLoading(false)
        }
      }, [])

      useEffect(() => {
        load()
      }, [load, reportTick])

      const games = data ? data.games : []
      const selected = games.find((g) => g.id === selectedId) || null
      const pickGame = (id) => {
        setSelectedId(id)
        setReport(null)
        setReportError('')
      }
      const openArchiveReport = async (item) => {
        if (!selected || reportLoading) return
        setReportError('')
        setReportLoading(item.file)
        try {
          const payload = await apiRequest('/archive/report?game=' + encodeURIComponent(selected.id) + '&file=' + encodeURIComponent(item.file))
          if (!payload || typeof payload.text !== 'string') throw new Error('报告内容没有返回完整数据。')
          setReport({ gameId: selected.id, file: item.file, label: item.label || payload.label || item.file, kind: item.kind, text: payload.text })
        } catch (err) {
          setReportError((err && err.message) || '读取这份报告失败，请稍后再试。')
        } finally {
          setReportLoading('')
        }
      }
      const copyPath = async () => {
        if (!data || !data.dir || !navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') return
        try {
          await navigator.clipboard.writeText(data.dir)
          setCopied(data.dir)
          window.setTimeout(() => setCopied(''), 1800)
        } catch (err) {
          /* 复制失败时用户仍可手动选中路径 */
        }
      }
      const kindLabel = (kind) => (kind === 'final' ? '成绩单' : kind === 'monthly' ? '月报' : '日报')

      return h(
        'div',
        { className: 'xh-archive' },
        h(
          'div',
          { className: 'xh-archive-top' },
          h(
            'div',
            { className: 'xh-archive-intro' },
            h('div', { className: 'xh-archive-title' }, h(IconList, { size: 16 }), '报告档案'),
            h('div', { className: 'xh-archive-desc' }, '每一局的日报、月报和成绩单都会自动保存到工作区里的专门文件夹；重新开始新的一局也不会删除旧报告。')
          ),
          h(
            'button',
            { type: 'button', className: 'xh-btn xh-btn-sm', onClick: load, disabled: loading },
            h(IconRefresh, { size: 13 }),
            loading ? '正在刷新…' : '刷新档案'
          )
        ),
        h(
          'div',
          { className: 'xh-archive-path-row' },
          h('span', { className: 'xh-archive-path-label' }, '工作区归档位置'),
          h('code', { className: 'xh-archive-path' }, data && data.dir ? data.dir : '读取中…'),
          data && data.dir
            ? h('button', { type: 'button', className: 'xh-archive-copy', onClick: copyPath, title: '复制归档文件夹路径' }, copied ? '已复制' : '复制路径')
            : null
        ),
        error
          ? h(
              'div',
              { className: 'xh-error-banner', role: 'alert' },
              h(IconInfo, { size: 16, style: { flex: '0 0 auto', marginTop: 2 } }),
              h('span', { className: 'xh-error-text' }, error),
              h('button', { type: 'button', className: 'xh-btn xh-btn-sm', onClick: load }, '重试')
            )
          : null,
        loading && !data
          ? h(
              'div',
              { className: 'xh-empty' },
              h('span', { className: 'xh-spinner xh-archive-spinner' }),
              h('div', null, '正在读取报告档案…')
            )
          : !games.length
            ? h(
                'div',
                { className: 'xh-empty xh-archive-empty' },
                h('div', { className: 'xh-empty-icon' }, h(IconBook, { size: 21 })),
                h('b', null, '还没有归档报告'),
                h('div', null, '完成第一次收盘后，日报会自动保存到工作区；每 20 个交易日追加月报，走到最后一日或主动结束时会生成成绩单。重新开始新的一局不会删除旧报告。')
              )
            : h(
                'div',
                { className: 'xh-archive-grid' },
                h(
                  'div',
                  { className: 'xh-archive-games', role: 'tablist', 'aria-label': '选择一局旧报告' },
                  h('div', { className: 'xh-archive-col-title' }, '对局记录（' + games.length + '）'),
                  games.map((g) =>
                    h(
                      'button',
                      {
                        key: g.id,
                        type: 'button',
                        role: 'tab',
                        'aria-selected': selectedId === g.id,
                        'data-archive-game': g.id,
                        className: cx('xh-archive-game', selectedId === g.id && 'is-active'),
                        onClick: () => pickGame(g.id),
                      },
                      h(
                        'div',
                        { className: 'xh-archive-game-top' },
                        h('span', { className: 'xh-archive-game-title' }, g.current ? '当前对局' : '历史对局'),
                        g.current ? h('span', { className: 'xh-chip xh-archive-current-pill' }, '当前') : null,
                        h('span', { className: 'xh-chip' }, g.finished ? '已结束' : '未结束')
                      ),
                      h('div', { className: 'xh-archive-game-sub' }, archiveTime(g.createdAt) + ' 开始 · 种子 ' + (g.seed === null || g.seed === undefined ? '—' : g.seed)),
                      h(
                        'div',
                        { className: 'xh-archive-game-stats' },
                        g.totalAssets !== null && g.totalAssets !== undefined
                          ? h('span', null, '总资产 ', h('b', null, fmtMoney(g.totalAssets)))
                          : h('span', null, '还没有收盘数据'),
                        g.totalReturnPct !== null && g.totalReturnPct !== undefined ? h('span', { className: toneClass(g.totalReturnPct) }, fmtPct(g.totalReturnPct)) : null
                      ),
                      h('div', { className: 'xh-archive-game-foot' }, '最后收盘 第 ' + (g.lastDay || 0) + ' 日 · ' + g.reports.length + ' 份报告')
                    )
                  )
                ),
                h(
                  'div',
                  { className: 'xh-archive-viewer' },
                  selected
                    ? h(
                        'div',
                        { className: 'xh-archive-viewer-head' },
                        h(
                          'div',
                          null,
                          h('div', { className: 'xh-archive-game-title' }, selected.current ? '当前对局' : '历史对局', ' · ', selected.id),
                          h(
                            'div',
                            { className: 'xh-archive-game-sub' },
                            selected.finished
                              ? '已走完 ' + (selected.totalDays || 120) + ' 个交易日'
                              : '未结束，已收盘 ' + (selected.lastDay || 0) + ' / ' + (selected.totalDays || 120) + ' 日',
                            ' · 种子 ' + (selected.seed === null || selected.seed === undefined ? '—' : selected.seed)
                          )
                        ),
                        h('span', { className: 'xh-chip' }, selected.reports.length + ' 份报告')
                      )
                    : null,
                  selected && !selected.reports.length
                    ? h('div', { className: 'xh-empty' }, h('b', null, '这一局还没有报告'), h('div', null, '完成第一次收盘后，这里会出现日报。'))
                    : null,
                  selected && selected.reports.length
                    ? h(
                        'div',
                        { className: 'xh-archive-reports', role: 'tablist', 'aria-label': '选择报告' },
                        selected.reports.map((item) =>
                          h(
                            'button',
                            {
                              key: item.file,
                              type: 'button',
                              'data-archive-file': item.file,
                              className: cx('xh-archive-report', report && report.gameId === selected.id && report.file === item.file && 'is-active'),
                              onClick: () => openArchiveReport(item),
                              disabled: Boolean(reportLoading),
                            },
                            h(
                              'span',
                              { className: 'xh-archive-report-main' },
                              h('span', { className: 'xh-archive-report-label' }, item.label),
                              h('span', { className: 'xh-archive-report-file' }, item.file)
                            ),
                            h('span', { className: 'xh-archive-report-kind' }, reportLoading === item.file ? '读取中…' : kindLabel(item.kind))
                          )
                        )
                      )
                    : null,
                  reportError ? h('div', { className: 'xh-archive-report-error', role: 'alert' }, reportError) : null,
                  report && report.gameId === (selected && selected.id)
                    ? h(
                        'div',
                        { className: 'xh-archive-preview' },
                        h(
                          'div',
                          { className: 'xh-archive-preview-head' },
                          h('span', null, report.label),
                          h('span', { className: 'xh-archive-preview-kind' }, kindLabel(report.kind)),
                          h('span', { className: 'xh-archive-preview-file' }, report.file)
                        ),
                        h('pre', { className: 'xh-archive-text' }, report.text)
                      )
                    : selected && selected.reports.length
                      ? h('div', { className: 'xh-archive-hint' }, h(IconBook, { size: 14 }), '选一份报告，在这里查看 Markdown 原文。也可以直接用编辑器打开工作区里的 .md 文件。')
                      : null
                )
              )
      )
    }

    function ReportModal({ view, initialTab, initialMonthIndex, onClose, onPickStock, onOpenLearn, onOpenArchive, archive, archiveWarning }) {
      const months = view.monthReports || []
      const allowed = []
      if (view.lastReport) allowed.push('daily')
      if (months.length) allowed.push('month')
      if (view.finalSummary) allowed.push('final')
      const pickTab = (t) => (t && allowed.indexOf(t) >= 0 ? t : allowed[allowed.length - 1] || 'daily')
      const [tab, setTab] = useState(pickTab(initialTab))
      const startMonth = initialMonthIndex !== undefined && initialMonthIndex !== null && months[initialMonthIndex] ? initialMonthIndex : months.length - 1
      const [monthIdx, setMonthIdx] = useState(startMonth < 0 ? 0 : startMonth)
      if (!allowed.length) return null
      const activeTab = pickTab(tab)
      const month = months[monthIdx] || months[months.length - 1]
      const title =
        activeTab === 'daily'
          ? '第 ' + view.lastReport.day + ' 日 · 收盘日报'
          : activeTab === 'month'
            ? month
              ? '第 ' + month.month + ' 月 · ' + month.title
              : '月度复盘'
            : ((view.finalSummary && (view.finalSummary.endedDay || view.finishedDay)) || view.totalDays) + ' 日 · 本局成绩单'
      const tabBtn = (id, label) =>
        h(
          'button',
          { key: id, type: 'button', role: 'tab', 'aria-selected': activeTab === id, className: cx('xh-rtab', activeTab === id && 'is-active'), onClick: () => setTab(id) },
          label
        )
      return h(
        Modal,
        { size: 'xl', onClose, busy: false, labelledBy: 'xh-report-title' },
        h(
          'div',
          { className: 'xh-modal-head' },
          h(
            'div',
            { className: 'xh-modal-titles' },
            h('div', { className: 'xh-eyebrow' }, '报告中心 · 已自动保存'),
            h('h2', { className: 'xh-modal-title', id: 'xh-report-title' }, title)
          ),
          h(ModalCloseButton, { onClose })
        ),
        h(
          'div',
          { className: 'xh-modal-body' },
          archiveWarning
            ? h(
                'div',
                { className: 'xh-error-banner', role: 'alert' },
                h(IconInfo, { size: 16, style: { flex: '0 0 auto', marginTop: 2 } }),
                h('span', { className: 'xh-error-text' }, archiveWarning)
              )
            : null,
          archive && archive.dir
            ? h(
                'div',
                { className: 'xh-archive-banner' },
                h(IconInfo, { size: 14, style: { flex: '0 0 auto', marginTop: 2 } }),
                h(
                  'div',
                  null,
                  h('b', null, '本局报告已另存到工作区：'),
                  h('code', { className: 'xh-archive-path-inline' }, archive.dir),
                  archive.gameId ? h('span', null, '（本局文件夹：', h('code', { className: 'xh-archive-path-inline' }, archive.gameId), '）') : null,
                  h('span', null, '。重新开始新的一局不会删除这里的旧报告；旧对局可在下方“报告档案”标签页查看。')
                )
              )
            : null,
          h(
            'div',
            { className: 'xh-rtabs', role: 'tablist', 'aria-label': '选择报告类型' },
            view.lastReport ? tabBtn('daily', '今日日报') : null,
            months.length ? tabBtn('month', '月度复盘') : null,
            view.finalSummary ? tabBtn('final', '成绩单') : null
          ),
          activeTab === 'daily'
            ? h(DailyReport, {
                report: view.lastReport,
                view,
                onPickStock,
                onOpenMonth: () => setTab('month'),
                onOpenFinal: () => setTab('final'),
              })
            : activeTab === 'month' && month
              ? h(
                  'div',
                  null,
                  months.length > 1
                    ? h(
                        'div',
                        { className: 'xh-rtabs', role: 'tablist', 'aria-label': '选择月份' },
                        months.map((m, idx) =>
                          h(
                            'button',
                            { key: m.month, type: 'button', role: 'tab', 'aria-selected': idx === monthIdx, className: cx('xh-rtab', idx === monthIdx && 'is-active'), onClick: () => setMonthIdx(idx) },
                            '第 ' + m.month + ' 月'
                          )
                        )
                      )
                    : null,
                  h(MonthReport, {
                    report: month,
                    view,
                    onOpenLearn: month.month === view.month ? onOpenLearn : null,
                    onOpenFinal: () => setTab('final'),
                  })
                )
              : h(FinalReport, { view, summary: view.finalSummary })
        ),
        h(
          'div',
          { className: 'xh-modal-foot' },
          h('div', { className: 'xh-foot-note' }, activeTab === 'daily' ? '每个交易日收盘后都会生成日报并归档到工作区；每 20 个交易日会追加一份月度复盘。重新开始不会删除旧报告。' : activeTab === 'month' ? '月报对比“你的本月收益”和“星海指数同月表现”；历史月报可以在“成绩”页或“报告档案”里重看。' : '本局结束后的完整复盘，已自动归档到工作区。想再走一遍，可以用同一颗种子重新开始。'),
          h(
            'div',
            { className: 'xh-foot-actions' },
            onOpenArchive ? h('button', { type: 'button', className: 'xh-btn xh-btn-sm', onClick: onOpenArchive }, h(IconList, { size: 13 }), '查看全部归档') : null,
            h('button', { type: 'button', className: 'xh-btn xh-btn-primary', onClick: onClose }, '关闭报告')
          )
        )
      )
    }

    /* ================================================================== 入口封面 */

    function Landing({ onStart, onGuide, busy, error }) {
      const starting = busy === 'new'
      return h(
        'div',
        { className: 'xh-landing' },
        error
          ? h(
              'div',
              { className: 'xh-error-banner', role: 'alert', style: { marginBottom: 16 } },
              h('span', { className: 'xh-error-text' }, error)
            )
          : null,
        h(
          'div',
          { className: 'xh-hero' },
          h(
            'div',
            null,
            h('span', { className: 'xh-kicker' }, h(IconSpark, { size: 12 }), '模拟股市 · 零真钱 · 学一点真规律'),
            h('h1', null, '星海', h('br'), h('em', null, '股市')),
            h(
              'p',
              { className: 'xh-lead' },
              '默认拿 50 万虚拟资金，在 120 个交易日里陪九家虚构公司一起涨跌，也可以买基金组合。完成第一局后，还可以自定交易日、开启杠杆与做空。',
              h('br'),
              h('strong', null, '你下的每一笔单，都会真的推动价格；'),
              '公司的价值、行业的景气和人群的情绪，也会在长期留下方向。'
            ),
            h(
              'div',
              { className: 'xh-start-row' },
              h(
                'button',
                { type: 'button', className: 'xh-btn xh-btn-primary xh-btn-lg', onClick: onStart, disabled: Boolean(busy) },
                starting ? h('span', { className: 'xh-spinner', style: { width: 15, height: 15, borderWidth: 1.8 } }) : h(IconTrend, { size: 16 }),
                starting ? '正在生成第一天的行情…' : '开始第一局 · 50 万虚拟资金'
              ),
              h('button', { type: 'button', className: 'xh-btn xh-btn-lg', onClick: onGuide, disabled: starting }, h(IconBook, { size: 15 }), '先看新手指南')
            ),
            h('p', { className: 'xh-start-note' }, '一局约 4–6 个晚上，每个交易日约 1 分钟。进度自动保存在本机，随时可以关掉再回来。'),
            h(
              'div',
              { className: 'xh-preview-strip' },
              ['9 只虚构股票 · 4 只基金', '6 个月度主题', '默认 120 日 · 可自定', 'T+1 · 涨跌停 · 分红'].map((item) => h('span', { key: item, className: 'xh-preview-pill' }, item))
            )
          ),
          h(
            'div',
            { className: 'xh-hero-art' },
            h(
              'div',
              { className: 'xh-orbit' },
              h('div', { className: 'xh-orbit-glow' }),
              h('div', { className: 'xh-orbit-ring r1' }),
              h('div', { className: 'xh-orbit-ring r2' }),
              h('div', { className: 'xh-orbit-ring r3' }),
              h(StarsArt),
              h('div', { className: 'xh-float f1' }, h('span', null, '今日市场情绪'), h('strong', null, '偏暖'), h('small', null, '情绪会放大涨跌')),
              h('div', { className: 'xh-float f2' }, h('span', null, '大单价格冲击'), h('strong', null, '+1.2%'), h('small', null, '你买得越多，价格越会被推高')),
              h('div', { className: 'xh-float f3' }, h('span', null, '长期方向'), h('strong', null, '价值 × 景气'), h('small', null, '趋势有根，不是纯随机'))
            )
          )
        ),
        h(
          'div',
          { className: 'xh-features' },
          h(
            'div',
            { className: 'xh-feature' },
            h('div', { className: 'xh-feature-icon' }, h(IconTrend, { size: 17 })),
            h('h3', null, '有长期趋势的行情'),
            h('p', null, '估值锚、行业与市场情绪、趋势和资金流共同定价。趋势会延续，也会反转，不是每 5 根 K 线推倒重来。')
          ),
          h(
            'div',
            { className: 'xh-feature' },
            h('div', { className: 'xh-feature-icon' }, h(IconWallet, { size: 17 })),
            h('h3', null, '你的交易也是市场'),
            h('p', null, '每一笔买卖都真实吃掉对手盘、推动价格。分红按持股数同比例发放；把单只股票买到 70% 流通盘是长期彩蛋，50 万本金下本局几乎达不到。想分散一点，也可以用基金组合一篮子持有。')
          ),
          h(
            'div',
            { className: 'xh-feature' },
            h('div', { className: 'xh-feature-icon' }, h(IconBook, { size: 17 })),
            h('h3', null, '边玩边懂一点真实规则'),
            h('p', null, 'T+1、涨跌停、分红除息、基金、回撤与估值——每月两张知识卡，用自己下的单来理解。完成第一局后，还能解锁杠杆、做空、自定交易日与无限时间。')
          )
        ),
        h('p', { className: 'xh-landing-foot' }, '星海股市 · 所有公司、新闻与行情均为虚构，仅用于学习与游戏，不构成投资建议。')
      )
    }

    /* ================================================================== 出错兜底 */

    class CrashFace extends React.Component {
      constructor(props) {
        super(props)
        this.state = { failed: false }
        this.retry = this.retry.bind(this)
        this.reload = this.reload.bind(this)
      }

      static getDerivedStateFromError() {
        return { failed: true }
      }

      retry() {
        this.setState({ failed: false })
      }

      reload() {
        try {
          window.location.reload()
        } catch (error) {
          this.setState({ failed: false })
        }
      }

      render() {
        if (this.state.failed) {
          return h(
            'div',
            { className: 'xh-root' },
            h(StyleTag, null),
            h(
              'div',
              { className: 'xh-state', role: 'alert' },
              h('h2', null, '面板遇到了一点问题'),
              h('p', null, '你的存档没有丢。可以先点“重试”重新渲染；如果还是不行，刷新页面后再打开左侧的“星海股市”。'),
              h(
                'div',
                { style: { display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' } },
                h('button', { type: 'button', className: 'xh-btn xh-btn-primary', onClick: this.retry }, '重试'),
                h('button', { type: 'button', className: 'xh-btn', onClick: this.reload }, '刷新页面')
              )
            )
          )
        }
        return this.props.children
      }
    }

    /* ================================================================== 主应用 */

    function requireState(payload, message) {
      if (!payload || !payload.state || !Array.isArray(payload.state.stocks) || !payload.state.stocks.length) {
        throw new Error(message || '服务返回的数据不完整，请再试一次。')
      }
      return payload.state
    }

    const TABS = [
      { id: 'learn', label: '本月学堂' },
      { id: 'holdings', label: '我的持仓' },
      { id: 'ledger', label: '交易记录' },
      { id: 'score', label: '成绩与复盘' },
      { id: 'archive', label: '报告档案' },
    ]

    function App() {
      const [view, setView] = useState(null)
      const [loading, setLoading] = useState(true)
      const [loadError, setLoadError] = useState('')
      const [busy, setBusy] = useState('')
      const [actionError, setActionError] = useState('')
      const [selectedCode, setSelectedCode] = useState('')
      const [workspace, setWorkspace] = useState('stocks')
      const [tab, setTab] = useState('learn')
      const [article, setArticle] = useState(null)
      const [receipt, setReceipt] = useState(null)
      const [guideOpen, setGuideOpen] = useState(false)
      const [resetOpen, setResetOpen] = useState(false)
      const [resetError, setResetError] = useState('')
      const [reportOpen, setReportOpen] = useState(null)
      const [archive, setArchive] = useState(null)
      const [archiveWarning, setArchiveWarning] = useState('')
      const [meta, setMeta] = useState(null)
      const [finishOpen, setFinishOpen] = useState(false)
      const [finishError, setFinishError] = useState('')
      const reportKey = useRef(0)
      const rootRef = useRef(null)
      const tabRef = useRef(null)

      const refresh = useCallback(async (showSpinner) => {
        if (showSpinner) {
          setLoading(true)
          setLoadError('')
        }
        try {
          const payload = await apiRequest('/state')
          const st = payload && payload.state ? payload.state : null
          setView(st)
          setArchive(payload && payload.archive ? payload.archive : null)
          setMeta(payload && payload.meta ? payload.meta : null)
          if (st && Array.isArray(st.stocks) && st.stocks.length) {
            setSelectedCode((prev) => (st.stocks.some((s) => s.code === prev) ? prev : st.stocks[0].code))
          } else {
            setSelectedCode('')
          }
        } catch (error) {
          const message = (error && error.message) || '读取存档失败，请稍后再试。'
          if (showSpinner) setLoadError(message)
          else setActionError(message)
        } finally {
          if (showSpinner) setLoading(false)
        }
      }, [])

      useEffect(() => {
        refresh(true)
      }, [refresh])

      const scrollToTop = useCallback(() => {
        window.setTimeout(() => {
          try {
            if (rootRef.current && typeof rootRef.current.scrollTo === 'function') {
              rootRef.current.scrollTo({ top: 0, behavior: 'smooth' })
            }
          } catch (error) {
            /* 滚动只是锦上添花，失败时忽略 */
          }
        }, 70)
      }, [])

      const scrollToTabs = useCallback(() => {
        window.setTimeout(() => {
          try {
            if (tabRef.current && typeof tabRef.current.scrollIntoView === 'function') {
              tabRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
          } catch (error) {
            /* 滚动只是锦上添花，失败时忽略 */
          }
        }, 80)
      }, [])

      const adoptView = useCallback((st, archiveMeta, nextMeta) => {
        setView(st)
        setArchive(archiveMeta || null)
        setMeta(nextMeta || null)
        setArchiveWarning('')
        setSelectedCode(st.stocks[0].code)
        setWorkspace('stocks')
        setTab('learn')
        setArticle(null)
        setReceipt(null)
        setReportOpen(null)
        setActionError('')
        setGuideOpen(false)
      }, [])

      const startNew = useCallback(async () => {
        if (busy) return
        setActionError('')
        setBusy('new')
        try {
          const payload = await apiRequest('/new', { method: 'POST', body: {} })
          adoptView(requireState(payload, '新的一局没有成功创建，请再试一次。'), payload.archive || null, payload.meta || null)
        } catch (error) {
          setActionError((error && error.message) || '新的一局没有成功创建，请稍后再试。')
        } finally {
          setBusy('')
        }
      }, [busy, adoptView])

      const submitTrade = useCallback(
        async (order) => {
          if (busy) return false
          setActionError('')
          setBusy('trade')
          try {
            const payload = await apiRequest('/trade', { method: 'POST', body: order })
            const st = requireState(payload, '订单结果没有返回完整数据，请先查看持仓与交易记录再决定是否重试。')
            setView(st)
            setReceipt(payload.receipt || null)
            return true
          } catch (error) {
            setActionError((error && error.message) || '下单失败，请稍后再试。')
            return false
          } finally {
            setBusy('')
          }
        },
        [busy]
      )

      const submitFund = useCallback(
        async (order) => {
          if (busy) return false
          setActionError('')
          setBusy('fund')
          try {
            const payload = await apiRequest('/fund/trade', { method: 'POST', body: order })
            const st = requireState(payload, '基金成交结果没有返回完整数据，请先查看持仓与交易记录再决定是否重试。')
            setView(st)
            setReceipt(payload.receipt || null)
            return true
          } catch (error) {
            setActionError((error && error.message) || '基金交易没有成功，请稍后再试。')
            return false
          } finally {
            setBusy('')
          }
        },
        [busy]
      )

      const handleAdvance = useCallback(async () => {
        if (busy) return
        setActionError('')
        setBusy('advance')
        try {
          const payload = await apiRequest('/advance', { method: 'POST', body: {} })
          const st = requireState(payload, '收盘结果没有返回完整数据，请刷新存档确认今天是否已经收盘。')
          setView(st)
          setArchive(payload.archive || null)
          setArchiveWarning(payload.archiveWarning || '')
          if (payload.meta) setMeta(payload.meta)
          reportKey.current += 1
          const key = reportKey.current
          if (st.finalSummary) {
            setReportOpen({ key, tab: 'final' })
          } else if (payload.monthReport) {
            setReportOpen({ key, tab: 'month', monthIndex: Math.max(0, (st.monthReports || []).length - 1) })
          } else {
            setReportOpen({ key, tab: 'daily' })
          }
        } catch (error) {
          setActionError((error && error.message) || '收盘失败，请稍后再试。')
        } finally {
          setBusy('')
        }
      }, [busy])

      const handleFinish = useCallback(async () => {
        if (busy) return false
        setFinishError('')
        setActionError('')
        setBusy('finish')
        try {
          const payload = await apiRequest('/finish', { method: 'POST', body: {} })
          const st = requireState(payload, '结束结果没有返回完整数据，请刷新存档确认本局是否已结束。')
          setView(st)
          if (payload.archive) setArchive(payload.archive)
          if (payload.archiveWarning) setArchiveWarning(payload.archiveWarning)
          if (payload.meta) setMeta(payload.meta)
          reportKey.current += 1
          setReportOpen({ key: reportKey.current, tab: 'final' })
          setFinishOpen(false)
          return true
        } catch (error) {
          const message = (error && error.message) || '结束游戏失败，请稍后再试。'
          setFinishError(message)
          setActionError(message)
          return false
        } finally {
          setBusy('')
        }
      }, [busy])

      const handleRead = useCallback(
        async (cardId) => {
          if (busy) return false
          setActionError('')
          setBusy('read')
          try {
            const payload = await apiRequest('/read', { method: 'POST', body: { cardId } })
            setView(requireState(payload, '阅读进度没有保存成功，请再试一次。'))
            return true
          } catch (error) {
            setActionError((error && error.message) || '阅读进度没有保存成功，请再试一次。')
            return false
          } finally {
            setBusy('')
          }
        },
        [busy]
      )

      const confirmReset = useCallback(
        async (seed, options) => {
          setResetError('')
          setBusy('new')
          try {
            const body = {}
            if (seed !== undefined) body.seed = seed
            if (options) body.options = options
            const payload = await apiRequest('/new', { method: 'POST', body })
            adoptView(requireState(payload, '重新开始没有成功，请再试一次。'), payload.archive || null, payload.meta || null)
            return true
          } catch (error) {
            setResetError((error && error.message) || '重新开始失败，请稍后再试。')
            return false
          } finally {
            setBusy('')
          }
        },
        [adoptView]
      )

      const openReportAt = useCallback(
        (nextTab, monthIndex) => {
          if (!view) return
          reportKey.current += 1
          setReportOpen({
            key: reportKey.current,
            tab: nextTab || (view.finalSummary ? 'final' : 'daily'),
            monthIndex,
          })
        },
        [view]
      )

      const pickStockFromReport = useCallback(
        (code) => {
          setSelectedCode(code)
          setWorkspace('stocks')
          setReportOpen(null)
          scrollToTop()
        },
        [scrollToTop]
      )

      const pickStockFromHoldings = useCallback(
        (code) => {
          setSelectedCode(code)
          setWorkspace('stocks')
          scrollToTop()
        },
        [scrollToTop]
      )

      const openArticle = useCallback(({ chapter, card }) => {
        setArticle({ chapter, card })
      }, [])

      const closeGuide = useCallback(() => setGuideOpen(false), [])
      const closeReset = useCallback(() => {
        setResetOpen(false)
        setResetError('')
      }, [])
      const openReset = useCallback(() => {
        setResetError('')
        setResetOpen(true)
      }, [])
      const closeFinish = useCallback(() => {
        setFinishOpen(false)
        setFinishError('')
      }, [])
      const openFinish = useCallback(() => {
        setFinishError('')
        setFinishOpen(true)
      }, [])
      const closeArticle = useCallback(() => setArticle(null), [])
      const closeReceipt = useCallback(() => setReceipt(null), [])
      const closeReport = useCallback(() => setReportOpen(null), [])
      const dismissError = useCallback(() => setActionError(''), [])

      const openGuideFromGame = useCallback(() => setGuideOpen(true), [])
      const openGuideFromLanding = useCallback(() => setGuideOpen(true), [])
      const switchWorkspace = useCallback(
        (next) => {
          if (next !== 'stocks' && next !== 'funds') return
          setWorkspace(next)
          setActionError('')
          scrollToTop()
        },
        [scrollToTop]
      )
      const goLearnFromGuide = useCallback(() => {
        setGuideOpen(false)
        setWorkspace('stocks')
        setTab('learn')
        scrollToTabs()
      }, [scrollToTabs])
      const goLearnFromReport = useCallback(() => {
        setReportOpen(null)
        setWorkspace('stocks')
        setTab('learn')
        scrollToTabs()
      }, [scrollToTabs])

      if (loading) {
        return h(
          'div',
          { className: 'xh-root' },
          h(StyleTag, null),
          h('div', { className: 'xh-loader', role: 'status', 'aria-live': 'polite' }, h('span', { className: 'xh-spinner' }), '正在打开星海股市…')
        )
      }

      if (loadError) {
        return h(
          'div',
          { className: 'xh-root' },
          h(StyleTag, null),
          h(
            'div',
            { className: 'xh-state', role: 'alert' },
            h('h2', null, '暂时打不开'),
            h('p', null, loadError),
            h('button', { type: 'button', className: 'xh-btn xh-btn-primary', onClick: () => refresh(true) }, '重试')
          )
        )
      }

      if (!view) {
        return h(
          'div',
          { className: 'xh-root', ref: rootRef },
          h(StyleTag, null),
          h(Landing, { onStart: startNew, onGuide: openGuideFromLanding, busy, error: actionError }),
          guideOpen ? h(GuideModal, { onClose: closeGuide, onOpenLearn: null }) : null
        )
      }

      const selectedStock = view.stocks.find((s) => s.code === selectedCode) || view.stocks[0]
      const playing = view.status === 'playing'
      const currentMonth = view.month || 1
      const chapters = view.curriculum || []
      const currentChapter = chapters.find((c) => c.month === currentMonth)
      const learnUnread = currentChapter ? currentChapter.cards.filter((c) => !c.read).length : 0
      const tabs = TABS.map((t) => (t.id === 'learn' ? { id: t.id, label: t.label, badge: learnUnread > 0 ? learnUnread : 0 } : { id: t.id, label: t.label, badge: 0 }))
      const activeRules = view.rules || {}
      const ruleChips = []
      if (activeRules.leverage) ruleChips.push('杠杆 2× / 3× / 5×')
      if (activeRules.short) ruleChips.push('做空')
      if (activeRules.infinite) ruleChips.push('无限交易日')
      if (activeRules.cardsUnlocked && !activeRules.infinite) ruleChips.push('知识卡免解锁')
      if (!activeRules.infinite && Number.isFinite(view.totalDays) && view.totalDays !== 120) ruleChips.push('自定义 ' + view.totalDays + ' 个交易日')

      return h(
        'div',
        { className: 'xh-root', ref: rootRef },
        h(StyleTag, null),
        h(TopBar, {
          view,
          busy,
          onAdvance: handleAdvance,
          onOpenReport: () => {
            if (view.lastReport) openReportAt()
            else {
              setTab('archive')
              scrollToTabs()
            }
          },
          onOpenGuide: openGuideFromGame,
          onOpenReset: openReset,
          onFinish: openFinish,
        }),
        h(
          'main',
          { className: 'xh-shell', 'aria-label': '星海股市主界面' },
          actionError
            ? h(
                'div',
                { className: 'xh-error-banner', role: 'alert' },
                h(IconInfo, { size: 16, style: { flex: '0 0 auto', marginTop: 2 } }),
                h('span', { className: 'xh-error-text' }, actionError),
                h('button', { type: 'button', className: 'xh-btn xh-btn-sm', onClick: dismissError }, '知道了')
              )
            : null,
          ruleChips.length
            ? h(
                'div',
                { className: 'xh-rules-banner', role: 'note', 'aria-label': '本局玩法' },
                h('span', { className: 'xh-rules-label' }, '本局玩法'),
                ruleChips.map((label) => h('span', { key: label, className: 'xh-rule-chip' }, label))
              )
            : null,
          h(WorkspaceSwitch, {
            workspace,
            onChange: switchWorkspace,
            stockCount: view.stocks.length,
            fundCount: (view.funds || []).length,
          }),
          h(StatCards, { view }),
          workspace === 'funds'
            ? h(
                'section',
                { className: 'xh-card xh-fund-workspace', 'aria-label': '基金与行业组合' },
                h(FundTab, { view, busy, onSubmit: submitFund })
              )
            : h(
                'div',
                { className: 'xh-main' },
                h(
                  'aside',
                  { className: 'xh-card xh-watch', 'aria-label': '股票列表' },
                  h(
                    'div',
                    { className: 'xh-watch-head' },
                    h(
                      'div',
                      null,
                      h('div', { className: 'xh-watch-title' }, '行情列表'),
                      h('div', { className: 'xh-watch-sub' }, '点选一只，看它的 K 线与涨跌归因')
                    ),
                    h('span', { className: 'xh-watch-count' }, view.stocks.length + ' 只')
                  ),
                  h(StockGrid, { view, selectedCode: selectedStock.code, onSelect: setSelectedCode, playing })
                ),
                h(
                  'div',
                  { className: 'xh-col-center' },
                  h(StockDetail, { view, stock: selectedStock, playing, activeDay: view.activeDay })
                ),
                h(
                  'div',
                  { className: 'xh-col-right' },
                  h(TradePanel, { view, stock: selectedStock, busy, onSubmit: submitTrade })
                )
              ),
          h(
            'section',
            { className: 'xh-card xh-lower', ref: tabRef, 'aria-label': '学习、持仓与复盘' },
            h(
              'div',
              { className: 'xh-tabs', role: 'tablist', 'aria-label': '更多内容' },
              tabs.map((t) =>
                h(
                  'button',
                  {
                    key: t.id,
                    type: 'button',
                    role: 'tab',
                    'aria-selected': tab === t.id,
                    className: cx('xh-tab', tab === t.id && 'is-active'),
                    onClick: () => setTab(t.id),
                  },
                  t.label,
                  t.badge ? h('span', { className: 'xh-tab-badge' }, t.badge) : null
                )
              )
            ),
            h(
              'div',
              { className: 'xh-tab-body', role: 'tabpanel' },
              tab === 'learn'
                ? h(LearnTab, { view, onOpenArticle: openArticle })
                : tab === 'holdings'
                  ? h(HoldingsTab, { view, onSelect: pickStockFromHoldings })
                  : tab === 'ledger'
                    ? h(LedgerTab, { view })
                    : tab === 'archive'
                      ? h(ArchiveTab, { view })
                      : h(ScoreTab, {
                          view,
                          onOpenFinal: () => openReportAt('final'),
                          onOpenMonthReport: (monthIndex) => openReportAt('month', monthIndex),
                        })
            )
          ),
          h('p', { className: 'xh-footer' }, '星海股市 · 全部公司、新闻与行情均为虚构，仅用于学习与游戏，不构成投资建议 · 进度自动保存在本机')
        ),
        article ? h(ArticleModal, { chapter: article.chapter, card: article.card, onClose: closeArticle, onRead: handleRead }) : null,
        receipt ? h(ReceiptModal, { receipt, onClose: closeReceipt }) : null,
        reportOpen
          ? h(ReportModal, {
              key: reportOpen.key,
              view,
              initialTab: reportOpen.tab,
              initialMonthIndex: reportOpen.monthIndex,
              onClose: closeReport,
              onPickStock: pickStockFromReport,
              onOpenLearn: goLearnFromReport,
              onOpenArchive: () => {
                closeReport()
                setTab('archive')
                scrollToTabs()
              },
              archive,
              archiveWarning,
            })
          : null,
        guideOpen ? h(GuideModal, { onClose: closeGuide, onOpenLearn: goLearnFromGuide }) : null,
        finishOpen ? h(FinishModal, { view, error: finishError, onClose: closeFinish, onConfirm: handleFinish }) : null,
        resetOpen ? h(ResetModal, { view, meta, error: resetError, onClose: closeReset, onConfirm: confirmReset }) : null
      )
    }

    /* ================================================================== 侧栏与注册 */

    function NavIcon() {
      return h(
        'span',
        { 'aria-hidden': 'true', style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18 } },
        h(LogoMark, { size: 18 })
      )
    }

    function PanelSeat() {
      return h(CrashFace, null, h(App))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const locale = ctx.get('locale')
        if (locale && typeof locale.register === 'function') {
          ctx.effect(() => locale.register(NS, DICTS))
        }
        const translate = locale && typeof locale.bind === 'function' ? locale.bind(NS) : null

        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 24,
              label: () => asText(translate ? translate('nav') : ZH.nav),
              locale: NS,
            },
            NavIcon
          )
        )

        // 若默认优先级上已经有人占用同名 key，就换显式优先级再试，避免主面板空着。
        const priorities = [undefined, -1, 10]
        let registered = false
        for (const priority of priorities) {
          try {
            ctx.slots.inject('main', () => {
              const options = { name: 'main', key: PANEL_ID, locale: NS }
              if (priority !== undefined) options.priority = priority
              return ctx.slots.register(options, PanelSeat)
            })
            registered = true
            break
          } catch (error) {
            // 换下一个优先级再试
          }
        }
      },
    }
  },
})
