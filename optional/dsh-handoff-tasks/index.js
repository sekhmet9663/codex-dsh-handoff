/**
 * Host half of the handoff-tasks bundle.
 *
 * The feature lives entirely in the browser half (`client.js`): it derives
 * task folders from the Session list, Workspace membership and the existing
 * `subagentCatalog` projections. No host service, Session event or model
 * input is added here.
 */
export const name = 'dsh-handoff-tasks'

export function apply() {}
