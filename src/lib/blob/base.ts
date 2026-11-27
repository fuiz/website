/**
 * Base blob storage abstract class
 * Stores JSON blobs and binary files (such as library images) by key
 */

export type BinaryObject = {
	body: ReadableStream | Uint8Array;
	contentType: string | undefined;
};

export abstract class BaseBlobStorage {
	abstract get(key: string): Promise<string | null>;
	abstract put(key: string, value: string): Promise<void>;
	abstract delete(key: string): Promise<void>;

	abstract getBinary(key: string): Promise<BinaryObject | null>;
	abstract putBinary(key: string, value: Uint8Array, contentType: string): Promise<void>;
	/** Keys of the binary files whose key starts with `prefix` */
	abstract listBinary(prefix: string): Promise<string[]>;
	abstract deleteBinary(key: string): Promise<void>;
}
