import { SKILLS, type NewRequest, type Priority, type Skill } from './types';

const FIELDS = ['title', 'priority', 'skill', 'effortPoints'];

/** Returns { value } when valid, otherwise { errors: { field: message } }. */
type Result = { value: NewRequest; errors?: never } | { errors: Record<string, string>; value?: never };

export function validateRequest(input: unknown): Result {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return { errors: { body: 'Send a JSON object.' } };
  }
  const body = input as Record<string, unknown>;
  const errors: Record<string, string> = {};
  for (const key of Object.keys(body)) {
    if (!FIELDS.includes(key)) errors[key] = 'Unknown field.';
  }
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (title.length < 3 || title.length > 120) errors.title = 'Title must be 3 to 120 characters.';
  if (![1, 2, 3].includes(body.priority as number)) errors.priority = 'Priority must be 1, 2 or 3.';
  if (!SKILLS.includes(body.skill as Skill)) errors.skill = `Skill must be one of: ${SKILLS.join(', ')}.`;
  const effort = body.effortPoints;
  if (typeof effort !== 'number' || !Number.isInteger(effort) || effort < 1 || effort > 5) {
    errors.effortPoints = 'Effort must be a whole number from 1 to 5.';
  }
  if (Object.keys(errors).length) return { errors };
  return { value: { title, priority: body.priority as Priority, skill: body.skill as Skill, effortPoints: effort as number } };
}
