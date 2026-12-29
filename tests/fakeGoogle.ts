import { spyOn } from 'bun:test';
import * as quizzes from '../src/routes/api/gdrive/fuiz/+server';
import * as quiz from '../src/routes/api/gdrive/fuiz/[uuid]/+server';
import * as image from '../src/routes/api/gdrive/images/[hash]/+server';

type File = {
	id: string;
	name: string;
	mimeType: string;
	properties?: Record<string, string>;
	content: string;
};

type Handler = (event: unknown) => Promise<Response>;

/** The metadata and the content of an upload, which come in one body. */
function parts(body: string): [Partial<File>, string] {
	const boundary = body.slice(0, body.indexOf('\r\n'));
	const [, metadata, content] = body
		.split(boundary)
		.map((part) => part.slice(part.indexOf('\r\n\r\n') + 4, -2));
	return [JSON.parse(metadata), content];
}

/** Google Drive, kept in memory, with the site's own API in front of it as it really is. */
export class FakeGoogle {
	files: File[] = [];
	/** Every call to the site's API, as `PUT fuiz/a` */
	calls: string[] = [];
	/** Called before each call is answered, to be slow, to fail, or to do something meanwhile */
	before: (method: string, path: string) => Promise<Response | undefined> = async () => undefined;
	/** Called after each call is answered, to lose the answer */
	after: (method: string, path: string) => Promise<void> = async () => {};
	/** What a search finds, to be behind on what was just stored */
	found = (key: 'name' | 'mimeType', value: string): File[] =>
		this.files.filter((file) => file[key] === value);
	private nextId = 0;

	install() {
		spyOn(globalThis, 'fetch').mockImplementation(((url: string, init?: RequestInit) =>
			url.startsWith('/api/gdrive/') ? this.site(url, init) : this.google(url, init)) as never);
	}

	private async site(url: string, init?: RequestInit): Promise<Response> {
		const method = init?.method ?? 'GET';
		const { pathname } = new URL(url, 'http://localhost');
		const path = pathname.replace('/api/gdrive/', '');
		this.calls.push(`${method} ${path}`);
		const instead = await this.before(method, path);
		if (instead) return instead;
		const [kind, id] = path.split('/');
		const route = id === undefined ? quizzes : kind === 'images' ? image : quiz;
		const handler = (route as unknown as Record<string, Handler>)[method];
		let response: Response;
		try {
			response = await handler({
				params: { uuid: id, hash: id },
				url: new URL(url, 'http://localhost'),
				request: new Request('http://localhost', { method, body: init?.body as string }),
				cookies: { get: () => JSON.stringify({ access_token: 'x' }) }
			});
		} catch (error) {
			const { status } = error as { status?: number };
			if (status === undefined) throw error;
			response = new Response(null, { status });
		}
		await this.after(method, path);
		return response;
	}

	private async google(url: string, init?: RequestInit): Promise<Response> {
		const method = init?.method ?? 'GET';
		const { pathname, searchParams } = new URL(url);
		const id = pathname.split('/files/')[1];
		if (id === undefined && method === 'GET') {
			const [, key, value] = /(\w+) = '(.*)'/.exec(searchParams.get('q') ?? '') ?? [];
			return Response.json({ files: this.found(key as 'name', value) });
		}
		if (id === undefined) {
			const [metadata, content] = parts(init?.body as string);
			this.files.push({ id: `f${this.nextId++}`, ...metadata, content } as File);
			return Response.json({});
		}
		const file = this.files.find((f) => f.id === id);
		if (!file) return new Response(null, { status: 404 });
		if (method === 'DELETE') this.files.splice(this.files.indexOf(file), 1);
		if (method === 'GET' && searchParams.get('alt') !== 'media') {
			return Response.json({ properties: file.properties });
		}
		if (method === 'GET') return new Response(file.content);
		if (method === 'PATCH') {
			const [metadata, content] = parts(init?.body as string);
			// Drive adds to the properties a file has
			const properties = { ...file.properties, ...metadata.properties };
			Object.assign(file, metadata, { properties, content });
		}
		return method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({});
	}

	/** A quiz as it is in there now. */
	quiz(uniqueId: string) {
		const file = this.files.find((f) => f.name === uniqueId);
		if (!file) return undefined;
		return {
			versionId: Number(file.properties?.versionId),
			lastEdited: Number(file.properties?.lastEdited),
			config: JSON.parse(file.content)
		};
	}

	/** The titles of the quizzes in there. */
	titles(): string[] {
		return this.files
			.filter((f) => f.mimeType === 'application/json')
			.map((f) => JSON.parse(f.content).title)
			.sort();
	}
}
