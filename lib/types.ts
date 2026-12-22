export const SKILLS = ['api', 'ui', 'data', 'security'] as const;
export type Skill = (typeof SKILLS)[number];
export type Priority = 1 | 2 | 3;
export type UnassignedReason = 'no_matching_skill' | 'no_capacity';

export interface Agent { id: string; name: string; skills: Skill[]; capacity: number }
export interface AgentView extends Agent { remainingCapacity: number; assignedRequestIds: string[] }
export interface NewRequest { title: string; priority: Priority; skill: Skill; effortPoints: number }
export interface WorkRequest extends NewRequest {
  id: string;
  createdAt: string;
  assignedAgentId: string | null;
  unassignedReason: UnassignedReason | null;
}
export interface Decision { id: string; assignedAgentId: string | null; unassignedReason: UnassignedReason | null }
export interface RunSummary {
  assignedCount: number;
  unassignedIds: string[];
  unassigned: { id: string; reason: UnassignedReason }[];
}
