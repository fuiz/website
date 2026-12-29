import { type Cookies, error } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { InternalFuizMetadataStrings } from '$lib/storage';
import { markOf } from '$lib/storage/versions';
import { toSorted } from '$lib/util';

export interface OAuthTokens {
	access_token: string;
	refresh_token?: string;
	expires_in?: number;
	token_type?: string;
}

/** What Google knows this site by, unless it isn't set up to back up to Drive. */
export function options() {
	const clientId = env.AUTH_GOOGLE_ID;
	const clientSecret = env.AUTH_GOOGLE_SECRET;
	const redirectUri = env.AUTH_GOOGLE_REDIRECT_URI;
	return clientId && clientSecret && redirectUri
		? { clientId, clientSecret, redirectUri }
		: undefined;
}

function requiredOptions() {
	return options() ?? error(500, 'Google Drive OAuth not configured');
}

export const scope = 'https://www.googleapis.com/auth/drive.appdata' as const;

export function generateAuthUrl(state: string): string {
	const { clientId, redirectUri } = requiredOptions();
	const params = new URLSearchParams({
		client_id: clientId,
		redirect_uri: redirectUri,
		response_type: 'code',
		scope,
		access_type: 'offline',
		prompt: 'consent',
		state
	});
	return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** Where to go afterwards: only a page of this site, never another one's. */
export function ownPage(requested: string | null | undefined): string {
	const site = 'http://fuiz.invalid';
	if (!requested || !URL.canParse(requested, site)) return '/';
	const { origin, pathname, search } = new URL(requested, site);
	// Two slashes at the start, as `/.//` leaves behind, would name another site again
	return origin === site ? pathname.replace(/^\/+/, '/') + search : '/';
}

export async function exchangeCodeForTokens(code: string): Promise<OAuthTokens> {
	const { clientId, clientSecret, redirectUri } = requiredOptions();
	const response = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			grant_type: 'authorization_code',
			code,
			client_id: clientId,
			client_secret: clientSecret,
			redirect_uri: redirectUri
		})
	});
	if (!response.ok) throw new Error('Failed to exchange code for tokens');
	return await response.json();
}

export function getToken(cookies: Cookies): OAuthTokens {
	const credintials = cookies.get('google');
	if (!credintials) error(401, 'no google cookie');
	return JSON.parse(credintials);
}

/**
 * New tokens, or nothing when Google no longer lets them in. Throws when it only couldn't be
 * asked, as logging in again wouldn't help with that.
 */
export async function refreshToken(tokens: OAuthTokens): Promise<OAuthTokens | undefined> {
	if (!tokens.refresh_token) return undefined;
	const { clientId, clientSecret } = requiredOptions();
	const response = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			grant_type: 'refresh_token',
			refresh_token: tokens.refresh_token,
			client_id: clientId,
			client_secret: clientSecret
		})
	});
	if (response.status === 429 || response.status >= 500) {
		throw new Error(`Failed to refresh the tokens: ${response.status}`);
	}
	if (!response.ok) return undefined;
	const data = await response.json();
	if (!data.access_token) return undefined;
	return {
		...tokens,
		access_token: data.access_token,
		...(data.refresh_token && { refresh_token: data.refresh_token }),
		...(data.expires_in && { expires_in: data.expires_in })
	};
}

export type File = {
	id: string;
};

type ExportFileProperties = { [k: string]: string | number | ExportFileProperties };

type FileProperties = { [k: string]: string | FileProperties };

interface MediaData {
	type: string;
	data: string;
}

class Drive {
	constructor(
		private readonly tokens: OAuthTokens,
		private readonly cookies?: Cookies
	) {}

