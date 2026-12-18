/**
 * DSH handoff backend for Codex++.
 *
 * Reads the session projection cache that the local DeepSeek Harness writes
 * under ~/.dsh/storages/session_projcache/sessions to build compact handoff
 * snapshots. It never modifies DSH session logs.
 *
 * Downstream controls additionally talk to the local DSH MCP endpoint:
 * `dsh_info { includeModels: true }` supplies the live provider/model list and
 * `session_set_model` switches the active handoff session. The MCP token is
 * read from ~/.dsh/dsh-as-mcp/token inside this process only; it is never sent
 * to the renderer, written into snapshots, or logged. The user's selection is
 * persisted to ~/.codex/dsh-handoff-downstream.json (no token or other secret).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DSH_HOME = (process.env.DSH_HOME || "").trim() || path.join(os.homedir(), ".dsh");
const SESSIONS_DIR = path.join(DSH_HOME, "storages", "session_projcache", "sessions");
const CACHE = new Map();
const MAX_FILE_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const READ_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_CANDIDATES = 80;
// Keep the latest handoff visible for a full day. A 30-minute window made the
// HUD disappear shortly after a task finished even though DSH still lists the
// handoff folder; one day keeps the recent result visible without showing
// week-old handoffs in unrelated Codex sessions.
const FRESH_MS = 24 * 60 * 60 * 1000;
const CODEX_HOME = (process.env.CODEX_HOME || "").trim() || path.join(os.homedir(), ".codex");
const DOWNSTREAM_PREF_PATH = path.join(CODEX_HOME, "dsh-handoff-downstream.json");
const DSH_MCP_URL = (process.env.DSH_MCP_URL || "").trim() || "http://127.0.0.1:8790/mcp";
const DSH_MCP_TOKEN_PATH = path.join(DSH_HOME, "dsh-as-mcp", "token");
const CATALOG_TTL_MS = 5 * 60 * 1000;

// ---------------------------------------------------------------------------
// Minimal DSH MCP client. Used only to list downstream models and to call
// `session_set_model` when the user changes the selector in the handoff bar.
// The DSH MCP token stays in this backend process; it is never sent to the
// renderer, written into snapshots, or logged.
// ---------------------------------------------------------------------------
let mcpSessionId = "";
let mcpInitPromise = null;
let mcpNextId = 1;

function readMcpToken() {
  const envToken = (process.env.DSH_AS_MCP_TOKEN || "").trim();
  if (envToken) return envToken;
  try {
    return fs.readFileSync(DSH_MCP_TOKEN_PATH, "utf8").trim();
  } catch {
    return "";
  }
}

function parseMcpMessages(text) {
  const out = [];
  const trimmed = String(text || "").trim();
  if (!trimmed) return out;
  try {
    const parsed = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    // Streamable HTTP servers may answer with an SSE stream.
  }
  for (const line of trimmed.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    try {
      const parsed = JSON.parse(payload);
      if (Array.isArray(parsed)) out.push(...parsed);
      else out.push(parsed);
    } catch {
      /* ignore keep-alive or partial frames */
    }
  }
  return out;
}

async function mcpRequest(method, params, { timeoutMs = 15000, notification = false } = {}) {
  const token = readMcpToken();
  if (!token) throw new Error("DSH MCP token 不可用（未找到 ~/.dsh/dsh-as-mcp/token）");
  const headers = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream",
    "Authorization": `Bearer ${token}`,
  };
  if (mcpSessionId) headers["Mcp-Session-Id"] = mcpSessionId;
  const id = notification ? undefined : mcpNextId++;
  const body = { jsonrpc: "2.0", method, params };
  if (id !== undefined) body.id = id;
  const response = await fetch(DSH_MCP_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const sid = response.headers.get("mcp-session-id");
  if (sid) mcpSessionId = sid;
  const text = await response.text();
  if (!response.ok) {
    const error = new Error(`DSH MCP HTTP ${response.status}`);
    error.httpStatus = response.status;
    throw error;
  }
  if (notification) return null;
  const messages = parseMcpMessages(text);
  const found = messages.find((message) => message && message.id === id);
  if (!found) {
    const error = new Error("DSH MCP 未返回响应");
    error.invalidSession = true;
    throw error;
  }
  return found;
}

