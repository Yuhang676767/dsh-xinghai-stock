// 星海股市 · Host 半部分
// 负责：把纯规则引擎接到 DSH Web 服务器的同源路由上，把“当前这一局”存到磁盘，
// 并在每次收盘后把报告另存一份到工作区的 xinghai-reports 文件夹。
// 所有修改类接口都会先通过 DSH 的浏览器信任栅栏（connection.requestRejection）。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  newGame, trade, tradeFund, advanceDay, finishGame, markCardRead, buildView,
  normalizeOptions, getRules, StockGameError, SAVE_VERSION,
  TOTAL_DAYS, MIN_DAYS, MAX_DAYS,
} from './engine.js';
import {
  ArchiveError, attachArchiveIdentity, defaultArchiveDir,
  exportAfterAdvance, exportCurrentReports, listArchive, readArchiveReport,
} from './archive.js';

export const name = 'dsh-xinghai-stock';
export const inject = ['webServer', 'connection'];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = '/dsh-xinghai-stock';
const MAX_BODY_BYTES = 64 * 1024;
const DEFAULT_DATA_DIR = path.join(__dirname, 'data');
const DEFAULT_ARCHIVE_DIR = path.join(__dirname, '..', 'xinghai-reports');

export function apply(ctx) {
  const webServer = ctx.get('webServer');
  if (!webServer || typeof webServer.register !== 'function') {
    console.warn('[dsh-xinghai-stock] webServer 服务不可用，星海股市面板没有数据接口');
    return;
  }
  const handler = createHandler(ctx, { dataDir: DEFAULT_DATA_DIR, archiveDir: DEFAULT_ARCHIVE_DIR });
  ctx.effect(() => webServer.register({
    kind: 'prefix',
    path: BASE,
    // 新版 DSH 由 WebServer 先做浏览器信任判定，通过后把已认证的 Peer 交给 handler。
    auth: 'required',
    handler: (req, res, peer) => {
      void handler(req, res, peer);
    },
  }));
}

/* ------------------------------------------------------------------ 存储层 */

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidState(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.version !== SAVE_VERSION) return false;
  if (!Array.isArray(value.stocks) || value.stocks.length === 0) return false;
  const stocksOk = value.stocks.every((s) => Boolean(
    s && typeof s === 'object' && !Array.isArray(s)
    && typeof s.code === 'string' && s.code.length > 0
    && typeof s.name === 'string'
    && isFiniteNumber(s.fair) && s.fair > 0
    && isFiniteNumber(s.price) && s.price > 0
    && isFiniteNumber(s.prevClose) && s.prevClose > 0
    && isFiniteNumber(s.floatShares) && s.floatShares > 0,
  ));
  if (!stocksOk) return false;
  if (!isFiniteNumber(value.cash) || value.cash < 0) return false;
  // 旧存档没有 rules 字段，按默认 120 日读取；新存档可按自定义天数或无限模式运行。
  if (value.rules !== undefined && value.rules !== null && (typeof value.rules !== 'object' || Array.isArray(value.rules))) return false;
  let rules;
  try { rules = getRules(value); } catch { return false; }
  const maxDay = rules.infinite ? 1000000 : rules.totalDays;
  if (!isFiniteNumber(value.day) || value.day < 0 || value.day > maxDay) return false;
  if (value.status !== 'playing' && value.status !== 'finished') return false;
  if (!value.holdings || typeof value.holdings !== 'object' || Array.isArray(value.holdings)) return false;
  if (!value.index || typeof value.index !== 'object' || Array.isArray(value.index)
    || !Array.isArray(value.index.bars) || !isFiniteNumber(value.index.value)) return false;
  if (!Array.isArray(value.trades) || !Array.isArray(value.monthReports) || !Array.isArray(value.readCards)) return false;
  if (value.lastReport !== null) {
    const report = value.lastReport;
    // 日报弹窗会直接读取这些字段；半损坏存档不能带着一个空壳日报进入界面。
    if (!report || typeof report !== 'object' || Array.isArray(report)
      || !isFiniteNumber(report.day) || report.day < 1 || report.day > maxDay
      || !report.index || typeof report.index !== 'object' || Array.isArray(report.index) || !isFiniteNumber(report.index.value)
      || !report.stocks || typeof report.stocks !== 'object' || Array.isArray(report.stocks)
      || !Array.isArray(report.news)) return false;
  }
  if (value.finalSummary !== null && (typeof value.finalSummary !== 'object' || Array.isArray(value.finalSummary))) return false;
  // 结构过关后，再用只读的 buildView 确认引擎确实能消费这份存档；任何异常都按无效存档处理。
  try { buildView(value); return true; } catch { return false; }
}

