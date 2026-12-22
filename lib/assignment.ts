import type { Agent, Decision, WorkRequest } from './types';

// Pure assignment rules: no database or HTTP, so they are easy to test.

const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id, 'en', { numeric: true });

const processingOrder = (a: WorkRequest, b: WorkRequest) =>
  a.priority - b.priority ||
  Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
  byId(a, b);

/** Capacity left per agent, counting every assigned request. */
export function remainingCapacity(agents: Agent[], requests: WorkRequest[]) {
  const left = new Map(agents.map((a) => [a.id, a.capacity]));
  for (const r of requests) {
    if (r.assignedAgentId) left.set(r.assignedAgentId, left.get(r.assignedAgentId)! - r.effortPoints);
  }
  return left;
}

/** Returns one decision per unassigned request, in processing order. Does not mutate input. */
export function planAssignments(agents: Agent[], requests: WorkRequest[]): Decision[] {
  const left = remainingCapacity(agents, requests);
  return requests
    .filter((r) => !r.assignedAgentId)
    .sort(processingOrder)
    .map((request) => {
      const skilled = agents.filter((a) => a.skills.includes(request.skill));
      // Same effort is subtracted from everyone, so "most left after" = "most left now".
      const [best] = skilled
        .filter((a) => left.get(a.id)! >= request.effortPoints)
        .sort((a, b) => left.get(b.id)! - left.get(a.id)! || byId(a, b));

      if (!best) {
        const reason = skilled.length ? 'no_capacity' : 'no_matching_skill';
        return { id: request.id, assignedAgentId: null, unassignedReason: reason };
      }
      left.set(best.id, left.get(best.id)! - request.effortPoints);
      return { id: request.id, assignedAgentId: best.id, unassignedReason: null };
    });
}
