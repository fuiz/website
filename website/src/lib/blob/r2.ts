/**
 * Cloudflare R2 blob storage implementation
 */

import type { R2Bucket } from '@cloudflare/workers-types';
import { BaseBlobStorage, type BinaryObject } from './base';

export class R2BlobStorage extends BaseBlobStorage {
	private bucket: R2Bucket;

	constructor(bucket: R2Bucket) {
		super();
		this.bucket = bucket;
	}

	async get(key: string): Promise<string | null> {
		const object = await this.bucket.get(key);
		if (!object) return null;
		return await object.text();
	}

	async put(key: string, value: string): Promise<void> {
		await this.bucket.put(key, value);
	}

	async delete(key: string): Promise<void> {
		await this.bucket.delete(key);
	}

	async getBinary(key: string): Promise<BinaryObject | null> {
		const object = await this.bucket.get(key);
		if (!object) return null;
		return {
			body: object.body as unknown as ReadableStream,
			contentType: object.httpMetadata?.contentType
		};
	}

	async putBinary(key: string, value: Uint8Array, contentType: string): Promise<void> {
		await this.bucket.put(key, value, { httpMetadata: { contentType } });
	}

	async listBinary(prefix: string): Promise<string[]> {
		const keys: string[] = [];
		let cursor: string | undefined;
		do {
			const page = await this.bucket.list({ prefix, cursor });
			keys.push(...page.objects.map((object) => object.key));
			cursor = page.truncated ? page.cursor : undefined;
		} while (cursor);
		return keys;
	}

	async deleteBinary(key: string): Promise<void> {
		await this.bucket.delete(key);
	}
}
