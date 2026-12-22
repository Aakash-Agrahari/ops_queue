import { getStore } from '../../../lib/db';
import { fail, safely } from '../../../lib/http';
import { validateRequest } from '../../../lib/validation';

export const dynamic = 'force-dynamic';
export const GET = () => safely(async () => Response.json(await getStore().listRequests()));

export const POST = (request: Request) =>
  safely(async () => {
    if (!request.headers.get('content-type')?.startsWith('application/json')) {
      return fail(415, 'Content-Type must be application/json.');
    }
    const text = await request.text();
    if (text.length > 10_000) return fail(413, 'Request body is too large.');
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return fail(400, 'Malformed JSON.');
    }
    const { value, errors } = validateRequest(body);
    if (errors) return fail(400, 'Invalid request.', errors);
    return Response.json(await getStore().createRequest(value), { status: 201 });
  });
