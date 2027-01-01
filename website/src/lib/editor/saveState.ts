import type { BackupOutcome } from '$lib/storage';

/** What the bar above the editor says about the changes made in it */
export type SaveState = 'unsaved' | 'saving' | 'here' | 'backedUp' | 'notBackedUp' | 'signedOut';

/**
 * Where the quiz is as it is now. Never says more than is certain, and nothing at all while it
 * isn't known yet whether there is a backup, or whether that has this version.
 */
export function saveState(known: {
	/** The browser refused to store it */
	unsaved: boolean;
	/** There is a change that isn't stored in the browser yet */
	storing: boolean;
	/** There is a change on its way to the backup */
	sending: boolean;
	/** Whether there is a backup, or nothing while that is being asked */
	hasBackup: boolean | undefined;
	/** How the last version sent there fared */
	outcome: BackupOutcome | undefined;
}): SaveState | undefined {
	if (known.unsaved) return 'unsaved';
	if (known.storing || known.sending) return 'saving';
	if (known.hasBackup === undefined) return undefined;
	if (!known.hasBackup) return 'here';
	switch (known.outcome) {
		case 'done':
			return 'backedUp';
		case 'failed':
			return 'notBackedUp';
		case 'signedOut':
			return 'signedOut';
		default:
			return undefined;
	}
}
