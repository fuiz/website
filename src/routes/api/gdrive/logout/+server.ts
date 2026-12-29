import { ownPage } from '../driveUtil';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, cookies }) => {
	cookies.delete('google', {
		path: '/'
	});

	return new Response(null, {
		status: 302,
		headers: {
			Location: ownPage(url.searchParams.get('return'))
		}
	});
};