// 导出的 createHandler 可以脱离 DSH 单独测试；默认 dataDir 指向插件目录下 data。
export function createHandler(ctx, options = {}) {
  const dataDir = options.dataDir ? path.resolve(options.dataDir) : DEFAULT_DATA_DIR;
  const archiveDir = options.archiveDir ? path.resolve(options.archiveDir) : defaultArchiveDir(dataDir);
  const stateFile = path.join(dataDir, 'state.json');
  // “已经完成过一局”的解锁标记。同时写 data/ 与归档目录两份，
  // 这样重新开始、覆盖存档或只删掉其中一边，都不会把解锁弄丢。
  const progressFiles = [path.join(dataDir, 'progress.json'), path.join(archiveDir, 'progress.json')];
  let state = null;
  let loaded = false;
  let progress = { completed: false, completedAt: null, completedGameId: null, completedDay: null };
  let progressLoaded = false;

  function writeProgress() {
    const text = `${JSON.stringify({ version: 1, ...progress }, null, 2)}\n`;
    let wrote = false;
    for (const file of progressFiles) {
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const tmp = `${file}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, text, 'utf8');
        fs.renameSync(tmp, file);
        wrote = true;
      } catch (error) {
        console.warn('[dsh-xinghai-stock] 写入玩法解锁标记失败:', error && error.message ? error.message : String(error));
      }
    }
    return wrote;
  }

  function markCompleted(game) {
    if (progress.completed) return;
    progress = {
      completed: true,
      completedAt: new Date().toISOString(),
      completedGameId: game && game.archiveId ? game.archiveId : null,
      completedDay: game ? (game.finishedDay || game.day || null) : null,
    };
    progressLoaded = true;
    writeProgress();
  }

  function loadProgress() {
    if (progressLoaded) return progress;
    progressLoaded = true;
    for (const file of progressFiles) {
      try {
        if (!fs.existsSync(file)) continue;
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (parsed && parsed.completed === true) {
          progress = {
            completed: true,
            completedAt: parsed.completedAt || null,
            completedGameId: parsed.completedGameId || null,
            completedDay: parsed.completedDay || null,
          };
          return progress;
        }
      } catch (error) {
        console.warn('[dsh-xinghai-stock] 读取玩法解锁标记失败:', error && error.message ? error.message : String(error));
      }
    }
    // 旧版本没有 progress.json：只要当前存档或任意旧归档里有已结束的对局，就直接解锁，
    // 这样已经完整玩过一局的旧用户更新后不会被要求重玩。
    let legacyDone = false;
    if (state && (state.status === 'finished' || Boolean(state.finalSummary))) legacyDone = true;
    if (!legacyDone) {
      try {
        const data = listArchive(archiveDir, null);
        legacyDone = data.games.some((game) => game.finished);
      } catch { /* 归档损坏时按未解锁处理；后续完成一局仍会写入标记 */ }
    }
    if (legacyDone) {
      progress = {
        completed: true,
        completedAt: new Date().toISOString(),
        completedGameId: state && state.archiveId ? state.archiveId : null,
        completedDay: state ? (state.finishedDay || state.day || null) : null,
      };
      writeProgress();
    }
    return progress;
  }

  function progressInfo() {
    const p = loadProgress();
    return {
      optionsUnlocked: p.completed === true,
      completedAt: p.completedAt || null,
      completedDay: p.completedDay || null,
      defaultOptions: { leverage: false, short: false, infinite: false, cardsUnlocked: false, days: TOTAL_DAYS },
      minDays: MIN_DAYS,
      maxDays: MAX_DAYS,
      defaultDays: TOTAL_DAYS,
    };
  }

  function loadOnce() {
    if (loaded) return;
    loaded = true;
    try {
      if (fs.existsSync(stateFile)) {
        const raw = fs.readFileSync(stateFile, 'utf8');
        const parsed = JSON.parse(raw);
        if (isValidState(parsed)) {
          state = parsed;
          // 旧存档（归档功能上线前创建的）没有归档编号：补一个，并把已有报告回填到工作区。
          try {
            const hadArchiveId = typeof state.archiveId === 'string' && state.archiveId.length > 0;
            attachArchiveIdentity(state, archiveDir);
            if (!hadArchiveId) persist(state);
          } catch (error) {
            console.warn('[dsh-xinghai-stock] 初始化归档编号失败:', error && error.message ? error.message : String(error));
          }
          try {
            exportCurrentReports(archiveDir, state);
          } catch (error) {
            console.warn('[dsh-xinghai-stock] 回填归档报告失败:', error && error.message ? error.message : String(error));
          }
        } else {
          console.warn('[dsh-xinghai-stock] 存档格式不兼容，已忽略旧存档（可点击“重新开始”新建一局）');
        }
      }
    } catch (error) {
      console.warn('[dsh-xinghai-stock] 读取存档失败，本次会话按无存档处理:', error && error.message ? error.message : String(error));
    }
    loadProgress();
    if (progress.completed && state && (state.status === 'finished' || state.finalSummary)) {
      // 旧版完成过的存档：把解锁标记也补写到归档目录与 data 目录。
      const hasMarker = progressFiles.every((file) => fs.existsSync(file));
      if (!hasMarker) writeProgress();
    }
  }

  function archiveInfo(game, saved) {
    const gameId = game && game.archiveId ? game.archiveId : null;
    return {
      dir: archiveDir,
      gameId,
      folder: gameId ? path.join(archiveDir, gameId) : null,
      saved: saved ? saved.saved || [] : [],
    };
  }

  function persist(next) {
    fs.mkdirSync(dataDir, { recursive: true });
    const tmp = `${stateFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(next), 'utf8');
    fs.renameSync(tmp, stateFile);
  }

  function commit(next) {
    persist(next);
    state = next;
  }

  function requireState() {
    loadOnce();
    if (!state) {
      throw new HttpError(409, 'NO_GAME', '还没有进行中的对局，请先点击“开始第一局”。');
    }
    return state;
  }

  return async function handler(req, res, peer) {
    try {
      if (rejectUntrusted(ctx, req, res, peer)) return;
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;

      if (pathname === `${BASE}/state`) {
        if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
        loadOnce();
        return sendJson(res, 200, {
          ok: true,
          state: state ? buildView(state) : null,
          archive: archiveInfo(state),
          meta: progressInfo(),
        });
      }

      if (pathname === `${BASE}/new`) {
        if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
        const body = await readJsonBody(req);
        loadOnce();
        // 首次完成一局前，玩法选项与自定义交易日全部不生效；完成后才会按请求应用。
        // 解锁后默认仍然是：不启用杠杆、不做空、120 个交易日、知识卡按月份解锁。
        let effectiveOptions;
        if (!progress.completed) {
          effectiveOptions = normalizeOptions({});
        } else {
          const requested = body && body.options;
          if (requested !== undefined && requested !== null && (typeof requested !== 'object' || Array.isArray(requested))) {
            throw new StockGameError('INVALID_OPTIONS', '玩法选项格式不正确。');
          }
          effectiveOptions = normalizeOptions(requested || {});
        }
        const next = newGame({
          seed: body && body.seed !== undefined && body.seed !== null ? body.seed : undefined,
          options: effectiveOptions,
        });
        attachArchiveIdentity(next, archiveDir);
        commit(next);
        return sendJson(res, 200, { ok: true, state: buildView(next), archive: archiveInfo(next), meta: progressInfo() });
      }

      if (pathname === `${BASE}/trade`) {
        if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
        const body = await readJsonBody(req);
        // 读完请求体后再取当前存档：避免等待慢请求期间 /advance 已提交，旧快照随后把新状态覆盖掉。
        const current = requireState();
        const out = trade(current, {
          action: body && body.action,
          code: body && body.code,
          lots: body && body.lots,
          leverage: body && body.leverage,
        });
        commit(out.game);
        return sendJson(res, 200, { ok: true, state: buildView(out.game), receipt: out.receipt });
      }

      if (pathname === `${BASE}/fund/trade`) {
        if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
        const body = await readJsonBody(req);
        // 与股票成交一样：读完请求体后再读取最新存档，避免并发请求覆盖新状态。
        const current = requireState();
        const out = tradeFund(current, body || {});
        commit(out.game);
        return sendJson(res, 200, { ok: true, state: buildView(out.game), receipt: out.receipt });
      }

      if (pathname === `${BASE}/advance`) {
        if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
        const current = requireState();
        const out = advanceDay(current);
        attachArchiveIdentity(out.game, archiveDir);
        commit(out.game);
        if (out.game.status === 'finished' || out.game.finalSummary) markCompleted(out.game);
        let saved = null;
        let archiveWarning = null;
        try {
          saved = exportAfterAdvance(archiveDir, out.game, out);
        } catch (error) {
          // 归档失败不能让已经收盘的对局丢失；把警告交给界面显示。
          console.warn('[dsh-xinghai-stock] 保存归档报告失败:', error && error.stack ? error.stack : String(error));
          archiveWarning = '今天的报告已经在游戏里生成，但保存到工作区文件夹时失败了；请检查工作区目录是否可写。';
        }
        return sendJson(res, 200, {
          ok: true, state: buildView(out.game), report: out.report, monthReport: out.monthReport,
          archive: archiveInfo(out.game, saved), archiveWarning, meta: progressInfo(),
        });
      }

      if (pathname === `${BASE}/finish`) {
        if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
        await readJsonBody(req);
        // 读完请求体后再取当前存档，避免与收盘请求交错时覆盖较新的状态。
        const current = requireState();
        const out = finishGame(current);
        attachArchiveIdentity(out.game, archiveDir);
        commit(out.game);
        markCompleted(out.game);
        let saved = null;
        let archiveWarning = null;
        try {
          saved = exportCurrentReports(archiveDir, out.game);
        } catch (error) {
          console.warn('[dsh-xinghai-stock] 保存归档成绩单失败:', error && error.stack ? error.stack : String(error));
          archiveWarning = '成绩单已经在游戏里生成，但保存到工作区文件夹时失败了；请检查工作区目录是否可写。';
        }
        return sendJson(res, 200, {
          ok: true, state: buildView(out.game), finalSummary: out.finalSummary,
          archive: archiveInfo(out.game, saved), archiveWarning, meta: progressInfo(),
        });
      }

      if (pathname === `${BASE}/read`) {
        if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
        const body = await readJsonBody(req);
        const current = requireState();
        const next = markCardRead(current, body && body.cardId);
        commit(next);
        return sendJson(res, 200, { ok: true, state: buildView(next) });
      }

      if (pathname === `${BASE}/archive`) {
        if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
        loadOnce();
        const data = listArchive(archiveDir, state && state.archiveId ? state.archiveId : null);
        return sendJson(res, 200, {
          ok: true,
          dir: data.dir,
          currentGameId: data.currentGameId,
          games: data.games,
        });
      }

      if (pathname === `${BASE}/archive/report`) {
        if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
        const report = readArchiveReport(archiveDir, url.searchParams.get('game') || '', url.searchParams.get('file') || '');
        return sendJson(res, 200, { ok: true, ...report });
      }

      return sendJson(res, 404, { ok: false, error: { code: 'not-found', message: '未知接口' } });
    } catch (error) {
      if (res.headersSent) {
        try { res.end(); } catch { /* response already closed */ }
        return;
      }
      if (error instanceof StockGameError) {
        return sendJson(res, 409, { ok: false, error: { code: error.code, message: error.message } });
      }
      if (error instanceof HttpError) {
        return sendJson(res, error.status, { ok: false, error: { code: error.code, message: error.message } });
      }
      if (error instanceof ArchiveError) {
        return sendJson(res, error.status, { ok: false, error: { code: error.code, message: error.message } });
      }
      console.warn('[dsh-xinghai-stock] 请求处理失败:', error && error.stack ? error.stack : String(error));
      return sendJson(res, 500, { ok: false, error: { code: 'internal', message: '服务器暂时出了问题，请稍后再试。你的存档没有被清空。' } });
    }
  };
}

/* ------------------------------------------------------------------ HTTP 小工具 */

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('content-length', Buffer.byteLength(body));
  res.end(body);
}

