import { isNotUndefined } from '../util';
import type { InternalFuizMetadata, InternalReport, LocalDatabase, ReportBody } from '.';
import type { RemoteSync } from './interface';
import { addReportLocal, getReportLocal, replaceOlderReportLocal } from './local';
import { inOrder, inTurns } from './turns';

/**
 * What was deleted since the page was opened. The backup may still have it, when it couldn't
 * be reached or wasn't known yet, and the next sync would otherwise bring it back.
 */
export const deletedHere = new Set<string>();

/**
 * What is sent about the same quiz or report goes one after the other. An older version could
 * otherwise arrive last, or a deletion before what it was to delete.
 */
export const sending = inOrder();

/**
 * What is in the backup and what is here, to tell apart. What is here is read before and after,
 * as the backup takes a while to answer: something added in the meantime is in it already, and
 * something another tab deleted may still be. Neither is new.
 */
export async function listBoth(
	listRemote: () => Promise<InternalFuizMetadata[]>,
	listLocal: () => Promise<[number, InternalFuizMetadata][]>
): Promise<{ onRemote: InternalFuizMetadata[]; onLocal: [number, InternalFuizMetadata][] }> {
	const ids = (list: [number, InternalFuizMetadata][]) =>
		new Set(list.map(([, { uniqueId }]) => uniqueId));
	const before = ids(await listLocal());
	const listed = await listRemote();
	const onLocal = await listLocal();
	const now = ids(onLocal);
	return {
		onRemote: listed.filter(
			({ uniqueId }) => now.has(uniqueId) || !before.has(uniqueId) || deletedHere.has(uniqueId)
		),
		onLocal
	};
}

/** Runs all of them. One that fails doesn't stop the others, but isn't kept quiet either. */
export async function runAll(tasks: (() => Promise<void>)[]): Promise<void> {
	const outcomes = await Promise.allSettled(tasks.map((task) => task()));
	const failure = outcomes.find((outcome) => outcome.status === 'rejected');
	if (failure) throw failure.reason;
}

/** Everything `reconcile` needs to know about one kind of synced record. */
export type SyncEntity<TInternal extends InternalFuizMetadata, TBody> = {
	getLocal(key: number, database: LocalDatabase): Promise<TInternal | undefined>;
	addLocal(value: TInternal, database: LocalDatabase): Promise<number>;
	/** Leaves it alone when it was edited or deleted here since */
	updateLocal(key: number, value: TInternal, database: LocalDatabase): Promise<void>;
	getRemote(remote: RemoteSync, uniqueId: string): Promise<TBody | undefined>;
	createRemote(remote: RemoteSync, uniqueId: string, value: TInternal): Promise<void>;
	updateRemote(remote: RemoteSync, uniqueId: string, value: TInternal): Promise<void>;
	deleteRemote(remote: RemoteSync, uniqueId: string): Promise<void>;
	compose(metadata: InternalFuizMetadata, body: TBody): TInternal;
};

export const reportEntity: SyncEntity<InternalReport, ReportBody> = {
	getLocal: getReportLocal,
	addLocal: addReportLocal,
	updateLocal: replaceOlderReportLocal,
	getRemote: (remote, uniqueId) => remote.getReport(uniqueId),
	createRemote: (remote, uniqueId, value) => remote.createReport(uniqueId, value),
	updateRemote: (remote, uniqueId, value) => remote.updateReport(uniqueId, value),
	deleteRemote: (remote, uniqueId) => remote.deleteReport(uniqueId),
	compose: (metadata, body) => ({ ...body, ...metadata })
};

/**
 * Brings both sides to the highest version of each record. That is enough for reports, of which
 * only the name can change; for quizzes, see `syncQuizzes`.
 */
export async function reconcile<TInternal extends InternalFuizMetadata, TBody>(
	remoteDatabase: RemoteSync,
	localDatabase: LocalDatabase,
	onRemote: InternalFuizMetadata[],
	onLocal: [number, InternalFuizMetadata][],
	entity: SyncEntity<TInternal, TBody>
) {
	const uniqueIdToRemote: Map<string, InternalFuizMetadata> = new Map();
	for (const remote of onRemote) {
		const existing = uniqueIdToRemote.get(remote.uniqueId);
		if (existing === undefined || remote.versionId > existing.versionId) {
			uniqueIdToRemote.set(remote.uniqueId, remote);
		}
	}

	const getRemote = (id: string) => {
		return uniqueIdToRemote.get(id);
	};

	const uniqueIdToLocal: Map<string, [number, InternalFuizMetadata]> = new Map();
	for (const [key, local] of onLocal) {
		const existing = uniqueIdToLocal.get(local.uniqueId);
		if (existing === undefined || local.versionId > existing[1].versionId) {
			uniqueIdToLocal.set(local.uniqueId, [key, local]);
		}
	}

	const getLocal = (id: string) => {
		return uniqueIdToLocal.get(id);
	};

	const [toDelete, onlyInRemote] = [true, false].map((deleted) =>
		[...uniqueIdToRemote.values()].filter(
			(c) => getLocal(c.uniqueId) === undefined && deletedHere.has(c.uniqueId) === deleted
		)
	);
	const onlyInExisting = [...uniqueIdToLocal.values()].filter(
		([, c]) => getRemote(c.uniqueId) === undefined
	);
	const remoteNewer = [...uniqueIdToRemote.values()]
		.map((c) => {
			const local = getLocal(c.uniqueId);
			if (!local) return undefined;
			const [localKey, localInternal] = local;
			const localVersion = localInternal.versionId ?? 0;
			const remoteVersion = c.versionId ?? 0;
			return localVersion < remoteVersion
				? ([c, localKey] satisfies [InternalFuizMetadata, number])
				: undefined;
		})
		.filter(isNotUndefined);
	const localNewer = [...uniqueIdToLocal.values()].filter(([, c]) => {
		const remote = getRemote(c.uniqueId);
		return remote && remote.versionId < c.versionId;
	});

	// A few at a time, as Google turns away a crowd
	const turn = inTurns(4);
	const about = (uniqueId: string, task: () => Promise<void>) => () => sending(uniqueId, task);
	const tasks: (() => Promise<void>)[] = [
		...toDelete.map((c) =>
			about(c.uniqueId, () => entity.deleteRemote(remoteDatabase, c.uniqueId))
		),
		...onlyInRemote.map((c) =>
			about(c.uniqueId, async () => {
				const body = await entity.getRemote(remoteDatabase, c.uniqueId);
				if (!body) return;

				await entity.addLocal(entity.compose(c, body), localDatabase);
			})
		),
		...onlyInExisting.map(([key, { uniqueId }]) =>
			about(uniqueId, async () => {
				const here = () => entity.getLocal(key, localDatabase);
				const existing = await here();
				if (!existing) return;
				await entity.createRemote(remoteDatabase, uniqueId, existing);
				// It may have been deleted while it was on its way, also by another tab
				if (!(await here())) await entity.deleteRemote(remoteDatabase, uniqueId);
			})
		),
		...remoteNewer.map(([c, localKey]) =>
			about(c.uniqueId, async () => {
				const body = await entity.getRemote(remoteDatabase, c.uniqueId);
				if (!body) return;

				await entity.updateLocal(localKey, entity.compose(c, body), localDatabase);
			})
		),
		...localNewer.map(([key, { uniqueId }]) =>
			about(uniqueId, async () => {
				const existing = await entity.getLocal(key, localDatabase);
				if (!existing) return;
				await entity.updateRemote(remoteDatabase, uniqueId, existing);
			})
		)
	];
	await runAll(tasks.map((task) => () => turn(task)));
}
