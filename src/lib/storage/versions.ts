/**
 * Tells which of two versions of a quiz, one here and one in the backup, has the other one in it,
 * or that neither does, as when it was edited on two devices before they synced.
 *
 * A version number alone can't: both devices count on from the same one. So every version in the
 * backup says who changed the quiz and up to which version, and one has another in it when it
 * knows of everything that one does. Times are no part of it, as clocks can be wrong.
 */

type Numbered = { versionId: number; lastEdited: number };

/** One version of a quiz, told from another with the same number. */
export type Mark = string;

export const markOf = ({ versionId, lastEdited }: Numbered): Mark => `${versionId}.${lastEdited}`;

/**
 * The last version each of those who changed a quiz made of it. It has those versions in it, or
 * they were kept as copies: nothing is missing without them.
 */
export type Edits = Record<string, number>;

/** What a device remembers about the backup of one quiz. */
export type BackupState = {
	/** The version there that the one here is, or takes the place of. Empty while there is none. */
	mark: Mark;
	/** The version from there that the one here has in it, when that isn't the same one */
	within?: Mark;
	/** Whose changes that version has in it */
	seen: Edits;
	/** What this device goes by in them */
	me: string;
	/** The last version from there that took the place of the one here */
	from?: Mark;
	/** Whether `seen` leaves something out, as nobody kept count before */
	rough?: boolean;
};

export type LocalVersion = Numbered & {
	/** The `from` of the state it was edited under, which stays with it as it is edited */
	from?: Mark;
};

export type RemoteVersion = Numbered & {
	/** Missing when an older version of this site stored it */
	edits?: Edits;
};

export function merge(a: Edits, b: Edits): Edits {
	const merged = { ...a };
	for (const [who, version] of Object.entries(b)) {
		merged[who] = Math.max(version, merged[who] ?? version);
	}
	return merged;
}

const covers = (a: Edits, b: Edits): boolean =>
	Object.entries(b).every(([who, version]) => (a[who] ?? -1) >= version);

/** Whether what is here was typed over a version from the backup without having seen it. */
export const typedOver = (local: LocalVersion, state?: BackupState): boolean =>
	state !== undefined && local.from !== state.from;

/** Whose changes the version here has in it. */
export function editsHere(local: LocalVersion, state?: BackupState): Edits {
	const mark = markOf(local);
	if (!state) return { [mark]: local.versionId };
	if (mark === state.mark) return state.seen;
	// A quiz replaced by one with a lower number counts from there, so under another name
	let me = state.me;
	while ((state.seen[me] ?? -1) >= local.versionId) me += '+';
	const mine = { [me]: local.versionId };
	return typedOver(local, state) ? mine : { ...state.seen, ...mine };
}

/** Whose changes a version in the backup has in it. */
export const editsThere = (remote: RemoteVersion): Edits =>
	remote.edits ?? { [markOf(remote)]: remote.versionId };

const isLater = (a: Numbered, b: Numbered): boolean =>
	a.versionId > b.versionId && a.lastEdited > b.lastEdited;

/** Which one has the other in it, or `apart` when neither does. */
export function compare(
	local: LocalVersion,
	state: BackupState | undefined,
	remote: RemoteVersion
): 'same' | 'here' | 'there' | 'apart' {
	if (markOf(local) === markOf(remote)) return 'same';
	if (typedOver(local, state)) return 'apart';

	const [here, there] = [editsHere(local, state), editsThere(remote)];
	const [hereHas, thereHas] = [covers(here, there), covers(there, here)];
	if (hereHas !== thereHas) return hereHas ? 'here' : 'there';

	// Nothing here was kept count of yet. Nearly always only one side was changed since they
	// last synced, unless the numbers and the times say otherwise, or the backup's count does.
	if (!state) {
		if (isLater(remote, local)) return 'there';
		return !remote.edits && isLater(local, remote) ? 'here' : 'apart';
	}
	if (markOf(remote) === state.mark) return 'here';
	// An older version of this site stored it, most likely over the one it got from the backup
	const unchanged = markOf(local) === state.mark;
	const unsure = state.rough || !remote.edits;
	return unsure && unchanged && remote.versionId > local.versionId ? 'there' : 'apart';
}
