'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { SKILLS, type AgentView, type RunSummary, type WorkRequest } from '../lib/types';

const PRIORITY = { 1: '1 (high)', 2: '2 (medium)', 3: '3 (low)' };
const REASON = {
  no_matching_skill: 'No agent has this skill',
  no_capacity: 'No skilled agent has enough capacity',
};

class ApiError extends Error {
  constructor(message: string, public fields: Record<string, string> = {}) { super(message); }
}

async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options).catch(() => {
    throw new ApiError('Cannot reach the server. Check that it is running.');
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(body.error || 'Request failed.', body.fields);
  return body as T;
}

export default function Page() {
  const [requests, setRequests] = useState<WorkRequest[]>([]);
  const [agents, setAgents] = useState<AgentView[]>([]);
  const [priority, setPriority] = useState('');
  const [assignment, setAssignment] = useState('');
  const [status, setStatus] = useState({ text: 'Loading queue…', error: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(true);

  async function load() {
    const [r, a] = await Promise.all([api<WorkRequest[]>('/api/requests'), api<AgentView[]>('/api/agents')]);
    setRequests(r);
    setAgents(a);
  }

  /** Shared loading, success and failure handling. */
  async function act(pending: string, work: () => Promise<string>) {
    setBusy(true);
    setStatus({ text: pending, error: false });
    try {
      setStatus({ text: await work(), error: false });
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields);
      setStatus({ text: (error as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void act('Loading queue…', async () => { await load(); return 'Queue loaded.'; });
  }, []);

  const run = () => act('Running assignment…', async () => {
    const result = await api<RunSummary>('/api/assignments/run', { method: 'POST' });
    await load();
    const why = result.unassigned.map((u) => `${u.id}: ${REASON[u.reason].toLowerCase()}`).join('; ');
    return `Assigned ${result.assignedCount} request(s). ` +
      (why ? `${result.unassigned.length} still unassigned. ${why}.` : 'Nothing is left unassigned.');
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = {
      title: String(data.get('title')).trim(),
      priority: Number(data.get('priority')),
      skill: String(data.get('skill')),
      effortPoints: Number(data.get('effortPoints')),
    };
    const found: Record<string, string> = {};
    if (input.title.length < 3) found.title = 'Title must be 3 to 120 characters.';
    if (!Number.isInteger(input.effortPoints) || input.effortPoints < 1 || input.effortPoints > 5) {
      found.effortPoints = 'Effort must be a whole number from 1 to 5.';
    }
    setErrors(found);
    if (Object.keys(found).length) return setStatus({ text: 'Fix the highlighted fields.', error: true });

    void act('Adding request…', async () => {
      const created = await api<WorkRequest>('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      form.reset();
      await load();
      return `Added ${created.id}: ${created.title}`;
    });
  }

  const shown = requests.filter((r) =>
    (!priority || String(r.priority) === priority) &&
    (!assignment || (assignment === 'assigned') === Boolean(r.assignedAgentId)));
  const priorityOptions = Object.entries(PRIORITY).map(([v, label]) => <option key={v} value={v}>{label}</option>);

  return (
    <>
      <header>
        <h1>Ops Queue</h1>
        <button onClick={run} disabled={busy}>Run assignment</button>
      </header>
      <main>
        <div id="status" role="status" className={status.error ? 'error' : ''}>{status.text}</div>
        <section id="agents" aria-label="Agent capacity">
          {agents.map((a) => (
            <div className="agent" key={a.id}>
              <strong>{a.name} ({a.id})</strong>
              <p>{a.skills.join(', ')}</p>
              <div className="slots" aria-hidden="true">
                {Array.from({ length: a.capacity }, (_, i) => (
                  <i key={i} className={i < a.capacity - a.remainingCapacity ? 'used' : ''} />
                ))}
              </div>
              <p>{a.remainingCapacity} of {a.capacity} points free</p>
            </div>
          ))}
        </section>

        <section>
          <h2>Requests</h2>
          <div className="filters">
            <label>Priority{' '}
              <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="">All</option>{priorityOptions}
              </select>
            </label>
            <label>Assignment{' '}
              <select value={assignment} onChange={(e) => setAssignment(e.target.value)}>
                <option value="">All</option>
                <option value="assigned">Assigned</option>
                <option value="unassigned">Unassigned</option>
              </select>
            </label>
            <span>Showing {shown.length} of {requests.length}</span>
          </div>
          <table>
            <thead><tr><th>Request</th><th>Priority</th><th>Skill</th><th>Effort</th><th>Assignment</th></tr></thead>
            <tbody>
              {shown.map((r) => {
                const agent = agents.find((a) => a.id === r.assignedAgentId);
                return (
                  <tr key={r.id} className={r.unassignedReason ? 'blocked' : ''}>
                    <td><strong>{r.title}</strong><small>{r.id}</small></td>
                    <td data-label="Priority">{PRIORITY[r.priority]}</td>
                    <td data-label="Skill">{r.skill}</td>
                    <td data-label="Effort">{r.effortPoints}</td>
                    <td data-label="Assignment">
                      {agent ? `${agent.name} (${agent.id})` : 'Unassigned'}
                      {!agent && <small>{r.unassignedReason ? REASON[r.unassignedReason] : 'Assignment not run yet'}</small>}
                    </td>
                  </tr>
                );
              })}
              {!shown.length && <tr><td colSpan={5}>{busy ? 'Loading…' : 'No requests match these filters.'}</td></tr>}
            </tbody>
          </table>
        </section>

        <section>
          <h2>Add a request</h2>
          <form onSubmit={submit} noValidate>
            <label className="wide">Title
              <input name="title" maxLength={120} autoComplete="off" aria-invalid={!!errors.title} />
              <small>{errors.title}</small>
            </label>
            <label>Priority<select name="priority" defaultValue="2">{priorityOptions}</select><small>{errors.priority}</small></label>
            <label>Skill<select name="skill">{SKILLS.map((s) => <option key={s}>{s}</option>)}</select><small>{errors.skill}</small></label>
            <label>Effort (1–5)
              <input name="effortPoints" type="number" min={1} max={5} defaultValue={1} aria-invalid={!!errors.effortPoints} />
              <small>{errors.effortPoints}</small>
            </label>
            <button disabled={busy}>Add request</button>
          </form>
        </section>
      </main>
    </>
  );
}
