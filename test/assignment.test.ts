import test from 'node:test';
import assert from 'node:assert/strict';
import { planAssignments } from '../lib/assignment';
import type { Agent, Decision, Skill, WorkRequest } from '../lib/types';
import data from '../data/seed.json';

const seed = data as unknown as { agents: Agent[]; requests: WorkRequest[] };
seed.requests = seed.requests.map((r) => ({ ...r, assignedAgentId: null, unassignedReason: null }));

const agent = (id: string, capacity: number, skills: Skill[] = ['api']): Agent => ({ id, name: id, skills, capacity });
const request = (id: string, over: Partial<WorkRequest> = {}): WorkRequest => ({
  id, title: id, unassignedReason: null, priority: 1, skill: 'api', effortPoints: 1,
  createdAt: '2026-11-10T09:00:00Z', assignedAgentId: null, ...over,
});
const owners = (plan: Decision[]) => Object.fromEntries(plan.map((d) => [d.id, d.assignedAgentId || d.unassignedReason]));

test('seed data produces the hand-calculated result', () => {
  const plan = planAssignments(seed.agents, seed.requests);
  assert.deepEqual(plan.map((d) => d.id),
    ['R101', 'R103', 'R105', 'R102', 'R106', 'R107', 'R108', 'R104', 'R109']);
  assert.deepEqual(owners(plan), {
    R101: 'A2', R103: 'A3', R105: 'no_matching_skill', R102: 'A1', R106: 'no_capacity',
    R107: 'A1', R108: 'no_capacity', R104: 'A2', R109: 'A2',
  });
});

test('orders by priority, then createdAt, then ID', () => {
  const plan = planAssignments([agent('A1', 9)], [
    request('R4', { priority: 2, createdAt: '2026-01-01T00:00:00Z' }),
    request('R3', { createdAt: '2026-11-11T00:00:00Z' }),
    request('R2'),
    request('R1'),
  ]);
  assert.deepEqual(plan.map((d) => d.id), ['R1', 'R2', 'R3', 'R4']);
});

test('skill mismatch and insufficient capacity have different reasons', () => {
  const plan = planAssignments([agent('A1', 2)], [
    request('R1', { skill: 'security' }),
    request('R2', { effortPoints: 3 }),
  ]);
  assert.deepEqual(owners(plan), { R1: 'no_matching_skill', R2: 'no_capacity' });
});

test('picks most remaining capacity, then lowest agent ID', () => {
  assert.equal(planAssignments([agent('A1', 2), agent('A2', 5)], [request('R1')])[0].assignedAgentId, 'A2');
  assert.equal(planAssignments([agent('A2', 3), agent('A1', 3)], [request('R1')])[0].assignedAgentId, 'A1');
});

test('existing assignments use capacity and are never revisited', () => {
  const plan = planAssignments([agent('A1', 3)], [
    request('R1', { priority: 3, effortPoints: 3, assignedAgentId: 'A1' }),
    request('R2'),
  ]);
  assert.deepEqual(owners(plan), { R2: 'no_capacity' });
});
