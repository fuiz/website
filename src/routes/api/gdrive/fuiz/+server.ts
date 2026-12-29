import { getCreations, getDrive } from '../driveUtil';
import type { RequestHandler } from './$types';

// GET - List all fuiz files
export const GET: RequestHandler = async ({ cookies }) => {
	const drive = getDrive(cookies);

	const files = (await getCreations(drive)).map((file) => {
		// Drive leaves them out when there are none, and one such file mustn't stop every sync
		const properties: Partial<typeof file.properties> | undefined = file.properties;
		return {
			uniqueId: file.name,
			lastEdited: Number(properties?.lastEdited ?? 0),
			versionId: Number(properties?.versionId ?? 0)
		};
	});

	return new Response(JSON.stringify(files), {
		headers: {
			'Content-Type': 'application/json'
		}
	});
};
