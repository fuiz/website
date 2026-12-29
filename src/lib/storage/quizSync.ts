import objectHash from 'object-hash';
import { canonicalize } from '../canonicalize';
import { limits } from '../limits';
import * as m from '../paraglide/messages.js';
import { type Base64Media, getMedia } from '../types';
import type {
	CreationId,
	InternalFuiz,
	InternalFuizMetadata,
	LocalDatabase,
	MediaReferencedFuizConfig
} from '.';
import type { RemoteQuiz, RemoteSync } from './interface';
import { rememberKept } from './keptBoth';
import {
	addBackedUpLocal,
	getAllCreationsLocal,
	getBackedUpLocal,
	retrieveMediaFromLocal,
	setBackupStateLocal,
	settleLocal,
	tellEditors,
	updateLocalImagesDatabase
} from './local';
import { inTurns } from './turns';
import { deletedHere, runAll, sending } from './utils';
import {
	type BackupState,
	compare,
	type Edits,
	editsHere,
	editsThere,
	type Mark,
	markOf,
	merge,
	typedOver
} from './versions';

/** A quiz deleted since the page was opened, as it was then, to tell later edits of it from that. */
export const deletedQuizzes = new Map<string, { creation: InternalFuiz; state?: BackupState }>();

export function rememberDeleted(deleted: { creation: InternalFuiz; state?: BackupState }): void {
	deletedQuizzes.set(deleted.creation.uniqueId, deleted);
	deletedHere.add(deleted.creation.uniqueId);
}

/** Longer than sending one quiz should take. */
const LOCK_WAIT_MS = 5 * 60_000;

/** One thing at a time about each quiz's backup, in every tab. */
function alone(uniqueId: string, task: () => Promise<void>): Promise<void> {
	return sending(uniqueId, async () => {
		if (!('locks' in navigator)) return await task();
		await navigator.locks.request(
			`fuiz-backup-${uniqueId}`,
			{ signal: AbortSignal.timeout(LOCK_WAIT_MS) },
			task
		);
	});
}

function pictures(config: MediaReferencedFuizConfig): { hash: string; alt: string }[] {
	return config.slides.flatMap((slide) => {
		const media = getMedia(slide);
		return media ? [media.Image.HashReference] : [];
	});
}

/**
 * Sends the images a quiz refers to, which has to come after them. All of them each time, as
 * one saved here may never have arrived there; the backup remembers those that did.
 */
async function sendImages(
	remote: RemoteSync,
	config: MediaReferencedFuizConfig,
	atHand: Map<string, Base64Media>,
	local: LocalDatabase
): Promise<void> {
	await Promise.all(
		pictures(config).map(async ({ hash, alt }) => {
			const media = atHand.get(hash) ?? (await retrieveMediaFromLocal(hash, local, alt));
			if (media) await remote.createImage(hash, media);
		})
	);
}

async function fetchImages(
	remote: RemoteSync,
	config: MediaReferencedFuizConfig,
	local: LocalDatabase
): Promise<void> {
	await Promise.all(
		pictures(config).map(async ({ hash }) => {
			if (await retrieveMediaFromLocal(hash, local)) return;
			const media = await remote.getImage(hash);
			if (media) await updateLocalImagesDatabase(media, hash, local);
		})
	);
}

/** Whether two versions say the same, whatever order their parts were written in. */
function sameContent(a: MediaReferencedFuizConfig, b: MediaReferencedFuizConfig): boolean {
	const [left, right] = [a, b].map((config) =>
		objectHash(JSON.parse(JSON.stringify(canonicalize(config))))
	);
	return left === right;
}

/** The same for the same version on every device, so that two that keep it make one copy. */
function copyId(uniqueId: string, mark: Mark): string {
	const hash = objectHash([uniqueId, mark]);
	return [
		[0, 8],
		[8, 12],
		[12, 16],
		[16, 20],
		[20, 32]
	]
		.map(([start, end]) => hash.slice(start, end))
		.join('-');
}

/** What the other version of a quiz is called, unlike any quiz here. */
function copyTitle(title: string, others: InternalFuiz[]): string {
	const ending = m.other_version({ title: '' }).trimEnd();
	const start = title.replace(/ \d+$/, '').endsWith(ending)
		? title.slice(0, title.lastIndexOf(ending))
		: title.trim() || m.untitled();
	const room = limits.fuiz.maxTitleLength - ending.length - 4;
	const name = m.other_version({ title: [...start].slice(0, room).join('') });
	const taken = new Set(others.map(({ config }) => config.title));
	let unique: string = name;
	for (let number = 2; taken.has(unique); number++) unique = `${name} ${number}`;
	return unique;
}

