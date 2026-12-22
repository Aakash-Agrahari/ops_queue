export const fail = (status: number, error: string, fields?: Record<string, string>) =>
  Response.json({ error, fields }, { status });

/** Turns unexpected errors into a JSON 500 without leaking details. */
export async function safely(work: () => Promise<Response>) {
  try {
    return await work();
  } catch (error) {
    console.error(error);
    return fail(500, 'Something went wrong on the server.');
  }
}
