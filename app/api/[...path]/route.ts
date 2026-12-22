import { fail } from '../../../lib/http';

const notFound = () => fail(404, 'Not found.');
export { notFound as GET, notFound as POST, notFound as PUT, notFound as PATCH, notFound as DELETE };
