/**
 * Cloudflare D1 database implementation
 */

import type { D1Database } from '@cloudflare/workers-types';
import type { Statement } from './search';
import { SqlDatabase } from './sql';

export class D1DatabaseAdapter extends SqlDatabase {
	private db: D1Database;

	constructor(db: D1Database) {
		super();
		this.db = db;
	}

	private prepare({ sql, params }: Statement) {
		return this.db.prepare(sql).bind(...params);
	}

	protected async all<T>(statement: Statement): Promise<T[]> {
		return (await this.prepare(statement).all<T>()).results;
	}

	protected async first<T>(statement: Statement): Promise<T | null> {
		return (await this.prepare(statement).first<T>()) ?? null;
	}

	protected async run(statement: Statement): Promise<void> {
		await this.prepare(statement).run();
	}

	protected async batch(statements: Statement[]): Promise<void> {
		await this.db.batch(statements.map((s) => this.prepare(s)));
	}
}