/** A version of a quiz as one of its own, for when another one takes its place here. */
export async function asCopy(aside: InternalFuiz, local: LocalDatabase): Promise<InternalFuiz> {
	const others = (await getAllCreationsLocal(local)).map(([, quiz]) => quiz);
	return {
		uniqueId: copyId(aside.uniqueId, markOf(aside)),
		versionId: 0,
		lastEdited: aside.lastEdited,
		config: { ...aside.config, title: copyTitle(aside.config.title, others) }
	};
}

/** Being sent matters more than remembering it: with a full disk, the backup is all there is. */
async function note(id: CreationId, state: BackupState, local: LocalDatabase): Promise<void> {
	try {
		await setBackupStateLocal(id, state, local);
	} catch (error) {
		console.error('Failed to remember what is backed up', error);
	}
}

const newName = () => crypto.randomUUID().slice(0, 8);

const composed = (uniqueId: string, there: RemoteQuiz): InternalFuiz => ({
	uniqueId,
	versionId: there.versionId,
	lastEdited: there.lastEdited,
	config: there.config,
	...(there.copyOf && { copyOf: there.copyOf })
});

/** Long enough for an editor in another tab to save what is being typed. */
const EDITOR_MS = 60;

/**
 * A copy to keep of a version that loses its place. Another device may have kept one before, of
 * the version `within` the one here now. Nobody needs that any more, so
 * unless it was edited itself, the new one takes its place.
 */
async function copyOf(
	aside: InternalFuiz,
	within: Mark,
	remote: RemoteSync,
	local: LocalDatabase
): Promise<{ copy: InternalFuiz; copyOver?: { id: CreationId; mark: Mark } }> {
	// That other device's copy may not have come down yet
	if (within) await bringHere(copyId(aside.uniqueId, within), remote, local);
	const all = await getAllCreationsLocal(local);
	const name = (mark: Mark) => `${aside.uniqueId}/${mark}`;
	const earlier = all.find(
		([, quiz]) => quiz.copyOf?.version === name(within) && quiz.copyOf.versionId === quiz.versionId
	);
	if (earlier) {
		// What is being typed in it is an edit too, which then keeps it
		tellEditors(earlier[0], 'save');
		await new Promise((resolve) => setTimeout(resolve, EDITOR_MS));
	}
	const versionId = earlier ? earlier[1].versionId + 1 : 0;
	const version = name(markOf(aside));
	const others = all.filter((entry) => entry !== earlier).map(([, quiz]) => quiz);
	return {
		copy: {
			uniqueId: earlier?.[1].uniqueId ?? copyId(aside.uniqueId, markOf(aside)),
			versionId,
			lastEdited: aside.lastEdited,
			config: { ...aside.config, title: copyTitle(aside.config.title, others) },
			copyOf: { version, versionId },
			...(earlier?.[1].from && { from: earlier[1].from })
		},
		copyOver: earlier && { id: earlier[0], mark: markOf(earlier[1]) }
	};
}

/** How often a quiz can change on either side while it is being looked at. */
const ATTEMPTS = 8;

type Known = {
	/** The version in the backup as far as is known, or `none` */
	there?: Mark | 'none';
	/** Whether somebody is editing it here right now, so that theirs is the newest */
	editing?: boolean;
	/** Images that needn't be read back */
	atHand?: Map<string, Base64Media>;
};

/**
 * Brings a quiz here and its backup to the same version: the one that has the other in it, or
 * when neither does, the newer one, with the other kept beside it as a copy.
 */
