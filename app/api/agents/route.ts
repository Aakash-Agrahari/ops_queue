import { getStore } from '../../../lib/db';
import { safely } from '../../../lib/http';

export const dynamic = 'force-dynamic';
export const GET = () => safely(async () => Response.json(await getStore().listAgents()));