	private async apiFetch(
		path: string,
		{ upload, headers, ...init }: RequestInit & { upload?: boolean } = {}
	): Promise<Response> {
		const base = upload
			? 'https://www.googleapis.com/upload/drive/v3/files'
			: 'https://www.googleapis.com/drive/v3/files';
		const doFetch = (token: string) =>
			fetch(`${base}${path}`, {
				...init,
				headers: {
					...(headers as Record<string, string>),
					Authorization: `Bearer ${token}`
				}
			});

		const response = await doFetch(this.tokens.access_token);

		if (response.status === 401 && this.tokens.refresh_token) {
			const refreshed = await refreshToken(this.tokens);
			if (refreshed) {
				Object.assign(this.tokens, refreshed);
				if (this.cookies) {
					this.cookies.set('google', JSON.stringify(refreshed), {
						path: '/',
						httpOnly: true,
						secure: true,
						sameSite: 'lax',
						maxAge: 60 * 60 * 24 * 365
					});
				}
				return doFetch(refreshed.access_token);
			}
		}
		// Told apart from other failures, as trying again doesn't help until they log in again
		if (response.status === 401) error(401, 'no longer logged in to Google');

		return response;
	}

	async deleteFile(file: File) {
		const response = await this.apiFetch(`/${encodeURIComponent(file.id)}`, {
			method: 'DELETE'
		});

		if (!response.ok) {
			throw new Error(`Failed to delete file: ${response.status} ${response.statusText}`);
		}
	}

	async file<T extends FileProperties>(
		fields: Array<keyof T>,
		search: Record<string, string>
	): Promise<T[] | undefined> {
		const q = Object.keys(search)
			.map((k) => `${k} = '${search[k]}'`)
			.join(' and ');

		const params = new URLSearchParams({
			q,
			fields: `files(${fields.join(', ')})`,
			spaces: 'appDataFolder'
		});

		const response = await this.apiFetch(`?${params}`);

		if (!response.ok) {
			throw new Error(`Failed to list files: ${response.status} ${response.statusText}`);
		}

		const data = await response.json();
		return data.files as T[] | undefined;
	}

	/** The properties a file has right now, which a search can be behind on. */
	async properties<T extends FileProperties>(file: File): Promise<{ properties?: T } | undefined> {
		const response = await this.apiFetch(`/${encodeURIComponent(file.id)}?fields=properties`);

		if (response.status === 404) return undefined;
		if (!response.ok) {
			throw new Error(`Failed to look up file: ${response.status} ${response.statusText}`);
		}

		return await response.json();
	}

	async content(file: File): Promise<string> {
		const response = await this.apiFetch(`/${encodeURIComponent(file.id)}?alt=media`);

		if (!response.ok) {
			throw new Error(`Failed to read file: ${response.status} ${response.statusText}`);
		}

		return await response.text();
	}

	private buildMultipartBody(
		metadata: object,
		data: MediaData
	): { body: string; boundary: string } {
		const boundary = 'fuiz_boundary_' + crypto.randomUUID();
		const body = [
			`--${boundary}`,
			'Content-Type: application/json; charset=UTF-8',
			'',
			JSON.stringify(metadata),
			`--${boundary}`,
			`Content-Type: ${data.type}`,
			'',
			data.data,
			`--${boundary}--`
		].join('\r\n');
		return { body, boundary };
	}

	async update(file: File & ExportFileProperties, data: MediaData) {
		const { id, ...metadata } = file;
		const { body, boundary } = this.buildMultipartBody(metadata, data);

		const response = await this.apiFetch(`/${encodeURIComponent(id)}?uploadType=multipart`, {
			upload: true,
			method: 'PATCH',
			headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
			body
		});

		if (!response.ok) {
			throw new Error(`Failed to update file: ${response.status} ${response.statusText}`);
		}
	}

	async create(fileProperties: ExportFileProperties, data: MediaData) {
		const metadata = { ...fileProperties, parents: ['appDataFolder'] };
		const { body, boundary } = this.buildMultipartBody(metadata, data);

		const response = await this.apiFetch('?uploadType=multipart', {
			upload: true,
			method: 'POST',
			headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
			body
		});

		if (!response.ok) {
			throw new Error(`Failed to create file: ${response.status} ${response.statusText}`);
		}
	}

