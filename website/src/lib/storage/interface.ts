import type { Base64Media } from '../types';
import type {
	CreationId,
	InternalFuiz,
	InternalFuizMetadata,
	InternalReport,
	ReportBody,
	ReportId
} from '.';
import type { Edits, Mark, RemoteVersion } from './versions';

/** The backup no longer lets us in, which only logging in to it again can mend. */
export class BackupSignedOut extends Error {}

/** A quiz as it is in the backup */
export type RemoteQuiz = RemoteVersion & Pick<InternalFuiz, 'config' | 'copyOf'>;

export interface RemoteSyncProviderStatus {
	authenticated: boolean;
	available: boolean;
}

export interface RemoteSyncProvider {
	// Static metadata
	readonly name: string;
	readonly displayName: string;

	// Static authentication methods
	status(): Promise<RemoteSyncProviderStatus>;
	login(returnUrl?: string): void;

	// Constructor creates instances with these instance methods
	new (): {
		readonly name: string;
		readonly displayName: string;

		// Instance methods
		logout(returnUrl?: string): void;
		sync(
			localDatabase: IDBDatabase,
			creations: () => Promise<[CreationId, InternalFuizMetadata][]>
		): Promise<void>;
		/** Says whether it was, which it isn't when there is one already */
		create(uuid: string, internalFuiz: InternalFuiz, edits: Edits): Promise<boolean>;
		get(uuid: string): Promise<RemoteQuiz | undefined>;
		/** Only takes the place of the version called `replaces`, and says when that isn't there */
		update(
			uuid: string,
			internalFuiz: InternalFuiz,
			edits: Edits,
			replaces: Mark
		): Promise<'done' | 'moved' | 'gone'>;
		/** Says whether it is gone, which it isn't when it is no longer the version called `replaces` */
		delete(uuid: string, replaces: Mark): Promise<boolean>;
		createImage(hash: string, value: Base64Media): Promise<void>;
		getImage(hash: string): Promise<Base64Media | undefined>;

		syncReports(
			localDatabase: IDBDatabase,
			reports: () => Promise<[ReportId, InternalFuizMetadata][]>
		): Promise<void>;
		createReport(uuid: string, report: InternalReport): Promise<void>;
		getReport(uuid: string): Promise<ReportBody | undefined>;
		updateReport(uuid: string, report: InternalReport): Promise<void>;
		deleteReport(uuid: string): Promise<void>;
	};
}

export type RemoteSync = InstanceType<RemoteSyncProvider>;
