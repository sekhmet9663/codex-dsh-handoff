/**
 * Handoff tasks: a right-sidebar view that groups Codex handoffs into virtual
 * task folders.
 *
 * Tree: Workspace -> handoff task folder -> main session -> subagent sessions.
 * A task folder is derived from a root session whose title starts with
 * `Codex → DSH · ...`; its children come from the existing `subagentCatalog`
 * projections (plus subagent rows that are already in the session list).
 *
 * Everything here reads client-side state already loaded for the sidebar:
 * the Session list (`useSessions`), Workspace membership (`useWorkspaces`),
 * the live status table (`useSessionStatus`) and session projections. It adds
 * no model input, no Session event and no persisted plugin state.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-handoff-tasks',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'handoffTasks'
    const TAB_ID = '@local/dsh-handoff-tasks'
    const KIND = 'handoff-tasks'
    const GUIDE_ID = 'handoff-tasks'

    const HANDOFF_PREFIX = /^Codex\s*(?:→|->|↔|<=>)\s*DSH\s*[·:\-]?\s*/i
    const HANDOFF_TITLE = /^Codex\s*(?:→|->|↔|<=>)\s*DSH/i

    const en = {
      'tab.title': 'Handoff tasks',
      'panel.title': 'Handoff tasks',
      'panel.aria': 'Handoff tasks by workspace and task',
      'panel.hint': 'Workspace → task folder → all conversations',
      'panel.count': '{count} tasks',
      'panel.countOne': '{count} task',
      'panel.running': '{count} running',
      'action.open': 'Open handoff tasks',
      'action.archived': 'Show archived',
      'action.archivedAria': 'Show archived handoff tasks',
      'action.refresh': 'Refresh',
      'task.subagents': '{count} sub-sessions',
      'task.subagentOne': '{count} sub-session',
      'task.untitled': 'Untitled handoff',
      'workspace.untitled': 'Ungrouped',
      'status.running': 'Running',
      'status.done': 'Completed',
      'status.idle': 'Idle',
      'node.root': 'Main session',
      'node.external': 'External',
      'label.archived': 'Archived',
      'empty.title': 'No handoff tasks yet',
      'empty.body': 'When Codex hands a task to DSH, its task folder and every conversation under it appear here, grouped by workspace.',
      'loading': 'Reading conversations…',
      'guide.title': 'Handoff tasks',
      'guide.description': 'Browse handoff tasks, main sessions and subagents by workspace',
      'tab.empty': 'No handoff tasks yet.',
    }

    const zh = {
      'tab.title': '交接任务',
      'panel.title': '交接任务',
      'panel.aria': '按工作区与任务分组的交接会话',
      'panel.hint': '工作区 → 任务文件夹 → 全部对话',
      'panel.count': '{count} 个任务',
      'panel.countOne': '{count} 个任务',
      'panel.running': '{count} 个运行中',
      'action.open': '打开交接任务',
      'action.archived': '显示已归档',
      'action.archivedAria': '显示已归档的交接任务',
      'action.refresh': '刷新',
      'task.subagents': '{count} 个子会话',
      'task.subagentOne': '{count} 个子会话',
      'task.untitled': '未命名交接',
      'workspace.untitled': '未分组',
      'status.running': '运行中',
      'status.done': '已完成',
      'status.idle': '未运行',
      'node.root': '主会话',
      'node.external': '外部',
      'label.archived': '已归档',
      'empty.title': '还没有交接任务',
      'empty.body': '在 Codex 里把任务交给 DSH 后，这里会按工作区列出任务文件夹，以及它下面的主会话和全部子会话。',
      'loading': '正在读取对话…',
      'guide.title': '交接任务',
      'guide.description': '按工作区查看交接任务、主会话与子代理会话',
      'tab.empty': '还没有交接任务。',
    }

    const panelStyles = `
.dsh-ht-root { box-sizing: border-box; height: 100%; overflow: auto; padding: 14px 12px 28px; font: inherit; color: var(--dsw-alias-label-primary); }
.dsh-ht-head { display: flex; align-items: center; gap: 6px; padding: 0 2px 6px; }
.dsh-ht-heading { display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1 1 auto; }
.dsh-ht-title { font-size: 13px; font-weight: 600; line-height: 20px; white-space: nowrap; }
.dsh-ht-count { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-tertiary); font-size: 11px; line-height: 16px; font-variant-numeric: tabular-nums; }
.dsh-ht-sub { padding: 0 2px 11px; color: var(--dsw-alias-label-tertiary); font-size: 11px; line-height: 16px; }
.dsh-ht-toggle { flex: none; display: inline-flex; align-items: center; height: 24px; padding: 0 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; background: transparent; color: var(--dsw-alias-label-tertiary); font: inherit; font-size: 10px; line-height: 15px; white-space: nowrap; cursor: pointer; }
.dsh-ht-toggle[aria-pressed='true'] { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-interactive-bg-hover); border-color: var(--dsw-alias-border-l3); }
@media (hover: hover) { .dsh-ht-toggle:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); } }
.dsh-ht-ws { margin: 0 0 12px; }
.dsh-ht-ws:last-child { margin-bottom: 0; }
.dsh-ht-ws-head { box-sizing: border-box; display: flex; align-items: center; gap: 5px; width: 100%; padding: 4px 4px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11px; font-weight: 600; line-height: 16px; text-align: left; cursor: pointer; }
.dsh-ht-ws-title { flex: none; max-width: 55%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-ht-ws-path { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-tertiary); font-size: 10px; font-weight: 400; }
.dsh-ht-ws-count { flex: none; color: var(--dsw-alias-label-tertiary); font-size: 10px; font-weight: 400; font-variant-numeric: tabular-nums; }
.dsh-ht-chevron { flex: none; color: var(--dsw-alias-label-tertiary); transition: transform 140ms ease; }
.dsh-ht-chevron[data-open='false'] { transform: rotate(-90deg); }
.dsh-ht-tasks { display: flex; flex-direction: column; gap: 4px; margin-top: 3px; }
.dsh-ht-task { box-sizing: border-box; overflow: hidden; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 9px; background: var(--dsw-alias-bg-layer-1); }
.dsh-ht-task[data-running='true'] { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 36%, var(--dsw-alias-border-l1)); }
.dsh-ht-task[data-current='true'] { border-color: var(--dsw-alias-state-business-primary); box-shadow: 0 0 0 0.5px color-mix(in srgb, var(--dsw-alias-state-business-primary) 36%, transparent); }
.dsh-ht-task[data-archived='true'] { background: transparent; }
.dsh-ht-task-head { box-sizing: border-box; display: flex; align-items: center; gap: 5px; width: 100%; padding: 7px 7px 7px 6px; border: 0; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; font-weight: 550; line-height: 17px; text-align: left; cursor: pointer; }
.dsh-ht-task[data-archived='true'] .dsh-ht-task-head { color: var(--dsw-alias-label-secondary); }
.dsh-ht-task-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-ht-task-status { flex: none; display: inline-flex; align-items: center; gap: 4px; color: var(--dsw-alias-label-tertiary); font-size: 10px; font-weight: 400; line-height: 15px; white-space: nowrap; }
.dsh-ht-task-status[data-state='running'] { color: var(--dsw-alias-brand-primary); }
.dsh-ht-task-status[data-state='done'] { color: var(--dsw-alias-state-success-primary); }
.dsh-ht-fold { flex: none; color: var(--dsw-alias-label-tertiary); }
.dsh-ht-fold[data-archived='true'] { color: var(--dsw-alias-label-tertiary); }
.dsh-ht-badge { flex: none; padding: 0 5px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; color: var(--dsw-alias-label-tertiary); font-size: 10px; line-height: 15px; white-space: nowrap; }
.dsh-ht-nodes { display: flex; flex-direction: column; gap: 1px; margin: 0 4px 5px; padding: 4px 0 0; border-top: 0.5px solid var(--dsw-alias-border-l1); }
.dsh-ht-node { box-sizing: border-box; display: flex; align-items: center; gap: 6px; width: 100%; min-height: 27px; padding: 4px 6px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; line-height: 17px; text-align: left; cursor: pointer; }
.dsh-ht-node[data-state='running'] { color: var(--dsw-alias-label-primary); }
.dsh-ht-node[data-state='archived'] { color: var(--dsw-alias-label-tertiary); }
.dsh-ht-node[data-current='true'] { color: var(--dsw-alias-label-primary); font-weight: 600; background: var(--dsw-alias-bg-base); }
.dsh-ht-node:disabled { cursor: default; opacity: 0.7; }
.dsh-ht-node-label { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-ht-node-hint { flex: none; color: var(--dsw-alias-label-tertiary); font-size: 10px; font-weight: 400; line-height: 15px; }
.dsh-ht-dot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); }
.dsh-ht-dot[data-state='running'] { background: var(--dsw-alias-brand-primary); animation: dsh-ht-pulse 1.6s ease-in-out infinite; }
.dsh-ht-dot[data-state='done'] { background: var(--dsw-alias-state-success-primary); }
.dsh-ht-dot[data-state='external'] { background: var(--dsw-alias-label-tertiary); }
@keyframes dsh-ht-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
.dsh-ht-node-icon { flex: none; display: inline-flex; color: var(--dsw-alias-label-tertiary); }
.dsh-ht-node[data-current='true'] .dsh-ht-node-icon { color: var(--dsw-alias-brand-primary); }
.dsh-ht-node-label-wrap { min-width: 0; }
.dsh-ht-empty { padding: 22px 8px; }
.dsh-ht-empty-title { color: var(--dsw-alias-label-primary); font-size: 13px; font-weight: 600; line-height: 20px; }
.dsh-ht-empty-body { margin-top: 4px; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
.dsh-ht-loading { padding: 18px 8px; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
@media (hover: hover) { .dsh-ht-ws-head:hover, .dsh-ht-task-head:hover, .dsh-ht-node:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); } }
@media (hover: hover) { .dsh-ht-task[data-archived='true'] .dsh-ht-task-head:hover { background: var(--dsw-alias-interactive-bg-hover); } }
.dsh-ht-ws-head:focus-visible, .dsh-ht-task-head:focus-visible, .dsh-ht-node:focus-visible, .dsh-ht-toggle:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .dsh-ht-dot[data-state='running'] { animation: none; } .dsh-ht-chevron { transition: none; } }
`

    const buttonStyles = `
.dsh-ht-open { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 28px; background: transparent; color: var(--dsw-alias-label-tertiary); cursor: pointer; }
@media (hover: hover) { .dsh-ht-open:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); } }
.dsh-ht-open:focus-visible { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-interactive-bg-hover); outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }
`

    /** Strip the machine-readable handoff prefix from a title. */
    function stripHandoffPrefix(title) {
      const text = String(title || '').trim()
      return text.replace(HANDOFF_PREFIX, '').trim() || text
    }

    /** Whether a Session title marks a Codex -> DSH handoff root. */
    function isHandoffTitle(title) {
      return HANDOFF_TITLE.test(String(title || '').trim())
    }

    function basename(value) {
      const text = String(value || '').replace(/[\\/]+$/, '')
      const parts = text.split(/[\\/]/)
      return parts[parts.length - 1] || text
    }

    /** Read the live running state for one Session, falling back to its list row. */
    function runningOf(statuses, row, id) {
      if (statuses !== null && statuses !== undefined) {
        let live
        try {
          live = typeof statuses.get === 'function' ? statuses.get(id) : statuses[id]
        } catch (error) {
          live = undefined
        }
        if (live !== undefined && live !== null && typeof live.running === 'boolean') return live.running === true
      }
      return row !== undefined && row !== null && row.running === true
    }

    /** Catalog entries for one parent Session, from the loaded projections. */
    function catalogEntries(projections, parentId, parentRow) {
      const snap = projections !== null && projections !== undefined ? projections[parentId] : undefined
      const fromProjection = snap !== undefined && snap !== null && snap.values !== undefined && snap.values !== null
        ? snap.values.subagentCatalog
        : undefined
      const fromSummary = parentRow !== undefined && parentRow !== null && parentRow.projectionValues !== undefined && parentRow.projectionValues !== null
        ? parentRow.projectionValues.subagentCatalog
        : undefined
      const catalog = fromProjection !== undefined ? fromProjection : fromSummary
      if (Array.isArray(catalog)) return catalog
      if (catalog !== null && typeof catalog === 'object' && Array.isArray(catalog.values)) return catalog.values
      return []
    }

    /** Count descendants that are currently running. */
    function countRunning(nodes) {
      let count = 0
      for (const node of nodes) {
        if (node.running) count += 1
        count += countRunning(node.children)
      }
      return count
    }

    /** Count all descendant conversations. */
    function countNodes(nodes) {
      let count = 0
      for (const node of nodes) {
        count += 1
        count += countNodes(node.children)
      }
      return count
    }

    /** Newest updatedAt among the descendants. */
    function newestUpdated(nodes) {
      let newest = 0
      for (const node of nodes) {
        if (node.updatedAt > newest) newest = node.updatedAt
        const childNewest = newestUpdated(node.children)
        if (childNewest > newest) newest = childNewest
      }
      return newest
    }

    /**
     * Build the workspace -> task folder -> conversation forest.
     *
     * @param input - `{ sessions, workspaces, statuses }` as exposed by the Client.
     * @returns `{ groups, taskCount, runningCount, archivedCount }`.
     */
    function buildForest(input) {
      const data = input !== null && input !== undefined ? input : {}
      const sessions = data.sessions !== null && data.sessions !== undefined ? data.sessions : {}
      const byId = sessions.byId !== null && sessions.byId !== undefined ? sessions.byId : {}
      const projections = sessions.projectionsBySession !== null && sessions.projectionsBySession !== undefined ? sessions.projectionsBySession : {}
      const workspaceState = data.workspaces !== null && data.workspaces !== undefined ? data.workspaces : null
      const statuses = data.statuses !== null && data.statuses !== undefined ? data.statuses : null
      const archivedIds = workspaceState !== null && Array.isArray(workspaceState.archivedSessionIds)
        ? workspaceState.archivedSessionIds
        : []
      const archived = new Set(archivedIds.map(String))
      const workspaceItems = workspaceState !== null && Array.isArray(workspaceState.items) ? workspaceState.items : []

      // Catalog children and subagent rows are both legitimate sources: the
      // catalog is live, while byId rows keep archived children discoverable.
      const childrenOf = new Map()
      const addChild = (parentId, entry) => {
        if (!parentId || entry === null || entry === undefined || !entry.id) return
        let list = childrenOf.get(parentId)
        if (list === undefined) {
          list = []
          childrenOf.set(parentId, list)
        }
        if (!list.some(child => child.id === entry.id)) list.push(entry)
      }
      for (const [parentId] of Object.entries(projections)) {
        const parentRow = byId[parentId]
        for (const entry of catalogEntries(projections, parentId, parentRow)) addChild(parentId, entry)
      }
      for (const row of Object.values(byId)) {
        if (row !== null && row !== undefined && row.origin === 'subagent' && row.parentId) {
          addChild(row.parentId, {
            id: row.id,
            mode: 'unknown',
            label: row.title || row.displayTitle || row.id,
            name: row.displayTitle || row.id,
          })
        }
      }

      const buildChildren = (parentId, parentArchived, seen, depth) => {
        const entries = childrenOf.get(parentId)
        if (entries === undefined) return []
        const result = []
        for (const entry of entries) {
          if (!entry || !entry.id || seen.has(entry.id)) continue
          seen.add(entry.id)
          const row = byId[entry.id]
          const mode = entry.mode || 'unknown'
          const external = mode === 'external'
          const ownArchived = archived.has(String(entry.id))
          const nodeArchived = parentArchived || ownArchived
          const title = (row !== undefined && (row.title || row.displayTitle)) || entry.label || entry.name || String(entry.id)
          const running = !external && !nodeArchived && runningOf(statuses, row, entry.id)
          const node = {
            id: String(entry.id),
            parentId: String(parentId),
            depth,
            kind: 'subagent',
            mode,
            external,
            running,
            archived: nodeArchived,
            ownArchived,
            title,
            label: String(entry.label || entry.name || '').trim(),
            updatedAt: row !== undefined && typeof row.updatedAt === 'number' ? row.updatedAt : 0,
            children: [],
          }
          if (!external) node.children = buildChildren(node.id, nodeArchived, seen, depth + 1)
          result.push(node)
        }
        return result
      }

      const makeTask = (row, workspace) => {
        const rootArchived = archived.has(String(row.id))
        const rootRunning = !rootArchived && runningOf(statuses, row, row.id)
        const seen = new Set([String(row.id)])
        const children = buildChildren(String(row.id), rootArchived, seen, 1)
        const childRunning = countRunning(children)
        const title = String(row.title || row.displayTitle || '').trim()
        const root = {
          id: String(row.id),
          parentId: '',
          depth: 0,
          kind: 'root',
          mode: 'root',
          external: false,
          running: rootRunning,
          archived: rootArchived,
          ownArchived: rootArchived,
          title,
          label: '',
          updatedAt: typeof row.updatedAt === 'number' ? row.updatedAt : 0,
          children: [],
        }
        return {
          id: String(row.id),
          workspaceId: workspace !== null && workspace !== undefined ? String(workspace.workspaceId) : '',
          workspaceTitle: workspace !== null && workspace !== undefined ? String(workspace.title || '') : '',
          title,
          label: stripHandoffPrefix(title),
          root,
          children,
          childCount: countNodes(children),
          runningCount: (rootRunning ? 1 : 0) + childRunning,
          running: rootRunning || childRunning > 0,
          archived: rootArchived,
          updatedAt: Math.max(root.updatedAt, newestUpdated(children)),
        }
      }

      const groups = []
      const assigned = new Set()
      for (const workspace of workspaceItems) {
        if (!workspace || !Array.isArray(workspace.sessionIds)) continue
        const roots = []
        for (const id of workspace.sessionIds) {
          const row = byId[id]
          if (!row || row.parentId || row.origin === 'subagent' || row.origin === 'side') continue
          if (isHandoffTitle(row.title || row.displayTitle)) roots.push(row)
        }
        if (roots.length === 0) continue
        const tasks = roots.map(row => makeTask(row, workspace))
        tasks.sort((left, right) => (right.running ? 1 : 0) - (left.running ? 1 : 0) || right.updatedAt - left.updatedAt)
        for (const task of tasks) assigned.add(task.id)
        groups.push({
          workspaceId: String(workspace.workspaceId),
          title: String(workspace.title || basename(workspace.path) || ''),
          path: String(workspace.path || ''),
          ungrouped: false,
          tasks,
        })
      }

      // Handoff roots outside any Workspace registration: keep them visible
      // in one "Ungrouped" section instead of dropping them.
      const ungroupedTasks = []
      for (const row of Object.values(byId)) {
        if (!row || row.parentId || row.origin === 'subagent' || row.origin === 'side') continue
        if (assigned.has(String(row.id))) continue
        if (!isHandoffTitle(row.title || row.displayTitle)) continue
        ungroupedTasks.push(makeTask(row, null))
      }
      if (ungroupedTasks.length > 0) {
        ungroupedTasks.sort((left, right) => (right.running ? 1 : 0) - (left.running ? 1 : 0) || right.updatedAt - left.updatedAt)
        groups.push({ workspaceId: '__ungrouped__', title: '', path: '', ungrouped: true, tasks: ungroupedTasks })
      }

      let taskCount = 0
      let runningCount = 0
      let archivedCount = 0
      for (const group of groups) {
        for (const task of group.tasks) {
          taskCount += 1
          if (task.running) runningCount += 1
          if (task.archived) archivedCount += 1
        }
      }
      return { groups, taskCount, runningCount, archivedCount }
    }

    /** Every Session id in the forest, for projection refreshes. */
    function collectIdsFromForest(forest) {
      const ids = []
      const visit = (node) => {
        ids.push(node.id)
        for (const child of node.children) visit(child)
      }
      for (const group of forest.groups) {
        for (const task of group.tasks) {
          ids.push(task.root.id)
          for (const child of task.children) visit(child)
        }
      }
      return Array.from(new Set(ids))
    }

    /** Whether a task folder contains the currently open Session. */
    function taskHasSession(task, sessionId) {
      if (!sessionId) return false
      if (task.root.id === sessionId) return true
      const visit = (nodes) => {
        for (const node of nodes) {
          if (node.id === sessionId) return true
          if (visit(node.children)) return true
        }
        return false
      }
      return visit(task.children)
    }

    /** A folder with a small branching child mark. */
    function FolderIcon(props) {
      const size = props && props.size ? props.size : 14
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.25,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: 'false',
      },
        h('path', { d: 'M1.8 4.1h4l1.2 1.3h7.2v6.7a1 1 0 0 1-1 1H2.8a1 1 0 0 1-1-1z' }),
        h('path', { d: 'M4.8 9.1h6.4M4.8 11.4h4.2' }),
      )
    }

    /** A branch glyph for a subagent conversation. */
    function BranchIcon(props) {
      const size = props && props.size ? props.size : 13
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.25,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: 'false',
      },
        h('circle', { cx: 4, cy: 3.2, r: 1.35 }),
        h('circle', { cx: 4, cy: 12.8, r: 1.35 }),
        h('circle', { cx: 12, cy: 7.8, r: 1.35 }),
        h('path', { d: 'M4 4.6v6.7M4 8h4.2a2.4 2.4 0 0 1 2.4 2.4v-1.2' }),
      )
    }

    /** A speech bubble glyph for the main session. */
    function MainIcon(props) {
      const size = props && props.size ? props.size : 13
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.25,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: 'false',
      },
        h('path', { d: 'M2.2 3.4h11.6v7.2H7.2l-3 2.4v-2.4H2.2z' }),
        h('path', { d: 'M5 6.2h6M5 8.2h3.8' }),
      )
    }

    function ChevronIcon(props) {
      const size = props && props.size ? props.size : 11
      const open = props && props.open !== false
      return h('svg', {
        className: 'dsh-ht-chevron',
        'data-open': open ? 'true' : 'false',
        width: size,
        height: size,
        viewBox: '0 0 12 12',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: 'false',
      }, h('path', { d: 'M3 4.5l3 3 3-3' }))
    }

    function HandoffTasksIcon(props) {
      const size = props && props.size ? props.size : 16
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.25,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: 'false',
      },
        h('path', { d: 'M1.8 4.2h4.1l1.2 1.3h7.1v6.6a1 1 0 0 1-1 1H2.8a1 1 0 0 1-1-1z' }),
        h('path', { d: 'M4.7 9.2h3.2M4.7 11.4h5.6' }),
        h('circle', { cx: 12.1, cy: 6.6, r: 1.3 }),
        h('path', { d: 'M10.4 9.2a1.8 1.8 0 0 1 3.4 0' }),
      )
    }

    function statusOfTask(task) {
      if (task.archived) return 'archived'
      if (task.running) return 'running'
      return 'done'
    }

    function statusLabelOf(task, t) {
      const state = statusOfTask(task)
      if (state === 'archived') return t('label.archived')
      if (state === 'running') return t('status.running')
      return t('status.done')
    }

    function taskCountText(count, t) {
      return count === 1 ? t('panel.countOne', { count }) : t('panel.count', { count })
    }

    function childCountText(count, t) {
      return count === 1 ? t('task.subagentOne', { count }) : t('task.subagents', { count })
    }

    function toggleInSet(set, id) {
      const next = new Set(set)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    }

    function useEmptyWorkspaces() {
      return undefined
    }
    function useEmptyStatuses() {
      return undefined
    }

    /** The right-sidebar task-folder panel. */
    function HandoffTasksPanel(props) {
      const t = props.t
      const actions = props.actions
      const currentId = props.sessionId
      const sessions = props.useSessions(value => value)
      const useWorkspaces = typeof props.useWorkspaces === 'function' ? props.useWorkspaces : useEmptyWorkspaces
      const useStatuses = typeof props.useSessionStatus === 'function' ? props.useSessionStatus : useEmptyStatuses
      const workspaces = useWorkspaces(value => value)
      const statuses = useStatuses(value => value)
      const [showArchived, setShowArchived] = React.useState(true)
      const [collapsedTasks, setCollapsedTasks] = React.useState(() => new Set())
      const [collapsedWorkspaces, setCollapsedWorkspaces] = React.useState(() => new Set())

      const forest = React.useMemo(
        () => buildForest({ sessions, workspaces, statuses }),
        [sessions, workspaces, statuses],
      )
      const ids = React.useMemo(() => collectIdsFromForest(forest), [forest])
      const idsKey = ids.join('|')
      React.useEffect(() => {
        actions.refresh(ids)
      }, [idsKey, actions])

      const visibleGroups = forest.groups
        .map(group => ({
          ...group,
          tasks: showArchived ? group.tasks : group.tasks.filter(task => !task.archived),
        }))
        .filter(group => group.tasks.length > 0)
      const visibleCount = visibleGroups.reduce((total, group) => total + group.tasks.length, 0)
      const countText = [taskCountText(visibleCount, t), forest.runningCount > 0 ? t('panel.running', { count: forest.runningCount }) : undefined]
        .filter(value => value !== undefined)
        .join(' · ')

      const renderNode = (node, level, task, taskCollapsed) => {
        if (taskCollapsed) return null
        const state = node.external ? 'external' : node.running ? 'running' : node.archived ? 'archived' : 'idle'
        const current = node.id === currentId
        const clickable = !node.external
        const label = node.kind === 'root' ? t('node.root') : (node.label || node.title || node.id)
        const hint = node.kind === 'root'
          ? undefined
          : node.external
            ? t('node.external')
            : node.children.length > 0
              ? String(countNodes(node.children))
              : undefined
        const rowProps = {
          key: node.id,
          type: 'button',
          role: 'treeitem',
          className: 'dsh-ht-node',
          'aria-level': level,
          'aria-current': current ? 'true' : undefined,
          'aria-disabled': clickable ? undefined : 'true',
          'data-state': state,
          'data-current': current ? 'true' : undefined,
          disabled: !clickable,
          title: node.title || node.id,
          style: { paddingLeft: (7 + (level - 3) * 14) + 'px' },
          onClick: clickable ? () => { void actions.openNode(node, task) } : undefined,
        }
        return h(React.Fragment, { key: node.id },
          h('button', rowProps,
            h('span', { className: 'dsh-ht-dot', 'data-state': state, 'aria-hidden': true }),
            h('span', { className: 'dsh-ht-node-icon', 'aria-hidden': true },
              h(node.kind === 'root' ? MainIcon : BranchIcon, { size: 13 })),
            h('span', { className: 'dsh-ht-node-label' }, label),
            node.kind === 'root' && node.archived ? h('span', { className: 'dsh-ht-badge' }, t('label.archived')) : null,
            hint !== undefined ? h('span', { className: 'dsh-ht-node-hint' }, hint) : null,
          ),
          node.children.map(child => renderNode(child, level + 1, task, taskCollapsed)),
        )
      }

      const renderTask = (task) => {
        const taskCollapsed = collapsedTasks.has(task.id)
        const current = taskHasSession(task, currentId)
        const state = statusOfTask(task)
        return h('div', {
          key: task.id,
          className: 'dsh-ht-task',
          'data-running': task.running ? 'true' : 'false',
          'data-archived': task.archived ? 'true' : 'false',
          'data-current': current ? 'true' : 'false',
        },
          h('button', {
            type: 'button',
            className: 'dsh-ht-task-head',
            'aria-expanded': taskCollapsed ? 'false' : 'true',
            title: task.title || task.label,
            onClick: () => { setCollapsedTasks(previous => toggleInSet(previous, task.id)) },
          },
            h(ChevronIcon, { size: 11, open: !taskCollapsed }),
            h('span', { className: 'dsh-ht-fold', 'data-archived': task.archived ? 'true' : 'false', 'aria-hidden': true },
              h(FolderIcon, { size: 14 })),
            h('span', { className: 'dsh-ht-task-title' }, task.label || t('task.untitled')),
            task.childCount > 0 ? h('span', { className: 'dsh-ht-badge' }, childCountText(task.childCount, t)) : null,
            h('span', { className: 'dsh-ht-task-status', 'data-state': state },
              h('span', { className: 'dsh-ht-dot', 'data-state': state, 'aria-hidden': true }),
              statusLabelOf(task, t),
            ),
          ),
          !taskCollapsed
            ? h('div', { className: 'dsh-ht-nodes', role: 'group' },
                renderNode(task.root, 3, task, false),
                task.children.map(child => renderNode(child, 4, task, false)),
              )
            : null,
        )
      }

      const renderGroup = (group) => {
        const collapsed = collapsedWorkspaces.has(group.workspaceId)
        return h('section', { key: group.workspaceId, className: 'dsh-ht-ws' },
          h('button', {
            type: 'button',
            className: 'dsh-ht-ws-head',
            'aria-expanded': collapsed ? 'false' : 'true',
            title: group.path || group.title,
            onClick: () => { setCollapsedWorkspaces(previous => toggleInSet(previous, group.workspaceId)) },
          },
            h(ChevronIcon, { size: 10, open: !collapsed }),
            h('span', { className: 'dsh-ht-fold', 'aria-hidden': true }, h(FolderIcon, { size: 13 })),
            h('span', { className: 'dsh-ht-ws-title' }, group.title || t('workspace.untitled')),
            group.path ? h('span', { className: 'dsh-ht-ws-path' }, group.path) : null,
            h('span', { className: 'dsh-ht-ws-count' }, String(group.tasks.length)),
          ),
          !collapsed ? h('div', { className: 'dsh-ht-tasks' }, group.tasks.map(renderTask)) : null,
        )
      }

      const loading = sessions !== null && sessions !== undefined && sessions.phase === 'pending' && visibleGroups.length === 0
      return h(React.Fragment, null,
        h('style', { key: 'handoff-tasks-styles' }, panelStyles),
        h('section', { className: 'dsh-ht-root', 'aria-label': t('panel.aria') },
          h('div', { className: 'dsh-ht-head' },
            h('div', { className: 'dsh-ht-heading' },
              h(HandoffTasksIcon, { size: 16 }),
              h('span', { className: 'dsh-ht-title' }, t('panel.title')),
              h('span', { className: 'dsh-ht-count' }, countText),
            ),
            forest.archivedCount > 0
              ? h('button', {
                  type: 'button',
                  className: 'dsh-ht-toggle',
                  'aria-pressed': showArchived ? 'true' : 'false',
                  title: t('action.archivedAria'),
                  onClick: () => { setShowArchived(value => !value) },
                }, t('action.archived'))
              : null,
          ),
          h('div', { className: 'dsh-ht-sub' }, t('panel.hint')),
          loading
            ? h('div', { className: 'dsh-ht-loading', role: 'status' }, t('loading'))
            : visibleGroups.length === 0
              ? h('div', { className: 'dsh-ht-empty' },
                  h('div', { className: 'dsh-ht-empty-title' }, t('empty.title')),
                  h('div', { className: 'dsh-ht-empty-body' }, t('empty.body')),
                )
              : visibleGroups.map(renderGroup),
        ),
      )
    }

    /** Header control that opens the handoff-tasks tab. */
    function HandoffTasksButton(props) {
      const t = props.t
      return h(React.Fragment, null,
        h('style', { key: 'handoff-tasks-button-styles' }, buttonStyles),
        h('button', {
          type: 'button',
          className: 'dsh-ht-open',
          title: t('action.open'),
          'aria-label': t('action.open'),
          onClick: () => { props.actions.open() },
        }, h(HandoffTasksIcon, { size: 17 })),
      )
    }

    return {
      inject: [
        'slots',
        'locale',
        'sessions',
        'sidebarRight',
        'sidebarRightTabs',
        'uiSession',
        'uiSession.sessionStatus',
        'uiWorkspace',
      ],
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'handoff-tasks: dictionaries')

        const refreshed = new Set()
        const refresh = (ids) => {
          for (const id of ids) {
            if (!id || refreshed.has(id)) continue
            refreshed.add(id)
            try {
              const pending = ctx.sessions.refreshProjections(id)
              if (pending !== undefined && pending !== null && typeof pending.catch === 'function') pending.catch(() => {})
            } catch (error) {
              // A session that is no longer visible simply keeps its current row.
            }
          }
        }

        const openNode = async (node, task) => {
          if (!node || !node.id) return
          try {
            if (node.archived) {
              if (task !== undefined && task !== null && task.archived) await ctx.uiWorkspace.unarchiveSession(task.id)
              if (node.ownArchived && (task === undefined || task === null || node.id !== task.id)) await ctx.uiWorkspace.unarchiveSession(node.id)
            }
            if (node.kind === 'root') {
              ctx.uiWorkspace.openSession(node.id)
              // Keep this navigator available in the newly selected Session.
              try { ctx.sidebarRight.openTab(KIND) } catch (error) { /* layout may be unavailable */ }
              return
            }
            let address
            try { address = ctx.sessions.subagentAddress(node.id) } catch (error) { address = undefined }
            if (address === undefined || address === null || !address.parentSessionId) {
              address = { parentSessionId: node.parentId || node.id, childSessionId: node.id, mode: node.mode || 'unknown' }
            }
            try {
              const query = new URLSearchParams({ parent: address.parentSessionId, mode: address.mode || 'unknown' })
              const resource = 'dsh-resource://subagentchat/session/' + encodeURIComponent(node.id) + '?' + query.toString()
              ctx.sidebarRight.openResource(resource, { kind: 'subagentchat', preferNewPane: true })
              return
            } catch (error) {
              // Profiles without the subagent-chat resource fall back to the main view.
            }
            ctx.uiWorkspace.openSession(address)
          } catch (error) {
            // An archived session that could not be restored, or a layout that
            // is not mounted, leaves the panel unchanged.
          }
        }

        const actions = {
          refresh,
          openNode,
        }

        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: TAB_ID,
          kind: KIND,
          title: () => t('tab.title'),
          guide: [{
            id: GUIDE_ID,
            order: 45,
            title: () => t('guide.title'),
            description: () => t('guide.description'),
            icon: HandoffTasksIcon,
          }],
        }), 'handoff-tasks: tab type')

        ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: TAB_ID,
          locale: NS,
          inject: () => ({ actions }),
        }, HandoffTasksPanel))

        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: TAB_ID,
          order: 10,
          locale: NS,
          inject: () => ({ actions: { open: () => { ctx.sidebarRight.openTab(KIND) } } }),
        }, HandoffTasksButton))
      },
      __test: { buildForest, stripHandoffPrefix, isHandoffTitle, collectIdsFromForest, taskHasSession, countNodes },
    }
  },
})