async function settle(
	id: CreationId,
	uniqueId: string,
	remote: RemoteSync,
	local: LocalDatabase,
	{ there: known, editing = false, atHand = new Map() }: Known = {}
): Promise<void> {
	let there = known;
	let asked = false;
	for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
		const found = await getBackedUpLocal(id, local);
		if (found?.creation.uniqueId !== uniqueId) return;
		const { creation, state } = found;
		const mark = markOf(creation);
		const replaced = typedOver(creation, state);

		if (there === mark && !replaced) {
			if (state?.mark === mark) return;
			if (!state) {
				// From before this was kept count of. Whoever changed it is found out once it matters.
				const seen = { [mark]: creation.versionId };
				await note(id, { mark, seen, me: newName(), rough: true }, local);
				return;
			}
		}

		if (there === 'none') {
			// Before it is sent, so that it is known as this device's also if this is cut short
			const mine = state ?? { mark: '', seen: {}, me: newName() };
			if (!state) await note(id, mine, local);
			const edits = editsHere(creation, mine);
			await sendImages(remote, creation.config, atHand, local);
			// It may have been deleted while it was on its way, also by another tab
			if (!(await getBackedUpLocal(id, local))) return;
			if (!(await remote.create(uniqueId, creation, edits))) {
				there = undefined;
				const other = await remote.get(uniqueId);
				if (other) there = markOf(other);
				continue;
			}
			if (!(await getBackedUpLocal(id, local))) {
				await remote.delete(uniqueId, mark);
				return;
			}
			await note(id, { mark, seen: edits, me: mine.me, from: creation.from }, local);
			return;
		}

		there ??= state?.mark || undefined;
		const buildsOnIt = state && !state.rough && !replaced && there === state.mark && there !== mark;
		const other = buildsOnIt ? undefined : await remote.get(uniqueId);
		if (!buildsOnIt && !other) {
			there = 'none';
			continue;
		}
		if (other) there = markOf(other);
		const replaces = there;
		if (replaces === undefined) continue;

		const outcome = other ? compare(creation, state, other) : 'here';
		const me = state?.me ?? newName();
		const seen = [replaced && state?.seen, other && editsThere(other)].reduce<Edits>(
			(all, edits) => merge(all, edits || {}),
			editsHere(creation, state)
		);

		if (outcome === 'same' && other) {
			await note(
				id,
				{ mark, seen: editsThere(other), me, from: creation.from, rough: !other.edits },
				local
			);
			return;
		}

		if (outcome === 'here') {
			const number = other?.versionId ?? Number.parseInt(replaces, 10);
			if (creation.versionId <= number) {
				// An older version of this site goes by the number alone
				const versionId = number + 1;
				const { done } = await settleLocal(
					id,
					mark,
					{ creation: { ...creation, versionId } },
					local
				);
				if (done) tellEditors(id, { version: versionId });
				continue;
			}
			await sendImages(remote, creation.config, atHand, local);
			if (!(await getBackedUpLocal(id, local))) return;
			const sent = await remote.update(uniqueId, creation, seen, replaces);
			if (sent === 'done') {
				await note(id, { mark, seen, me, from: creation.from }, local);
				return;
			}
			const now = sent === 'gone' ? undefined : await remote.get(uniqueId);
			there = now ? markOf(now) : 'none';
			continue;
		}

		if (!other) continue;
		await fetchImages(remote, other.config, local);
		if (!asked) {
			// What is being typed counts too, and is newer than anything in the backup
			asked = true;
			tellEditors(id, 'save');
			await new Promise((resolve) => setTimeout(resolve, EDITOR_MS));
			const now = await getBackedUpLocal(id, local);
			if (now && markOf(now.creation) !== mark) {
				editing = true;
				continue;
			}
		}

		const theirs = { ...composed(uniqueId, other), from: replaces };
		const taken: BackupState = {
			mark: replaces,
			// Without what was here, unless that is in it. Edits made on top of it then go by a new
			// name, as the old one stands for those that are left out.
			seen: outcome === 'there' ? seen : editsThere(other),
			me: outcome === 'there' ? me : newName(),
			from: replaces,
			rough: !other.edits
		};
		if (outcome === 'there' || sameContent(creation.config, other.config)) {
			const { done } = await settleLocal(id, mark, { creation: theirs, state: taken }, local);
			if (done) tellEditors(id, { version: theirs.versionId });
			if (done) return;
			continue;
		}

		const keepsPlace = editing || replaced || creation.lastEdited >= other.lastEdited;
		const aside = keepsPlace ? theirs : creation;
		const within = replaced ? '' : (state?.within ?? state?.mark ?? '');
		const { copy, copyOver } = await copyOf(aside, within, remote, local);
		const versionId = Math.max(creation.versionId, other.versionId) + 1;
		const settled = await settleLocal(
			id,
			mark,
			keepsPlace
				? {
						creation: { ...creation, versionId },
						state: {
							mark: replaces,
							within,
							seen,
							me,
							from: creation.from
						},
						copy,
						copyOver
					}
				: { creation: theirs, state: taken, copy, copyOver },
			local
		);
		if (!settled.done) continue;
		const kept = copy.config.title;
		rememberKept({ id, title: kept });
		tellEditors(id, { version: keepsPlace ? versionId : theirs.versionId, kept });
		// First, so that the backup is never without one of the two
		if (settled.copyId !== undefined) {
			if (copyOver) tellEditors(settled.copyId, { version: copy.versionId });
			const { uniqueId: copied } = (await getBackedUpLocal(settled.copyId, local))?.creation ?? {};
			if (copied) await settleHere(settled.copyId, copied, remote, local);
		}
		// Theirs is in the backup already; ours still has to take its place there
	}
	throw new Error('the quiz kept changing');
}