	async list<T extends FileProperties>(
		fields: Array<keyof T>,
		search: Record<string, string>,
		pageToken?: string
	): Promise<T[]> {
		const q = Object.keys(search)
			.map((k) => `${k} = '${search[k]}'`)
			.join(' and ');

		const params = new URLSearchParams({
			q,
			fields: `nextPageToken, files(${fields.join(', ')})`,
			spaces: 'appDataFolder',
			pageSize: '1000'
		});
		if (pageToken) params.set('pageToken', pageToken);

		const response = await this.apiFetch(`?${params}`);

		if (!response.ok) {
			throw new Error(`Failed to list files: ${response.status} ${response.statusText}`);
		}

		const data = await response.json();
		const files = (data.files || []) as Array<T>;

		return data.nextPageToken
			? files.concat(await this.list(fields, search, data.nextPageToken))
			: files;
	}
}

export function getDrive(cookies: Cookies) {
	return new Drive(getToken(cookies), cookies);
}

type Properties = InternalFuizMetadataStrings | undefined;

/**
 * The versions of the file called `name`, newest first. There can be more than one, as Drive lets
 * two tabs or devices each create it, and then the listing goes by the newest too.
 */
export async function getVersionsFromName(
	service: Drive,
	name: string
): Promise<{ id: string; properties: Properties }[]> {
	const files = await service.file<{ id: string; properties: InternalFuizMetadataStrings }>(
		['id', 'properties'],
		{ name }
	);
	const version = (file: { properties: Properties }) => Number(file.properties?.versionId ?? 0);
	return toSorted(files ?? [], (a, b) => version(b) - version(a));
}

export async function getFilesIdFromName(service: Drive, name: string): Promise<File[]> {
	return (await getVersionsFromName(service, name)).map(({ id }) => ({ id }));
}

const markOfProperties = (properties: Properties) =>
	markOf({
		versionId: Number(properties?.versionId ?? 0),
		lastEdited: Number(properties?.lastEdited ?? 0)
	});

/** Refuses when a file is no longer the version it is meant to be, as somebody else was first. */
export async function requireVersion(
	service: Drive,
	file: File,
	mark: string | null
): Promise<void> {
	// Not asked for by an older version of this site
	if (mark === null) return;
	const now = await service.properties<InternalFuizMetadataStrings>(file);
	if (!now) error(404, 'File not found');
	if (markOfProperties(now.properties) !== mark) error(412, 'Changed in the meantime');
}

/** What is in a file and the version that is, though it may be replaced while it is read. */
export async function readVersion(
	service: Drive,
	file: File & { properties: Properties }
): Promise<{ content: string; properties: Properties }> {
	let { properties } = file;
	for (let attempt = 0; attempt < 4; attempt++) {
		const content = await service.content(file);
		const now = await service.properties<InternalFuizMetadataStrings>(file);
		if (!now) error(404, 'File not found');
		if (markOfProperties(now.properties) === markOfProperties(properties)) {
			return { content, properties };
		}
		properties = now.properties;
	}
	error(503, 'Kept changing while it was read');
}

/**
 * Everything lives in one flat appDataFolder, so mimeType is the only type discriminator.
 * Reports must never reuse `application/json` or they would show up in `getCreations` and
 * be reconciled as quizzes.
 */
export const CREATION_MIME_TYPE = 'application/json';
export const REPORT_MIME_TYPE = 'application/vnd.fuiz.report+json';

export async function getCreations(
	service: Drive
): Promise<{ name: string; properties: InternalFuizMetadataStrings }[]> {
	return await service.list<{
		name: string;
		properties: InternalFuizMetadataStrings;
	}>(['name', 'properties'], { mimeType: CREATION_MIME_TYPE });
}

export async function getReports(
	service: Drive
): Promise<{ name: string; properties: InternalFuizMetadataStrings }[]> {
	return await service.list<{
		name: string;
		properties: InternalFuizMetadataStrings;
	}>(['name', 'properties'], { mimeType: REPORT_MIME_TYPE });
}
