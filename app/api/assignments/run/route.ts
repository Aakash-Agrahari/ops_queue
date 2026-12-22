import { getStore } from '../../../../lib/db';
import { fail, safely } from '../../../../lib/http';

export const POST = (request: Request) =>
  safely(async () => {
    const text = (await request.text()).trim();
    if (text && text !== '{}') return fail(400, 'This action takes no input.');
    return Response.json(await getStore().runAssignment());
  });
