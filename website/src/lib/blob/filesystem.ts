/**
 * Filesystem blob storage implementation
 */

import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { extensionToMimeType } from '$lib';
import { BaseBlobStorage, type BinaryObject } from './base';

export class FilesystemBlobStorage extends BaseBlobStorage {
	private dir: string;

	constructor(dir: string) {
		super();
		this.dir = dir;
	}

	private path(key: string): string {
		return join(this.dir, `${key}.json`);
	}

	/** Binary files keep their own name and extension, under a separate directory */
	private binaryPath(key: string): string {
		return join(this.dir, 'binary', key);
	}

	async get(key: string): Promise<string | null> {
		try {
			return await readFile(this.path(key), 'utf-8');
		} catch {
			return null;
		}
	}

	async put(key: string, value: string): Promise<void> {
		await mkdir(this.dir, { recursive: true });
		await writeFile(this.path(key), value, 'utf-8');
	}

	async delete(key: string): Promise<void> {
		try {
			await rm(this.path(key));
		} catch {
			// Ignore if file doesn't exist
		}
	}

	async getBinary(key: string): Promise<BinaryObject | null> {
		try {
			const body = new Uint8Array(await readFile(this.binaryPath(key)));
			const extension = key.split('.').pop() ?? '';
			return { body, contentType: extensionToMimeType(extension) ?? undefined };
		} catch {
			return null;
		}
	}

	async putBinary(key: string, value: Uint8Array): Promise<void> {
		const path = this.binaryPath(key);
		await mkdir(dirname(path), { recursive: true });
		await writeFile(path, value);
	}

	async listBinary(prefix: string): Promise<string[]> {
		const root = join(this.dir, 'binary');
		// Only read the directory the prefix points into, not every stored file
		const start = join(root, prefix.slice(0, prefix.lastIndexOf('/') + 1));
		try {
			const entries = await readdir(start, { recursive: true, withFileTypes: true });
			return entries
				.filter((entry) => entry.isFile())
				.map((entry) => relative(root, join(entry.parentPath, entry.name)).split('\\').join('/'))
				.filter((key) => key.startsWith(prefix));
		} catch {
			return [];
		}
	}

	async deleteBinary(key: string): Promise<void> {
		try {
			await rm(this.binaryPath(key));
		} catch {
			// Ignore if file doesn't exist
		}
	}
}
