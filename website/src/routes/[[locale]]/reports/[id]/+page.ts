import { onceRead } from '$lib/navigation/firstPage';
import { findCreationByUniqueId, getReport, loadLocalOnly } from '$lib/storage';
import type { PageLoad } from './$types';

async function read(id: number) {
	if (Number.isNaN(id)) return undefined;
	try {
		const database = await loadLocalOnly();
		const report = await getReport(id, database);
		if (!report) return undefined;
		const origin = report.fuizUniqueId
			? await findCreationByUniqueId(report.fuizUniqueId, database)
			: undefined;
		return { report, origin };
	} catch (error) {
		console.error('Failed to read the report', error);
		return 'blocked' as const;
	}
}

export const load: PageLoad = async ({ params }) => {
	const id = parseInt(params.id, 10);
	return { report: await onceRead(() => read(id)) };
};
