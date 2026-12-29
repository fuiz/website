import type { Base64Media } from '../../types';
import { bring } from '../../util';
import {
	type CreationId,
	type InternalFuiz,
	type InternalFuizMetadata,
	type InternalReport,
	type LocalDatabase,
	type LooseMediaReferencedFuizConfig,
	type MediaReferencedFuizConfig,
	type ReportBody,
	type ReportId,
	strictifyMediaReference
} from '..';
import { BackupSignedOut } from '../interface';
import { inTurns } from '../turns';
import { creationEntity, listBoth, reconcile, reportEntity } from '../utils';

/** Google refuses some of what comes all at once, as deleting a hundred quizzes would. */
const turn = inTurns(6);

/** Long enough for a large picture on a slow line. One that hangs would keep the others waiting. */
const PATIENCE_MS = 2 * 60_000;

/** The editor opens only after this answers, so on a dead line it goes on without a backup. */
const STATUS_PATIENCE_MS = 8_000;

/**
 * Asks the server for something, and throws unless it went well, so that nothing counts as
 * backed up that isn't. `fine` is a status that is as good as success: already deleted,
 * already there, or not there to be read.
 */
async function request(url: string, init?: RequestInit, fine?: number): Promise<Response> {
	const response = await turn(() =>
		fetch(url, { ...init, signal: AbortSignal.timeout(PATIENCE_MS) })
	);
	if (response.status === 401) throw new BackupSignedOut('Google Drive: logged out');
	if (!response.ok && response.status !== fine) {
		throw new Error(`Google Drive: ${init?.method ?? 'GET'} ${url} gave ${response.status}`);
	}
	return response;
}

async function isImageThere(hash: string): Promise<boolean> {
	const response = await turn(() =>
		bring(`/api/gdrive/images/${hash}`, {
			method: 'HEAD',
			signal: AbortSignal.timeout(PATIENCE_MS)
		})
	);
	return response?.ok ?? false;
}

export class GoogleDriveSync {
	// Static metadata
	static readonly name = 'google-drive';
	static readonly displayName = 'Google Drive';

	name = GoogleDriveSync.name;
	displayName = GoogleDriveSync.displayName;

	// Static method - check authentication and availability status
	static async status(): Promise<{ authenticated: boolean; available: boolean }> {
		try {
			const response = await fetch('/api/gdrive/status', {
				signal: AbortSignal.timeout(STATUS_PATIENCE_MS)
			});
			if (!response.ok) return { authenticated: false, available: false };
			const status = await response.json();
			return {
				authenticated: status.authenticated,
				available: status.available
			};
		} catch {
			return { authenticated: false, available: false };
		}
	}

	// Static method - initiate login
	static login(returnUrl?: string): void {
		const url = returnUrl ?? window.location.pathname;
		window.location.href = `/api/gdrive/login?return=${encodeURIComponent(url)}`;
	}

	/** Images on their way to the backup or known to be in it, so that each is looked up once */
	private readonly images = new Map<string, Promise<void>>();

	// Instance method - logout
	logout(returnUrl?: string): void {
		const url = returnUrl ?? window.location.pathname;
		window.location.href = `/api/gdrive/logout?return=${encodeURIComponent(url)}`;
	}

	async sync(
		localDatabase: LocalDatabase,
		creations: () => Promise<[CreationId, InternalFuizMetadata][]>
	): Promise<void> {
		const { onRemote, onLocal } = await listBoth(
			async () => await (await request(`/api/gdrive/fuiz`)).json(),
			creations
		);

		await reconcile(
			this,
			localDatabase,
			onRemote,
			async (hash) => {
				return await isImageThere(hash);
			},
			onLocal,
			creationEntity
		);
	}

	async syncReports(
		localDatabase: LocalDatabase,
		reports: () => Promise<[ReportId, InternalFuizMetadata][]>
	): Promise<void> {
		const { onRemote, onLocal } = await listBoth(
			async () => await (await request(`/api/gdrive/reports`)).json(),
			reports
		);

		await reconcile(
			this,
			localDatabase,
			onRemote,
			// Reports reference no media, so nothing is ever probed.
			async () => true,
			onLocal,
			reportEntity
		);
	}

	async getReport(uuid: string): Promise<ReportBody | undefined> {
		const res = await request(`/api/gdrive/reports/${uuid}`, undefined, 404);
		return res.ok ? ((await res.json()) as ReportBody) : undefined;
	}

	async createReport(uuid: string, report: InternalReport): Promise<void> {
		await request(
			`/api/gdrive/reports/${uuid}`,
			{
				method: 'POST',
				body: JSON.stringify(report)
			},
			409
		);
	}

	async updateReport(uuid: string, report: InternalReport): Promise<void> {
		await request(`/api/gdrive/reports/${uuid}`, {
			method: 'PUT',
			body: JSON.stringify(report)
		});
	}

	async deleteReport(uuid: string): Promise<void> {
		await request(
			`/api/gdrive/reports/${uuid}`,
			{
				method: 'DELETE'
			},
			404
		);
	}

	async get(uuid: string): Promise<MediaReferencedFuizConfig | undefined> {
		const res = await request(`/api/gdrive/fuiz/${uuid}`, undefined, 404);

		return res.ok
			? strictifyMediaReference((await res.json()) as LooseMediaReferencedFuizConfig)
			: undefined;
	}

	async create(uuid: string, internalFuiz: InternalFuiz): Promise<void> {
		await request(
			`/api/gdrive/fuiz/${uuid}`,
			{
				method: 'POST',
				body: JSON.stringify(internalFuiz)
			},
			409
		);
	}

	async update(uuid: string, internalFuiz: InternalFuiz): Promise<void> {
		await request(`/api/gdrive/fuiz/${uuid}`, {
			method: 'PUT',
			body: JSON.stringify(internalFuiz)
		});
	}

	async delete(uuid: string): Promise<void> {
		await request(
			`/api/gdrive/fuiz/${uuid}`,
			{
				method: 'DELETE'
			},
			404
		);
	}

	async createImage(hash: string, value: Base64Media): Promise<void> {
		const known = this.images.get(hash);
		if (known) return await known;
		const sent = this.sendImage(hash, value);
		this.images.set(hash, sent);
		try {
			await sent;
		} catch (error) {
			this.images.delete(hash);
			throw error;
		}
	}

	private async sendImage(hash: string, value: Base64Media): Promise<void> {
		if (await isImageThere(hash)) return;
		await request(`/api/gdrive/images/${hash}`, {
			method: 'POST',
			body: JSON.stringify(value)
		});
	}

	async getImage(hash: string): Promise<Base64Media | undefined> {
		const res = await request(`/api/gdrive/images/${hash}`, undefined, 404);
		if (!res.ok) return undefined;
		return await res.json();
	}
}