export function settleHere(
	id: CreationId,
	uniqueId: string,
	remote: RemoteSync,
	local: LocalDatabase,
	known?: Known
): Promise<void> {
	return alone(uniqueId, () => settle(id, uniqueId, remote, local, known));
}

/** Deletes a quiz that was deleted here from the backup, unless it was edited elsewhere since. */
export function deleteThere(uniqueId: string, remote: RemoteSync): Promise<void> {
	return alone(uniqueId, async () => {
		const deleted = deletedQuizzes.get(uniqueId);
		if (!deleted) return;
		const { creation, state } = deleted;
		if (state?.mark && !typedOver(creation, state) && (await remote.delete(uniqueId, state.mark))) {
			return;
		}
		for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
			const other = await remote.get(uniqueId);
			if (!other) return;
			const outcome = compare(creation, state, other);
			if (
				outcome === 'there' ||
				(outcome === 'apart' && !sameContent(creation.config, other.config))
			) {
				// The next sync brings it back
				deletedQuizzes.delete(uniqueId);
				deletedHere.delete(uniqueId);
				return;
			}
			if (await remote.delete(uniqueId, markOf(other))) return;
		}
		throw new Error('the quiz kept changing');
	});
}

/** Brings down a quiz that is only in the backup. */
function bringHere(uniqueId: string, remote: RemoteSync, local: LocalDatabase): Promise<void> {
	return alone(uniqueId, async () => {
		const other = await remote.get(uniqueId);
		// Or deleted here while this was waiting
		if (!other || deletedHere.has(uniqueId)) return;
		await fetchImages(remote, other.config, local);
		await addBackedUpLocal(
			composed(uniqueId, other),
			{ mark: markOf(other), seen: editsThere(other), me: newName(), rough: !other.edits },
			local
		);
	});
}

export async function syncQuizzes(
	remote: RemoteSync,
	local: LocalDatabase,
	onRemote: InternalFuizMetadata[],
	onLocal: [CreationId, InternalFuizMetadata][]
): Promise<void> {
	const newest = <T>(entries: [InternalFuizMetadata, T][]) => {
		const found = new Map<string, [InternalFuizMetadata, T]>();
		for (const entry of entries) {
			const before = found.get(entry[0].uniqueId);
			if (!before || before[0].versionId < entry[0].versionId) found.set(entry[0].uniqueId, entry);
		}
		return found;
	};
	const there = newest(onRemote.map((quiz) => [quiz, undefined]));
	const here = newest(onLocal.map(([id, quiz]) => [quiz, id]));

	// A few at a time: each holds its pictures in memory, and Google turns away a crowd
	const turn = inTurns(4);
	/** Those that fail don't keep the others from their turn. */
	const each = (quizzes: Iterable<string>, task: (uniqueId: string) => Promise<void>) =>
		runAll([...quizzes].map((uniqueId) => () => turn(() => task(uniqueId))));

	// Copies another device made come first, so that they aren't made here again
	const onlyThere = [...there.keys()].filter((uniqueId) => !here.has(uniqueId));
	const brought = each(onlyThere, async (uniqueId) => {
		if (deletedHere.has(uniqueId)) await deleteThere(uniqueId, remote);
		if (!deletedHere.has(uniqueId)) await bringHere(uniqueId, remote, local);
	});
	await brought.catch(() => {});
	const settled = each(here.keys(), async (uniqueId) => {
		const listed = there.get(uniqueId)?.[0];
		const id = here.get(uniqueId)?.[1];
		if (id === undefined) return;
		const known = listed ? markOf(listed) : 'none';
		await settleHere(id, uniqueId, remote, local, { there: known });
	});
	await Promise.all([brought, settled]);
}