async function ensureMcpSession() {
  if (mcpSessionId) return;
  if (!mcpInitPromise) {
    mcpInitPromise = (async () => {
      try {
        await mcpRequest("initialize", {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "codexpp-dsh-handoff", version: "0.2.0" },
        }, { timeoutMs: 12000 });
        await mcpRequest("notifications/initialized", {}, { timeoutMs: 8000, notification: true }).catch(() => {});
      } catch (error) {
        mcpSessionId = "";
        throw error;
      } finally {
        mcpInitPromise = null;
      }
    })();
  }
  await mcpInitPromise;
}

async function mcpTool(name, args, timeoutMs = 15000) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await ensureMcpSession();
      const response = await mcpRequest("tools/call", { name, arguments: args || {} }, { timeoutMs });
      if (response.error) throw new Error(String(response.error.message || JSON.stringify(response.error)));
      const result = response.result || {};
      if (result.isError) {
        const message = (result.content || []).map((part) => part?.text).filter(Boolean).join("\n");
        throw new Error(message || `${name} failed`);
      }
      if (result.structuredContent !== undefined) return result.structuredContent;
      const text = (result.content || []).map((part) => part?.text).filter(Boolean).join("\n");
      if (!text) return {};
      try {
        return JSON.parse(text);
      } catch {
        return { text };
      }
    } catch (error) {
      lastError = error;
      const status = error?.httpStatus;
      const sessionProblem = status === 401 || status === 404 || error?.invalidSession === true;
      if (attempt === 0 && sessionProblem) {
        mcpSessionId = "";
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

function unquoteYaml(value) {
  let text = String(value || "").trim();
  if (text.length >= 2 && ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'")))) {
    text = text.slice(1, -1);
  }
  return text;
}

// Read reasoning effort levels from the DSH profile's YAML patch. dsh_info
// advertises providers and model ids, but not their effort ladders. This is a
// deliberately small indentation parser for the `config.providers.<id>.models`
// tree; if the file is missing or changes shape the model still works, its
// effort selector just falls back to "model default".
function parseEffortsFromYaml(text) {
  const out = new Map();
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  let start = -1;
  let baseIndent = 0;
  for (let i = 0; i < lines.length; i++) {
    const match = /^(\s*)providers:\s*(?:#.*)?$/.exec(lines[i]);
    if (match) {
      start = i + 1;
      baseIndent = match[1].length;
      break;
    }
  }
  if (start < 0) return out;
  let providerIndent = null;
  let provider = null;
  let modelsIndent = null;
  let model = null;
  let effortsIndent = null;
  for (let i = start; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const indent = raw.match(/^\s*/)[0].length;
    if (indent <= baseIndent) break;
    if (providerIndent === null) {
      if (!/^[^:#][^:]*?:\s*$/.test(trimmed)) continue;
      providerIndent = indent;
    }
    if (indent === providerIndent) {
      const match = /^([^:#][^:]*?):\s*(?:#.*)?$/.exec(trimmed);
      if (match) {
        provider = unquoteYaml(match[1]);
        if (!out.has(provider)) out.set(provider, new Map());
        modelsIndent = null;
        model = null;
        effortsIndent = null;
      }
      continue;
    }
    if (!provider) continue;
    if (trimmed === "models:" && indent > providerIndent) {
      modelsIndent = indent;
      model = null;
      effortsIndent = null;
      continue;
    }
    if (modelsIndent === null) continue;
    if (indent === modelsIndent + 2 && trimmed.startsWith("- ")) {
      const match = /^-\s+id:\s*(.+?)\s*(?:#.*)?$/.exec(trimmed);
      if (match) {
        model = unquoteYaml(match[1]);
        out.get(provider).set(model, []);
        effortsIndent = null;
      }
      continue;
    }
    if (!model) continue;
    if (trimmed === "reasoningEfforts:" && indent > modelsIndent + 2) {
      effortsIndent = indent;
      continue;
    }
    if (effortsIndent !== null && indent > effortsIndent) {
      const match = /^([A-Za-z0-9_.-]+):/.exec(trimmed);
      if (match) {
        const levels = out.get(provider).get(model);
        if (!levels.includes(match[1])) levels.push(match[1]);
      }
      continue;
    }
    if (effortsIndent !== null && indent <= effortsIndent) effortsIndent = null;
  }
  return out;
}

function loadModelEfforts() {
  const profiles = path.join(DSH_HOME, "profiles");
  const candidates = [
    path.join(profiles, (process.env.DSH_PROFILE || "desktop").trim() || "desktop", "cordis.patch.yml"),
  ];
  let dirs = [];
  try {
    dirs = fs.readdirSync(profiles, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  } catch {
    dirs = [];
  }
  for (const name of dirs) candidates.push(path.join(profiles, name, "cordis.patch.yml"));
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue;
      const parsed = parseEffortsFromYaml(fs.readFileSync(file, "utf8"));
      if (parsed.size > 0) return parsed;
    } catch {
      /* try next profile candidate */
    }
  }
  return new Map();
}

let catalogCache = null;
let catalogCacheAt = 0;
let catalogPromise = null;

function defaultSelectionFrom(providers) {
  const preferred = [
    ["open-design", "deepseek-v4.1-flash-1214"],
    ["open-design", "deepseek-v4.1-flash-eco"],
  ];
  const chooseEffort = (model) => {
    if (!model || !model.efforts.length) return "";
    if (model.efforts.includes("max")) return "max";
    return model.efforts[model.efforts.length - 1];
  };
  for (const [providerId, modelId] of preferred) {
    const provider = providers.find((item) => item.id === providerId);
    const model = provider?.models.find((item) => item.id === modelId);
    if (provider && model) return { provider: provider.id, model: model.id, reasoningEffort: chooseEffort(model) };
  }
  const provider = providers[0];
  const model = provider?.models[0];
  if (!provider || !model) return { provider: "", model: "", reasoningEffort: "" };
  return { provider: provider.id, model: model.id, reasoningEffort: chooseEffort(model) };
}

async function getCatalog(force = false) {
  if (!force && catalogCache && Date.now() - catalogCacheAt < CATALOG_TTL_MS) return catalogCache;
  if (!catalogPromise) {
    catalogPromise = (async () => {
      const info = await mcpTool("dsh_info", { includeModels: true }, 30000);
      const rawCatalog = info?.catalog || {};
      const names = new Map((rawCatalog.providers || []).map((entry) => [String(entry.id), String(entry.name || entry.id)]));
      const efforts = loadModelEfforts();
      const providers = [];
      for (const entry of rawCatalog.providerModels || []) {
        const id = String(entry?.provider || "");
        const models = Array.isArray(entry?.models) ? entry.models.filter((model) => model && model.id) : [];
        if (!id || models.length === 0) continue;
        providers.push({
          id,
          name: names.get(id) || id,
          models: models.map((model) => ({
            id: String(model.id),
            name: String(model.name || model.id),
            efforts: efforts.get(id)?.get(String(model.id)) || [],
          })),
        });
      }
      if (providers.length === 0) throw new Error("DSH 当前没有返回任何可用模型");
      const catalog = { generatedAt: Date.now(), providers, defaults: defaultSelectionFrom(providers) };
      catalogCache = catalog;
      catalogCacheAt = Date.now();
      return catalog;
    })().finally(() => { catalogPromise = null; });
  }
  return catalogPromise;
}

function readDownstreamPreference() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DOWNSTREAM_PREF_PATH, "utf8"));
    if (!parsed || typeof parsed !== "object") return null;
    const provider = String(parsed.provider || "").trim();
    const model = String(parsed.model || "").trim();
    if (!provider || !model) return null;
    return {
      version: 1,
      provider,
      model,
      reasoningEffort: parsed.reasoningEffort ? String(parsed.reasoningEffort) : null,
      updatedAt: finiteNumber(parsed.updatedAt),
    };
  } catch {
    return null;
  }
}

function writeDownstreamPreference(selection) {
  fs.mkdirSync(path.dirname(DOWNSTREAM_PREF_PATH), { recursive: true });
  const payload = {
    version: 1,
    provider: selection.provider,
    model: selection.model,
    reasoningEffort: selection.reasoningEffort || null,
    updatedAt: Date.now(),
  };
  const tmp = `${DOWNSTREAM_PREF_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  fs.renameSync(tmp, DOWNSTREAM_PREF_PATH);
  return payload;
}

function validateSelection(catalog, input) {
  const providerId = String(input?.provider || "").trim();
  const modelId = String(input?.model || "").trim();
  const provider = catalog.providers.find((item) => item.id === providerId);
  if (!provider) throw new Error(`未知的 DSH 供应商：${providerId || "(空)"}`);
  const model = provider.models.find((item) => item.id === modelId);
  if (!model) throw new Error(`供应商 ${provider.id} 没有模型：${modelId || "(空)"}`);
  let effort = input?.reasoningEffort == null ? "" : String(input.reasoningEffort).trim();
  if (effort) {
    if (model.efforts.length === 0) throw new Error(`模型 ${model.id} 未声明思考档位，不能指定 ${effort}`);
    if (!model.efforts.includes(effort)) throw new Error(`模型 ${model.id} 不支持思考档位 ${effort}（可选：${model.efforts.join(" / ")}）`);
  }
  return { provider: provider.id, model: model.id, reasoningEffort: effort || null };
}

function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

function rowVal(rows, key) {
  const entry = rows && rows[key];
  if (entry && typeof entry === "object" && "val" in entry) return entry.val;
  return entry;
}

function normalizePath(value) {
  let text = String(value || "").trim();
  // Codex sessions report the Windows extended-length prefix (\\?\E:\...).
  if (/^\\\\\?\\UNC\\/i.test(text)) text = `\\\\${text.slice(8)}`;
  else if (/^\\\\\?\\/i.test(text)) text = text.slice(4);
  return text.replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase();
}

function finiteNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function shortText(value, max) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function parseSessionFile(filePath, stat) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
  const record = parsed && parsed.record;
  if (!record || !record.rows) return null;

  const rows = record.rows;
  const id = path.basename(filePath, ".json");
  const cwd = String(rowVal(rows, "workingDirectory") || record.identity?.cwd || "").trim();
  const titleValue = rowVal(rows, "title");
  const titleSnapshot = rowVal(rows, "titleSnapshot");
  const titleInput = rowVal(rows, "titleInput");
  const outline = rowVal(rows, "turnOutline");
  const firstTurn = Array.isArray(outline?.turns) ? outline.turns[0] : null;
  const prompt =
    String(titleInput?.first?.text || firstTurn?.prompt || "").trim();
  let title = String(titleValue || titleSnapshot?.title || "").trim();
  if (!title && prompt) title = shortText(prompt, 48);

  const modelSelection = rowVal(rows, "modelSelection") || {};
  const lastUsed = modelSelection.lastUsed || {};
  const pending = modelSelection.pending && typeof modelSelection.pending === "object"
    ? modelSelection.pending
    : null;
  // DSH keeps a pending row even when it was set back to the same route the
  // session already uses. Only surface it when it actually differs from
  // lastUsed, otherwise the HUD would claim a switch is still pending.
  const pendingDiff = Boolean(pending && pending.model) && (
    String(pending.provider || "") !== String(lastUsed.provider || "") ||
    String(pending.model || "") !== String(lastUsed.model || "") ||
    String(pending.reasoningEffort || "") !== String(lastUsed.reasoningEffort || "")
  );
  const model = {
    provider: String(lastUsed.provider || ""),
    model: String(lastUsed.model || ""),
    reasoningEffort: String(lastUsed.reasoningEffort || ""),
    pending: pendingDiff
      ? {
          provider: String(pending.provider || ""),
          model: String(pending.model || ""),
          reasoningEffort: pending.reasoningEffort ? String(pending.reasoningEffort) : "",
        }
      : null,
  };

  const tokenUsage = rowVal(rows, "tokenUsage") || {};
  const totals = tokenUsage.totals || {};
  let tokens =
    finiteNumber(totals.uncachedInputTokens) +
    finiteNumber(totals.outputTokens) +
    finiteNumber(totals.cacheReadTokens) +
    finiteNumber(totals.cacheWriteTokens);
  if (tokens === 0) {
    tokens = finiteNumber(rowVal(rows, "tokenMeasurement")?.anchor?.usage?.totalTokens);
  }

  const stats = rowVal(rows, "sessionStats") || {};
  const turnBoundary = rowVal(rows, "turnBoundary") || {};
  const approvalState = rowVal(rows, "approvalState") || {};
  const openStep = stats.openStep || null;
  const running =
    turnBoundary.openTurnStartSeq !== null && turnBoundary.openTurnStartSeq !== undefined
      ? true
      : approvalState.turnOpen === true || Boolean(openStep);

  const activeQuestions = rowVal(rows, "userQuestions")?.questions?.active;
  const pendingQuestion = Array.isArray(activeQuestions) ? activeQuestions.length : 0;

  const team = rowVal(rows, "agentTeam") || {};
  const catalog = rowVal(rows, "subagentCatalog") || {};
  const subagentValues = Array.isArray(catalog?.head?.values)
    ? catalog.head.values
    : Array.isArray(catalog?.values)
      ? catalog.values
      : [];
  const teamTasks = Array.isArray(team.tasks) ? team.tasks.length : 0;

  const lastPromptAt = finiteNumber(rowVal(rows, "sessionListMetadata")?.lastPromptAt);
  const lastMessageAt = finiteNumber(rowVal(rows, "timeContext")?.lastMessageTime);
  const titleAt = finiteNumber(titleSnapshot?.updatedAt);
  const mtime = finiteNumber(stat.mtimeMs, Date.now());
  const lastActivityAt = Math.max(lastMessageAt, lastPromptAt, titleAt);
  // DSH may rewrite a projection cache for reasons unrelated to new activity
  // (for example when a session is inspected), so file mtime alone is not a
  // reliable "last activity" time for finished sessions.
  const updatedAt = running ? Math.max(lastActivityAt, mtime) : lastActivityAt || mtime;
  const startedAt = running
    ? finiteNumber(openStep?.startTime) || lastPromptAt || updatedAt
    : lastPromptAt || lastMessageAt || updatedAt;
  // DSH's wall-clock metadata is not a reliable turn timer: lastPromptAt is
  // the latest prompt/steer injection, not the start of the turn, and
  // openStep.startTime resets every step. Use DSH's own accumulated active
  // work instead (llmMs + toolMs; for a running turn add the open step time).
  // For turns that predate these stats, fall back to the wall-clock formula.
  const llmMs = finiteNumber(stats.llmMs);
  const toolMs = finiteNumber(stats.toolMs);
  const hasActiveStats = llmMs > 0 || toolMs > 0;
  const openStepElapsedMs = running && openStep?.startTime
    ? Math.max(0, Date.now() - finiteNumber(openStep.startTime))
    : 0;
  const wallElapsedMs = running
    ? Math.max(0, Date.now() - startedAt)
    : lastPromptAt && lastMessageAt
      ? Math.max(0, lastMessageAt - lastPromptAt)
      : Math.max(0, updatedAt - startedAt);
  const elapsedMs = hasActiveStats
    ? Math.max(0, llmMs + toolMs + openStepElapsedMs)
    : wallElapsedMs;

  const handoff = /codex\s*(?:→|->|↔|<=>)/i.test(title) || /codex\s*(?:→|->|↔|<=>)/i.test(prompt);

  return {
    id,
    title,
    cwd,
    prompt: shortText(prompt, 240),
    handoff,
    running,
    tokens,
    steps: finiteNumber(stats.steps),
    turns: finiteNumber(stats.turns),
    openStep: openStep
      ? { turn: finiteNumber(openStep.turn), step: finiteNumber(openStep.step) }
      : null,
    pendingQuestion,
    teamEnabled: team.enabled === true,
    teamTasks,
    subagentCount: subagentValues.length,
    model,
    lastPromptAt,
    updatedAt,
    startedAt,
    elapsedMs,
    wallElapsedMs,
    activeStats: hasActiveStats ? { llmMs, toolMs, openStepElapsedMs } : null,
    source: "dsh-projcache",
  };
}

function listRootSessions() {
  let files;
  try {
    files = fs.readdirSync(SESSIONS_DIR, { withFileTypes: true });
  } catch {
    return [];
  }
  const now = Date.now();
  const seen = new Set();
  const rows = [];
  for (const entry of files) {
    if (!entry.isFile() || !entry.name.startsWith("session-") || !entry.name.endsWith(".json")) continue;
    const filePath = path.join(SESSIONS_DIR, entry.name);
    let stat;
    try {
      stat = fs.statSync(filePath);
    } catch {
      continue;
    }
    if (now - stat.mtimeMs > MAX_FILE_AGE_MS) continue;
    seen.add(filePath);
    const cached = CACHE.get(filePath);
    if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
      rows.push(cached.session);
      continue;
    }
    const session = parseSessionFile(filePath, stat);
    if (!session) {
      CACHE.delete(filePath);
      continue;
    }
    CACHE.set(filePath, { mtimeMs: stat.mtimeMs, size: stat.size, session });
    rows.push(session);
  }
  for (const key of CACHE.keys()) {
    if (!seen.has(key)) CACHE.delete(key);
  }
  rows.sort((a, b) => b.updatedAt - a.updatedAt);
  return rows;
}

function buildSnapshot(params = {}) {
  const now = Date.now();
  const cwd = typeof params.cwd === "string" ? params.cwd.trim() : "";
  const limit = clamp(params.limit ?? 12, 1, 30);
  const all = listRootSessions().filter((session) => now - session.updatedAt <= MAX_FILE_AGE_MS);
  const scoped = cwd
    ? all.filter((session) => normalizePath(session.cwd) === normalizePath(cwd))
    : all;
  const recentScoped = scoped.filter((session) => now - session.updatedAt <= READ_WINDOW_MS);
  const pool = recentScoped.length > 0 ? recentScoped : scoped;

  let primary;
  if (cwd) {
    primary =
      pool.find((session) => session.handoff && session.running) ||
      pool.find((session) => session.handoff) ||
      pool.find((session) => session.running) ||
      pool[0] ||
      null;
  } else {
    primary =
      pool.find((session) => session.handoff && session.running) ||
      pool.find((session) => session.handoff) ||
      pool.find((session) => session.running) ||
      pool[0] ||
      null;
  }

  return {
    generatedAt: now,
    dshHome: DSH_HOME,
    cwd: cwd || null,
    freshMs: FRESH_MS,
    activeCount: all.filter((session) => session.running).length,
    primary,
    sessions: (pool.length > 0 ? pool : all).slice(0, limit),
    downstream: readDownstreamPreference(),
  };
}

export default ({ log } = {}) => ({
  async snapshot(params) {
    try {
      return buildSnapshot(params || {});
    } catch (error) {
      if (typeof log === "function") log(`snapshot failed: ${error?.message || error}`);
      throw error;
    }
  },
  async catalog(params) {
    try {
      return await getCatalog(Boolean(params && params.force));
    } catch (error) {
      if (typeof log === "function") log(`catalog failed: ${error?.message || error}`);
      throw error;
    }
  },
  async setDownstream(params) {
    const args = params || {};
    let catalog;
    try {
      catalog = await getCatalog(false);
    } catch (error) {
      throw new Error(`无法读取 DSH 模型目录：${error?.message || error}`);
    }
    const selection = validateSelection(catalog, args);
    const sessionId = typeof args.sessionId === "string" ? args.sessionId.trim() : "";
    let appliedToSession = null;
    if (sessionId) {
      if (!/^session-[0-9A-Za-z-]+$/.test(sessionId)) throw new Error("无效的 DSH 会话 id");
      if (!fs.existsSync(path.join(SESSIONS_DIR, `${sessionId}.json`))) throw new Error("找不到该 DSH 会话，可能已被移除");
      const callArgs = { sessionId, provider: selection.provider, model: selection.model };
      if (selection.reasoningEffort) callArgs.reasoningEffort = selection.reasoningEffort;
      try {
        await mcpTool("session_set_model", callArgs, 15000);
        appliedToSession = sessionId;
      } catch (error) {
        throw new Error(`切换当前 DSH 会话失败：${error?.message || error}`);
      }
    }
    let preference = null;
    if (args.saveDefault !== false) preference = writeDownstreamPreference(selection);
    return {
      ok: true,
      selection,
      preference,
      appliedToSession,
      savedDefault: Boolean(preference),
    };
  },
  async health() {
    let count = 0;
    try {
      count = fs.readdirSync(SESSIONS_DIR).filter((name) => name.startsWith("session-") && name.endsWith(".json")).length;
    } catch {
      count = -1;
    }
    return { ok: count >= 0, dshHome: DSH_HOME, sessionsDir: SESSIONS_DIR, sessionFiles: count };
  },
});
