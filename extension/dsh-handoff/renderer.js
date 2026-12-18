/**
 * DSH handoff HUD, injected into the Codex window by Codex++.
 *
 * Two-layer card above the composer:
 *   row 1: Codex <-> DSH stage, task title, progress/usage stats
 *   row 2: downstream selector (provider if there is a choice, model, reasoning effort)
 * When no DSH handoff is active the same controls collapse into a slim
 * "下游待命" bar so the next handoff can be configured in advance.
 */
codexPlus.extension({
  inject: ["sessionQuery"],
  async apply(ctx) {
    const CSS = `
      .dshh { margin: 6px 0 2px; min-width: 0; color: inherit; }
      .dshh-card { position: relative; overflow: hidden; min-width: 0; border: 1px solid rgba(128,128,128,.24);
        border-radius: 11px; background: rgba(128,128,128,.055);
        font: 12px/1.3 ui-sans-serif, system-ui, "Segoe UI", "Microsoft YaHei", sans-serif; }
      .dshh-main { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 7px 10px 6px; }
      .dshh-brand { display: inline-flex; align-items: center; gap: 3px; flex: none; }
      /* Brand marks (OpenAI/Codex knot and DeepSeek whale) sit on small white
         tiles so both stay recognizable in light and dark Codex UI. Stage
         feedback is carried by the ring; dot/progress animations stay intact. */
      .dshh-ico { width: 20px; height: 20px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center;
        background: #ffffff; color: #111827; box-shadow: 0 0 0 1px rgba(15,23,42,.10), 0 1px 2px rgba(15,23,42,.08);
        transition: box-shadow .25s ease, transform .25s ease; flex: none; }
      .dshh-ico svg { width: 15px; height: 15px; display: block; }
      .dshh-ico.dshh-codex { color: #111827; }
      .dshh-ico.dshh-dsh { color: #4d6bfe; }
      .dshh-link { opacity: .55; font-size: 11px; line-height: 1; }
      .dshh[data-stage="dsh"] .dshh-dsh, .dshh[data-stage="done"] .dshh-dsh { box-shadow: 0 0 0 1.5px rgba(11,155,136,.55), 0 1px 3px rgba(11,155,136,.22); }
      .dshh[data-stage="question"] .dshh-dsh { box-shadow: 0 0 0 1.5px rgba(183,121,31,.60), 0 1px 3px rgba(183,121,31,.22); }
      .dshh[data-stage="codex"] .dshh-codex, .dshh[data-stage="done"] .dshh-codex,
      .dshh[data-stage="preparing"] .dshh-codex { box-shadow: 0 0 0 1.5px rgba(22,163,74,.55), 0 1px 3px rgba(22,163,74,.22); }
      .dshh-stage { display: inline-flex; align-items: center; gap: 5px; flex: none; font-weight: 600; white-space: nowrap; }
      .dshh-dot { width: 7px; height: 7px; border-radius: 50%; background: #8a8f98; flex: none; }
      .dshh[data-stage="dsh"] .dshh-dot { background: #0b9b88; animation: dshh-pulse 1.3s ease-in-out infinite; }
      .dshh[data-stage="codex"] .dshh-dot { background: #16a34a; animation: dshh-pulse 1.6s ease-in-out infinite; }
      .dshh[data-stage="done"] .dshh-dot { background: #16a34a; }
      .dshh[data-stage="question"] .dshh-dot { background: #d97706; animation: dshh-pulse 1s ease-in-out infinite; }
      .dshh[data-stage="preparing"] .dshh-dot { background: #16a34a; animation: dshh-pulse 1.5s ease-in-out infinite; }
      .dshh[data-stage="idle"] .dshh-dot { background: #0b9b88; opacity: .75; }
      .dshh[data-stage="idle"] .dshh-stage { opacity: .86; }
      .dshh-title { flex: 1 1 auto; min-width: 40px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; opacity: .94; }
      .dshh-stats { flex: none; opacity: .68; font-size: 11.5px; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .dshh-controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; padding: 6px 10px 7px;
        border-top: 1px solid rgba(128,128,128,.14); }
      .dshh-down-label { flex: none; font-size: 10.5px; line-height: 1; letter-spacing: .35px; font-weight: 600;
        color: rgba(128,128,128,.95); white-space: nowrap; }
      .dshh-sel { height: 24px; min-width: 0; max-width: 100%; padding: 1px 6px; border: 1px solid rgba(128,128,128,.28);
        border-radius: 7px; background: rgba(128,128,128,.10); color: inherit; font: inherit; font-size: 11.5px; line-height: 1.2;
        cursor: pointer; outline: none; }
      .dshh-sel:hover { border-color: rgba(128,128,128,.5); background: rgba(128,128,128,.15); }
      .dshh-sel:focus-visible { outline: 2px solid rgba(11,155,136,.45); outline-offset: 1px; }
      .dshh-sel:disabled { opacity: .55; cursor: default; }
      .dshh-sel option { color: #111827; background: #ffffff; }
      .dshh-provider { flex: 0 1 auto; max-width: 150px; }
      .dshh-model { flex: 1 1 160px; min-width: 96px; max-width: 270px; }
      .dshh-effort { flex: 0 0 auto; min-width: 72px; max-width: 112px; }
      .dshh-provider-static { flex: none; padding: 2px 7px; border-radius: 999px; background: rgba(128,128,128,.10);
        font-size: 11px; opacity: .82; white-space: nowrap; }
      .dshh-status { margin-left: auto; flex: 0 1 auto; min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis;
        white-space: nowrap; font-size: 11px; color: rgba(128,128,128,.95); }
      .dshh-status.ok { color: #0b9b88; }
      .dshh-status.err { color: #b91c1c; }
      .dshh-status.busy { opacity: .72; }
      .dshh-refresh { flex: none; width: 22px; height: 22px; padding: 0; display: inline-flex; align-items: center; justify-content: center;
        border: 1px solid transparent; border-radius: 7px; background: transparent; color: inherit; opacity: .55; cursor: pointer;
        font-size: 14px; line-height: 1; }
      .dshh-refresh:hover { opacity: 1; background: rgba(128,128,128,.12); }
      .dshh-refresh:disabled { opacity: .25; cursor: default; }
      .dshh-progress { height: 3px; background: rgba(128,128,128,.15); overflow: hidden; position: relative; }
      .dshh-fill { display: block; height: 100%; width: 100%; border-radius: inherit; background: #8a8f98; transition: width .25s ease; }
      .dshh[data-stage="dsh"] .dshh-fill { width: 38%; background: #0b9b88; animation: dshh-slide 1.25s ease-in-out infinite; }
      .dshh[data-stage="codex"] .dshh-fill { width: 34%; background: #16a34a; animation: dshh-slide 1.6s ease-in-out infinite; }
      .dshh[data-stage="question"] .dshh-fill { width: 34%; background: #d97706; animation: dshh-slide 1.2s ease-in-out infinite; }
      .dshh[data-stage="preparing"] .dshh-fill { width: 30%; background: #16a34a; animation: dshh-slide 1.5s ease-in-out infinite; }
      .dshh[data-stage="done"] .dshh-fill { width: 100%; background: #16a34a; }
      .dshh[data-stage="offline"] .dshh-fill { width: 100%; background: #dc2626; }

      /* Idle: one slim standby row with the same controls available for pre-selection. */
      .dshh[data-mode="idle"] .dshh-card { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 6px 10px; }
      .dshh[data-mode="idle"] .dshh-main { flex: none; padding: 0; gap: 7px; }
      .dshh[data-mode="idle"] .dshh-title, .dshh[data-mode="idle"] .dshh-stats,
      .dshh[data-mode="idle"] .dshh-progress { display: none; }
      .dshh[data-mode="idle"] .dshh-controls { flex: 1 1 320px; padding: 0; border-top: none; }
      /* Keep the standby state a true one-line strip: ordinary status text is
         redundant there. Errors still get their own line so they cannot be missed. */
      .dshh[data-mode="idle"] .dshh-status { display: none; }
      .dshh[data-mode="idle"] .dshh-status.err { display: block; flex-basis: 100%; margin-left: 0; white-space: normal; }

      /* Offline: visible red bar instead of silently disappearing. */
      .dshh[data-stage="offline"] .dshh-dot { background: #dc2626; }
      .dshh[data-stage="offline"] .dshh-stage { color: #b91c1c; }
      .dshh[data-mode="offline"] .dshh-card { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 6px 10px;
        border-color: rgba(220,38,38,.35); background: rgba(220,38,38,.06); }
      .dshh[data-mode="offline"] .dshh-main { flex: none; padding: 0; gap: 7px; }
      .dshh[data-mode="offline"] .dshh-title, .dshh[data-mode="offline"] .dshh-stats,
      .dshh[data-mode="offline"] .dshh-controls, .dshh[data-mode="offline"] .dshh-progress { display: none; }
      .dshh-offline { display: none; }
      .dshh[data-mode="offline"] .dshh-offline { display: block; flex: 1 1 180px; min-width: 0; }
      .dshh-offline-text { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; color: #b91c1c; }

      @keyframes dshh-slide { 0% { transform: translateX(-110%); } 60%,100% { transform: translateX(280%); } }
      @keyframes dshh-pulse { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: .35; transform: scale(.82); } }
      @media (max-width: 820px) {
        .dshh-stats { display: none; }
        .dshh-model { flex-basis: 120px; }
        .dshh-status { margin-left: 0; flex-basis: 100%; white-space: normal; }
      }
      @media (prefers-reduced-motion: reduce) { .dshh-dot, .dshh-fill { animation: none !important; } }
    `;

    const ICON_CODEX = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/></svg>`;
    const ICON_DSH = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M23.748 4.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5 5.5 0 0 1-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12 12 0 0 0-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3 3 0 0 1-.465.136 9.6 9.6 0 0 0-2.883-.101c-1.885.21-3.39 1.1-4.497 2.622C.082 8.776-.231 10.854.152 13.02c.403 2.284 1.568 4.175 3.36 5.653 1.857 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.132-.284 4.994-1.86.47.234.962.328 1.78.398.629.058 1.235-.031 1.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926 1.095-1.295 2.768-3.598 3.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2 4.2 0 0 0 1.545-.475c1.397-.763 1.96-2.016 2.093-3.517.02-.23-.004-.467-.247-.588M11.58 18.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7 4.7 0 0 1 1.53-.038c2.131.311 3.946 1.264 5.467 2.774.868.86 1.525 1.887 2.202 2.89.72 1.066 1.494 2.082 2.48 2.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306 0 0 1 .415-.287.3.3 0 0 1 .113.074.3.3 0 0 1 .086.214c0 .17-.136.307-.308.307a.303.303 0 0 1-.306-.307m3.11 1.596c-.2.081-.4.151-.591.16a1.25 1.25 0 0 1-.798-.254c-.274-.23-.47-.358-.551-.758a1.7 1.7 0 0 1 .015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6 0 0 1-.254-.078.253.253 0 0 1-.114-.358 1 1 0 0 1 .192-.21c.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45"/></svg>`;

    const state = {
      hosts: new Map(),
      data: null,
      catalog: null,
      catalogAt: 0,
      catalogLoading: true,
      catalogError: "",
      preference: null,
      currentId: "",
      cwd: "",
      codexModel: "",
      infoFor: "",
      statuses: new Map(),
      polling: false,
      lastError: "",
      busy: false,
      pendingSelection: null,
      optimistic: null,
      actionError: "",
      flash: null,
    };
    window.__dshHandoffDebug = state;

    ctx.effect(() => {
      const style = document.createElement("style");
      style.id = "dsh-handoff-style";
      style.textContent = CSS;
      document.head.appendChild(style);
      return () => style.remove();
    });

    function formatTokens(value) {
      const n = Number(value) || 0;
      if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
      if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
      return String(n);
    }

    function formatClock(ms) {
      const total = Math.max(0, Math.round((Number(ms) || 0) / 1000));
      const h = Math.floor(total / 3600);
      const m = Math.floor((total % 3600) / 60);
      const s = total % 60;
      if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }

    function shortTitle(title) {
      const value = String(title || "").trim();
      return value.replace(/^Codex\s*(?:→|->|↔|<=>)\s*DSH\s*[·:\-]?\s*/i, "") || value;
    }

    function providerById(id) {
      return (state.catalog?.providers || []).find((provider) => provider.id === id) || null;
    }

    function modelOf(provider, id) {
      return provider?.models?.find((model) => model.id === id) || null;
    }

    function modelLabel(model) {
      if (!model) return "";
      return model.name && model.name !== model.id ? `${model.name} · ${model.id}` : model.id;
    }

    function defaultEffort(model) {
      if (!model || !Array.isArray(model.efforts) || model.efforts.length === 0) return "";
      if (model.efforts.includes("max")) return "max";
      return model.efforts[model.efforts.length - 1];
    }

    function selectionFromModel(model) {
      const pending = model?.pending && model.pending.model ? model.pending : null;
      const source = pending || model || {};
      return {
        provider: String(source.provider || ""),
        model: String(source.model || ""),
        reasoningEffort: String(source.reasoningEffort || ""),
        pending: Boolean(pending),
      };
    }

    function sameSelection(a, b) {
      return Boolean(a && b) && a.provider === b.provider && a.model === b.model && (a.reasoningEffort || "") === (b.reasoningEffort || "");
    }

    function normalizeSelection(input) {
      const provider = providerById(input.provider);
      const model = modelOf(provider, input.model);
      if (!provider || !model) return null;
      let effort = String(input.reasoningEffort || "");
      if (!model.efforts.includes(effort)) effort = "";
      return { provider: provider.id, model: model.id, reasoningEffort: effort };
    }

    function preferenceSelection() {
      const pref = state.preference;
      if (!pref) return null;
      return normalizeSelection({ provider: pref.provider, model: pref.model, reasoningEffort: pref.reasoningEffort || "" });
    }

    function defaultSelection() {
      const catalog = state.catalog;
      if (!catalog || !Array.isArray(catalog.providers) || catalog.providers.length === 0) {
        if (state.catalogLoading) return null;
        return state.pendingSelection || { provider: "", model: "", reasoningEffort: "" };
      }
      const fromPref = preferenceSelection();
      if (fromPref) return fromPref;
      const preferred = catalog.defaults || {};
      const provider = providerById(preferred.provider) || catalog.providers[0];
      const model = modelOf(provider, preferred.model) || provider.models[0];
      return {
        provider: provider.id,
        model: model.id,
        reasoningEffort: model.efforts.includes(preferred.reasoningEffort) ? preferred.reasoningEffort : defaultEffort(model),
      };
    }

    function freshPrimary() {
      const primary = state.data?.primary;
      if (!primary) return null;
      const status = state.statuses.get(state.currentId) || "idle";
      const freshMs = Number(state.data?.freshMs) || 24 * 60 * 60 * 1000;
      const fresh = primary.running || Date.now() - Number(primary.updatedAt || 0) <= freshMs;
      if (!fresh) return null;
      let stage = "done";
      if (primary.running) stage = primary.pendingQuestion > 0 ? "question" : "dsh";
      else if (primary.handoff && (finiteTurns(primary) === 0 || !primary.lastPromptAt)) stage = "preparing";
      else if (status === "running") stage = "codex";
      return { primary, stage };
    }

    function finiteTurns(primary) {
      const n = Number(primary?.turns);
      return Number.isFinite(n) ? n : 0;
    }

    function effectiveSelection() {
      if (state.busy && state.pendingSelection) return state.pendingSelection;
      const active = freshPrimary();
      if (active) {
        const actual = selectionFromModel(active.primary.model);
        if (state.optimistic && state.optimistic.sessionId === active.primary.id) {
          const recent = Date.now() - state.optimistic.at < 12000;
          if (!recent || sameSelection(actual, state.optimistic.selection)) state.optimistic = null;
          else return { ...state.optimistic.selection, pending: true };
        }
        if (actual.model) return actual;
      }
      return state.pendingSelection || defaultSelection() || { provider: "", model: "", reasoningEffort: "" };
    }

    function setFlash(text, kind = "ok", title = "") {
      state.flash = { text, kind, title: title || text, until: Date.now() + 9000 };
      updateAll();
      setTimeout(() => updateAll(), 9150);
    }

    function buildHost(container) {
      const root = document.createElement("div");
      root.className = "dshh";
      root.dataset.codexPlusExt = "dsh-handoff";
      root.dataset.mode = "idle";
      root.dataset.stage = "idle";
      root.innerHTML = `
        <div class="dshh-card">
          <div class="dshh-main">
            <span class="dshh-brand" aria-hidden="true">
              <span class="dshh-ico dshh-codex">${ICON_CODEX}</span>
              <span class="dshh-link">⇄</span>
              <span class="dshh-ico dshh-dsh">${ICON_DSH}</span>
            </span>
            <span class="dshh-stage"><span class="dshh-dot"></span><span class="dshh-stage-text"></span></span>
            <span class="dshh-title"></span>
            <span class="dshh-stats"></span>
          </div>
          <div class="dshh-controls">
            <span class="dshh-down-label">下游实施</span>
            <select class="dshh-sel dshh-provider" aria-label="下游实施供应商" title="下游实施供应商"></select>
            <span class="dshh-provider-static"></span>
            <select class="dshh-sel dshh-model" aria-label="下游实施模型" title="下游实施模型"></select>
            <select class="dshh-sel dshh-effort" aria-label="下游思考强度" title="下游思考强度"></select>
            <span class="dshh-status" role="status" aria-live="polite"></span>
            <button class="dshh-refresh" type="button" title="刷新 DSH 可用模型与思考档位" aria-label="刷新 DSH 可用模型与思考档位">↻</button>
          </div>
          <div class="dshh-offline"><span class="dshh-offline-text"></span></div>
          <div class="dshh-progress" aria-hidden="true"><span class="dshh-fill"></span></div>
        </div>`;
      container.appendChild(root);
      const host = {
        root,
        stageText: root.querySelector(".dshh-stage-text"),
        title: root.querySelector(".dshh-title"),
        stats: root.querySelector(".dshh-stats"),
        providerSelect: root.querySelector(".dshh-provider"),
        providerStatic: root.querySelector(".dshh-provider-static"),
        modelSelect: root.querySelector(".dshh-model"),
        effortSelect: root.querySelector(".dshh-effort"),
        status: root.querySelector(".dshh-status"),
        refresh: root.querySelector(".dshh-refresh"),
        offlineText: root.querySelector(".dshh-offline-text"),
        sig: "",
      };
      host.providerSelect.addEventListener("change", () => onProviderSelect(host));
      host.modelSelect.addEventListener("change", () => onModelSelect(host));
      host.effortSelect.addEventListener("change", () => onEffortSelect(host));
      host.refresh.addEventListener("click", () => { void loadCatalog(true); });
      state.hosts.set(container, host);
      return host;
    }

    function fillOptions(select, options, value, placeholder) {
      select.textContent = "";
      if (options.length === 0) {
        const option = document.createElement("option");
        option.value = "";
        option.textContent = placeholder || "—";
        option.selected = true;
        select.appendChild(option);
        return;
      }
      for (const item of options) {
        const option = document.createElement("option");
        option.value = item.value;
        option.textContent = item.label;
        option.title = item.title || item.label;
        select.appendChild(option);
      }
      select.value = value;
      if (select.value !== value) select.value = options[0].value;
    }

    function syncControls(host, sel, primary, now) {
      const providers = state.catalog?.providers || [];
      const hasCatalog = providers.length > 0;
      const loading = state.catalogLoading && !hasCatalog;
      const provider = providerById(sel.provider);
      const model = modelOf(provider, sel.model);
      const singleProvider = providers.length === 1;
      host.providerSelect.hidden = providers.length <= 1;
      host.providerStatic.hidden = !singleProvider;
      if (singleProvider) host.providerStatic.textContent = providers[0].name || providers[0].id;
      if (!hasCatalog) host.providerStatic.hidden = true;

      const sig = JSON.stringify([
        providers.map((entry) => [entry.id, entry.name, entry.models.map((item) => [item.id, item.name, item.efforts])]),
        sel.provider, sel.model, sel.reasoningEffort, loading, state.catalogError,
      ]);
      if (host.sig !== sig) {
        host.sig = sig;
        const providerOptions = providers.map((entry) => ({ value: entry.id, label: entry.name || entry.id, title: entry.id }));
        if (sel.provider && !providerOptions.some((item) => item.value === sel.provider)) {
          providerOptions.push({ value: sel.provider, label: `${sel.provider}（当前）`, title: sel.provider });
        }
        fillOptions(host.providerSelect, providerOptions, sel.provider, loading ? "读取下游…" : "无可用供应商");

        const modelOptions = (provider?.models || []).map((entry) => ({ value: entry.id, label: modelLabel(entry), title: entry.id }));
        if (sel.model && !modelOptions.some((item) => item.value === sel.model)) {
          modelOptions.push({ value: sel.model, label: `${sel.model}（当前）`, title: sel.model });
        }
        fillOptions(host.modelSelect, modelOptions, sel.model, loading ? "读取模型…" : provider ? "无可用模型" : "—");

        const efforts = model?.efforts || [];
        const effortOptions = [];
        if (efforts.length > 0) {
          effortOptions.push({ value: "", label: "模型默认", title: "不指定 reasoningEffort，由该模型使用默认档位" });
          for (const effort of efforts) effortOptions.push({ value: effort, label: effort, title: `reasoningEffort: ${effort}` });
        } else {
          effortOptions.push({ value: "", label: model ? "默认（无档位）" : "—", title: model ? "此模型未声明可调思考档位" : "" });
        }
        if (sel.reasoningEffort && !effortOptions.some((item) => item.value === sel.reasoningEffort)) {
          effortOptions.push({ value: sel.reasoningEffort, label: `${sel.reasoningEffort}（当前）`, title: sel.reasoningEffort });
        }
        fillOptions(host.effortSelect, effortOptions, sel.reasoningEffort || "", "—");
      } else {
        host.providerSelect.value = sel.provider;
        host.modelSelect.value = sel.model;
        host.effortSelect.value = sel.reasoningEffort || "";
      }

      const unavailable = !hasCatalog || loading;
      host.providerSelect.disabled = unavailable || state.busy || singleProvider;
      host.modelSelect.disabled = unavailable || state.busy;
      host.effortSelect.disabled = unavailable || state.busy || !model || !(model.efforts?.length > 0);
      host.refresh.disabled = state.busy || state.catalogLoading;
      host.providerSelect.title = "下游实施供应商";
      host.modelSelect.title = sel.model ? `下游实施模型：${sel.model}` : "下游实施模型";
      host.effortSelect.title = model && model.efforts?.length
        ? `下游思考强度：${sel.reasoningEffort || "模型默认"}（可选 ${model.efforts.join(" / ")}）`
        : "该模型未声明可调思考档位";

      let statusText = "";
      let statusClass = "";
      let statusTitle = "";
      if (state.actionError) {
        statusText = "操作失败";
        statusClass = "err";
        statusTitle = state.actionError;
      } else if (state.busy) {
        statusText = "应用中…";
        statusClass = "busy";
        statusTitle = "正在调用 DSH session_set_model";
      } else if (loading) {
        statusText = "读取下游模型…";
        statusClass = "busy";
      } else if (state.catalogError) {
        statusText = hasCatalog ? "刷新失败 · 使用缓存目录" : "模型目录读取失败";
        statusClass = "err";
        statusTitle = state.catalogError;
      } else if (state.lastError) {
        statusText = "状态刷新失败";
        statusClass = "err";
        statusTitle = state.lastError;
      } else if (state.flash && now < state.flash.until) {
        statusText = state.flash.text;
        statusClass = state.flash.kind || "ok";
        statusTitle = state.flash.title || state.flash.text;
      } else if (!primary) {
        statusText = "新交接将使用此设置";
        statusTitle = "新建 DSH 交接会话时，Codex 会读取 ~/.codex/dsh-handoff-downstream.json 并应用此下游配置";
      } else if (sel.pending) {
        statusText = primary.running ? "已切换 · 后续模型调用生效" : "待下一轮生效";
        statusTitle = primary.running
          ? "当前 DSH 回合正在运行；已切换的选择对后续模型调用生效"
          : "当前 DSH 会话空闲；已切换的选择在下一轮生效";
      } else {
        statusText = "已应用到当前会话";
        statusTitle = "当前交接的 DSH 会话使用此下游设置；在运行中切换会对后续模型调用生效";
      }
      host.status.textContent = statusText;
      host.status.className = `dshh-status ${statusClass}`.trim();
      host.status.title = statusTitle;
    }

    function updateHost(host) {
      const now = Date.now();
      const root = host.root;
      const active = freshPrimary();
      const offline = !active && !state.data && Boolean(state.lastError) && !state.polling;
      root.style.display = "";
      if (offline) {
        root.dataset.mode = "offline";
        root.dataset.stage = "offline";
        host.stageText.textContent = "DSH 交接离线";
        host.title.textContent = "";
        host.stats.textContent = "";
        host.offlineText.textContent = String(state.lastError).replace(/\s+/g, " ").slice(0, 180);
        root.title = [
          "DSH 交接后端不可用（HUD 会自动重试）",
          String(state.lastError || ""),
          "",
          "若升级 Codex App 后出现：CODEX_PLUS_NODE 可能指向旧版运行时。",
          "修复：运行 %APPDATA%\\Codex++\\runtime\\repair-runtime.ps1，然后重启 Codex++。",
        ].join("\n");
        return;
      }

      root.dataset.mode = active ? "active" : "idle";
      if (active) {
        const { primary, stage } = active;
        root.dataset.stage = stage;
        host.stageText.textContent =
          stage === "preparing" ? "Codex 准备下游简报"
          : stage === "dsh" ? "DSH 执行中"
          : stage === "question" ? "DSH 等待回答"
          : stage === "codex" ? "Codex 规划 / 审阅"
          : "交接完成";
        host.title.textContent = shortTitle(primary.title) || primary.id;
        if (stage === "preparing") {
          host.stats.textContent = "等待 DSH 开始执行";
        } else {
          const step = primary.openStep?.step ?? primary.steps ?? 0;
          const bits = [];
          if (step) bits.push(`Step ${step}`);
          bits.push(`${formatTokens(primary.tokens)} tok`);
          bits.push(`DSH ${formatClock(primary.elapsedMs)}`);
          if (primary.subagentCount > 0) bits.push(`${primary.subagentCount} 代理`);
          if (stage === "question") bits.push("等待回答");
          host.stats.textContent = bits.join(" · ");
        }
        host.root.title = [
          primary.title,
          primary.cwd ? `cwd: ${primary.cwd}` : "",
          `DSH: ${primary.id}`,
          primary.model?.model ? `model: ${primary.model.provider}/${primary.model.model}${primary.model.reasoningEffort ? ` · ${primary.model.reasoningEffort}` : ""}` : "",
          primary.model?.pending?.model ? `pending: ${primary.model.pending.provider}/${primary.model.pending.model}${primary.model.pending.reasoningEffort ? ` · ${primary.model.pending.reasoningEffort}` : ""}` : "",
          stage === "preparing"
            ? "阶段：Codex 正在生成/注入下游简报，DSH 尚未开始执行"
            : `DSH 活跃执行：${formatClock(primary.elapsedMs)}（llmMs + toolMs${stage === "dsh" || stage === "question" ? " + 当前步骤" : ""}；不是 Codex 总耗时）`,
          `DSH 原始墙钟参考：${formatClock(primary.wallElapsedMs || 0)}（旧版 lastPromptAt 口径，仅调试用）`,
          `tokens: ${primary.tokens} · steps: ${primary.steps} · turns: ${primary.turns}`,
          primary.teamEnabled ? "Agent Teams: on" : "Agent Teams: off",
          primary.pendingQuestion > 0 ? `pending questions: ${primary.pendingQuestion}` : "",
        ].filter(Boolean).join("\n");
      } else {
        root.dataset.stage = "idle";
        host.stageText.textContent = "下游待命";
        host.title.textContent = "";
        host.stats.textContent = "";
        host.root.title = "Codex ↔ DSH 交接：当前没有活跃的 DSH 交接。可以在右侧预设下游供应商、模型与思考强度；新交接会使用这里的默认设置。";
      }
      syncControls(host, effectiveSelection(), active?.primary || null, now);
    }

    function updateAll() {
      for (const host of state.hosts.values()) updateHost(host);
    }

    async function refreshSessionInfo() {
      const id = ctx.currentSessionId();
      state.currentId = id || "";
      if (!id) {
        state.cwd = "";
        state.codexModel = "";
        state.infoFor = "";
        return;
      }
      if (state.infoFor === id) return;
      try {
        const found = await ctx.sessionQuery.filterSessions({ id, limit: 1 });
        const session = Array.isArray(found) ? found[0] : found?.items?.[0];
        if (session) {
          state.cwd = String(session.cwd || "");
          state.codexModel = String(session.model || "");
          state.infoFor = id;
        }
      } catch {
        /* keep the previous cwd; backend falls back to the latest DSH session */
      }
    }

    async function loadCatalog(force = false) {
      if (state.catalogLoading && !force && state.catalog) return;
      state.catalogLoading = true;
      state.catalogError = "";
      updateAll();
      try {
        const catalog = await ctx.backend.call("catalog", { force: Boolean(force) }, { timeout: 35000 });
        if (!catalog || !Array.isArray(catalog.providers)) throw new Error("DSH 返回的模型目录格式无效");
        state.catalog = catalog;
        state.catalogAt = Date.now();
      } catch (error) {
        state.catalogError = String(error?.message || error || "读取 DSH 模型目录失败");
      } finally {
        state.catalogLoading = false;
        updateAll();
      }
    }

    function clientValidate(selection) {
      const provider = providerById(selection.provider);
      if (!provider) throw new Error(`未知的 DSH 供应商：${selection.provider || "(空)"}`);
      const model = modelOf(provider, selection.model);
      if (!model) throw new Error(`供应商 ${provider.id} 没有模型：${selection.model || "(空)"}`);
      const effort = String(selection.reasoningEffort || "");
      if (effort && !model.efforts.includes(effort)) throw new Error(`模型 ${model.id} 不支持思考档位 ${effort}`);
      return { provider: provider.id, model: model.id, reasoningEffort: effort };
    }

    async function applySelection(next) {
      if (state.busy) return;
      if (!state.catalog) return;
      let clean;
      try {
        clean = clientValidate(next);
      } catch (error) {
        state.actionError = String(error?.message || error || "所选下游设置无效");
        updateAll();
        return;
      }
      const current = effectiveSelection();
      if (sameSelection(current, clean) && !state.actionError) {
        updateAll();
        return;
      }
      state.busy = true;
      state.pendingSelection = clean;
      state.actionError = "";
      state.flash = null;
      updateAll();
      const active = freshPrimary();
      const primary = active?.primary || null;
      const params = {
        provider: clean.provider,
        model: clean.model,
        saveDefault: true,
      };
      if (clean.reasoningEffort) params.reasoningEffort = clean.reasoningEffort;
      if (primary?.id) params.sessionId = primary.id;
      try {
        const result = await ctx.backend.call("setDownstream", params, { timeout: 30000 });
        if (result?.preference) state.preference = result.preference;
        if (primary?.id && result?.appliedToSession) {
          state.optimistic = { sessionId: primary.id, selection: clean, at: Date.now() };
        }
        const text = primary
          ? (primary.running ? "已切换 · 后续模型调用生效" : "已切换 · 下一轮生效")
          : "已保存为新交接默认";
        setFlash(text, "ok", primary
          ? "已调用 DSH session_set_model 切换当前交接会话，并保存为新交接默认"
          : "已保存为新的 DSH 交接默认；当前没有活跃交接会话，因此只写入偏好文件");
        void poll();
      } catch (error) {
        state.actionError = String(error?.message || error || "应用下游设置失败");
        state.optimistic = null;
      } finally {
        state.busy = false;
        state.pendingSelection = null;
        updateAll();
      }
    }

    function onProviderSelect(host) {
      const current = effectiveSelection();
      const provider = providerById(host.providerSelect.value);
      if (!provider || provider.models.length === 0) return;
      const model = modelOf(provider, current.model) || provider.models[0];
      const effort = model.efforts.includes(current.reasoningEffort) ? current.reasoningEffort : defaultEffort(model);
      void applySelection({ provider: provider.id, model: model.id, reasoningEffort: effort });
    }

    function onModelSelect(host) {
      const current = effectiveSelection();
      const provider = providerById(host.providerSelect.value) || providerById(current.provider);
      const model = modelOf(provider, host.modelSelect.value);
      if (!provider || !model) return;
      const effort = model.efforts.includes(current.reasoningEffort) ? current.reasoningEffort : defaultEffort(model);
      void applySelection({ provider: provider.id, model: model.id, reasoningEffort: effort });
    }

    function onEffortSelect(host) {
      const current = effectiveSelection();
      const provider = providerById(host.providerSelect.value) || providerById(current.provider);
      const model = modelOf(provider, host.modelSelect.value) || modelOf(provider, current.model);
      if (!provider || !model) return;
      const effort = host.effortSelect.value;
      if (effort && !model.efforts.includes(effort)) return;
      void applySelection({ provider: provider.id, model: model.id, reasoningEffort: effort });
    }

    async function poll() {
      if (state.polling) return;
      state.polling = true;
      try {
        await refreshSessionInfo();
        if (!state.currentId) {
          state.data = null;
          state.lastError = "";
          return;
        }
        const snapshot = await ctx.backend.call(
          "snapshot",
          { cwd: state.cwd || undefined, limit: 6 },
          { timeout: 8000 },
        );
        state.data = snapshot || null;
        if (snapshot && "downstream" in snapshot) state.preference = snapshot.downstream || null;
        state.lastError = "";
      } catch (error) {
        state.lastError = String(error?.message || error || "backend unavailable");
      } finally {
        state.polling = false;
        updateAll();
      }
    }

    ctx.on("agent/status", (payload) => {
      if (!payload?.sessionId) return;
      state.statuses.set(payload.sessionId, payload.status);
      updateAll();
    });

    ctx.registerSlot(
      {
        slot: "composer.above",
        order: 30,
        render: ({ container }) => {
          try {
            const host = buildHost(container);
            updateHost(host);
            if (!state.data) void poll();
            return () => {
              state.hosts.delete(container);
            };
          } catch (error) {
            state.renderError = String(error?.stack || error);
            throw error;
          }
        },
      },
      { id: "dsh-handoff-bar" },
    );

    void loadCatalog(false);
    ctx.setInterval(() => {
      void poll();
    }, 600);
    void poll();
  },
});
