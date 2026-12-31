import { spyOn } from 'bun:test';
import { type Mark, markOf } from '../src/lib/storage/versions';

type File = {
	name: string;
	kind: 'fuiz' | 'images';
	versionId: number;
	lastEdited: number;
	content: string;
};

const status = (code: number) => new Response(null, { status: code });

/**
 * What answers at `/api/gdrive`, with the files in memory. It goes by the same rules as the real
 * one, which is `server/backup`.
 */
export class FakeBackup {
	files: File[] = [];
	/** Every call to it, as `PUT fuiz/a` */
	calls: string[] = [];
	/** Called before each call is answered, to be slow, to fail, or to do something meanwhile */
	before: (method: string, path: string) => Promise<Response | undefined> = async () => undefined;
	/** Called after each call is answered, to lose the answer */
	after: (method: string, path: string) => Promise<void> = async () => {};

	install() {
		spyOn(globalThis, 'fetch').mockImplementation(((url: string, init?: RequestInit) =>
			this.call(url, init)) as never);
	}

	private async call(url: string, init?: RequestInit): Promise<Response> {
		const method = init?.method ?? 'GET';
		const { pathname, searchParams } = new URL(url, 'http://localhost');
		const path = pathname.replace('/api/gdrive/', '');
		this.calls.push(`${method} ${path}`);
		const instead = await this.before(method, path);
		if (instead) return instead;
		const [kind, name] = path.split('/') as [File['kind'], string | undefined];
		const response =
			name === undefined
				? this.list(kind)
				: this.answer(method, kind, name, init?.body as string, searchParams.get('replaces'));
		await this.after(method, path);
		return response;
	}

	private list(kind: File['kind']): Response {
		const files = this.files.filter((file) => file.kind === kind);
		return Response.json(
			files.map(({ name, versionId, lastEdited }) => ({ uniqueId: name, versionId, lastEdited }))
		);
	}

	private answer(
		method: string,
		kind: File['kind'],
		name: string,
		body: string,
		replaces: Mark | null
	): Response {
		const file = this.files.find((file) => file.name === name);
		if (method === 'POST') {
			if (file) return status(kind === 'images' ? 200 : 409);
			this.files.push({ name, kind, ...sent(kind, body) });
			return status(201);
		}
		if (!file) return status(404);
		if (method === 'HEAD') return status(200);
		if (method === 'GET') {
			return new Response(file.content, {
				headers: {
					'X-Version-Id': String(file.versionId),
					'X-Last-Edited': String(file.lastEdited)
				}
			});
		}
		if (replaces !== null && replaces !== markOf(file)) return status(412);
		if (method === 'PUT') Object.assign(file, sent(kind, body));
		else this.files.splice(this.files.indexOf(file), 1);
		return status(method === 'PUT' ? 200 : 204);
	}

	/** A quiz as it is in there now. */
	quiz(uniqueId: string) {
		const file = this.files.find(({ name }) => name === uniqueId);
		if (!file) return undefined;
		const { versionId, lastEdited, content } = file;
		return { versionId, lastEdited, config: JSON.parse(content) };
	}

	/** The titles of the quizzes in there. */
	titles(): string[] {
		return this.files
			.filter(({ kind }) => kind === 'fuiz')
			.map(({ content }) => JSON.parse(content).title)
			.sort();
	}
}

/** What becomes of what the website sends. */
function sent(
	kind: File['kind'],
	body: string
): Pick<File, 'versionId' | 'lastEdited' | 'content'> {
	if (kind === 'images') return { versionId: 0, lastEdited: 0, content: body };
	const { versionId = 0, lastEdited = 0, config } = JSON.parse(body);
	return { versionId, lastEdited, content: JSON.stringify(config) };
}