function methodNotAllowed(res, allowed) {
  res.setHeader('allow', allowed.join(', '));
  return sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: '请求方法不支持' } });
}

// 新版 DSH：auth:'required' 的路由先经 WebServer 信任判定，通过后把 Peer 交给 handler。
// 旧版 DSH：没有 Peer 时继续用 connection.requestRejection（或 connection.admit）兜底。
// 两种栅栏都不可用才 fail-closed。
function rejectUntrusted(ctx, req, res, peer) {
  if (peer !== undefined && peer !== null) return false;
  const connection = (ctx && (ctx.connection || (typeof ctx.get === 'function' ? ctx.get('connection') : null))) || null;
  const requestRejection = connection && typeof connection.requestRejection === 'function'
    ? connection.requestRejection.bind(connection)
    : null;
  let rejection;
  if (requestRejection) {
    try {
      rejection = requestRejection(req);
    } catch {
      sendJson(res, 403, { ok: false, error: { code: 'untrusted', message: '请求来源无法判定，已拒绝' } });
      return true;
    }
  } else if (connection && typeof connection.admit === 'function') {
    try {
      const admission = connection.admit(req);
      if (!admission || typeof admission !== 'object' || (!admission.peer && !admission.rejection)) {
        sendJson(res, 401, { ok: false, error: { code: 'untrusted', message: '请求来源无法判定，已拒绝' } });
        return true;
      }
      rejection = admission.rejection;
    } catch {
      sendJson(res, 403, { ok: false, error: { code: 'untrusted', message: '请求来源无法判定，已拒绝' } });
      return true;
    }
  } else {
    sendJson(res, 401, { ok: false, error: { code: 'untrusted', message: '浏览器信任栅栏不可用，已拒绝请求' } });
    return true;
  }
  if (rejection === undefined) return false;
  sendJson(res, rejection, {
    ok: false,
    error: {
      code: 'untrusted',
      message: rejection === 401 ? '未登录或浏览器会话已失效，请刷新页面' : '请求来源不被信任',
    },
  });
  if (typeof req.resume === 'function') req.resume();
  return true;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on('data', (chunk) => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        // 不再缓存更大的内容；也不要立刻 destroy 请求，否则客户端只会看到
        // “连接被重置”，收不到这条 413 提示。剩下的请求体直接丢给 end 排空。
        tooLarge = true;
        chunks.length = 0;
        reject(new HttpError(413, 'body-too-large', '请求内容太大了。'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) return;
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) return resolve({});
      try {
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return reject(new HttpError(400, 'bad-json', '请求内容格式不正确。'));
        }
        resolve(parsed);
      } catch {
        reject(new HttpError(400, 'bad-json', '请求内容不是有效的 JSON。'));
      }
    });
    req.on('error', () => reject(new HttpError(400, 'bad-request', '读取请求内容失败。')));
  });
}

export default { name, inject, apply };
