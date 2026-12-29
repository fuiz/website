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
import { creationEntity, reconcile, reportEntity } from '../utils';

/** Google refuses some of what comes all at once, as deleting a hundred quizzes would. */
const turn = inTurns(6);

/**
 * Asks the server for something, and throws unless it went well, so that nothing counts as
 * backed up that isn't. `fine` is a status that is as good as success: already deleted,
 * already there, or not there to be read.
 */
async function request(url: string, init?: RequestInit, fine?: number): Promise<Response> {
	const response = await turn(() => fetch(url, init));
	if (response.status === 401) throw new BackupSignedOut('Google Drive: logged out');
	if (!response.ok && response.status !== fine) {
		throw new Error(`Google Drive: ${init?.method ?? 'GET'} ${url} gave ${response.status}`);
	}
	return response;
}

async function isImageThere(hash: string): Promise<boolean> {
	const response = await turn(() => bring(`/api/gdrive/images/${hash}`, { method: 'HEAD' }));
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
			const response = await fetch('/api/gdrive/status');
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

	// Instance method - logout
	logout(returnUrl?: string): void {
		const url = returnUrl ?? window.location.pathname;
		window.location.href = `/api/gdrive/logout?return=${encodeURIComponent(url)}`;
	}

	async sync(
		localDatabase: LocalDatabase,
		existing: [CreationId, InternalFuizMetadata][]
	): Promise<void> {
		const res = await request(`/api/gdrive/fuiz`);

		await reconcile(
			this,
			localDatabase,
			await res.json(),
			async (hash) => {
				return await isImageThere(hash);
			},
			existing,
			creationEntity
		);
	}

	async syncReports(
		localDatabase: LocalDatabase,
		existing: [ReportId, InternalFuizMetadata][]
	): Promise<void> {
		const res = await request(`/api/gdrive/reports`);

		await reconcile(
			this,
			localDatabase,
			await res.json(),
			// Reports reference no media, so nothing is ever probed.
			async () => true,
			existing,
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
