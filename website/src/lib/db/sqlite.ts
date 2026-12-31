/**
 * SQLite database implementation using bun:sqlite
 */

import { Database } from 'bun:sqlite';
import type { Statement } from './search';
import { SqlDatabase } from './sql';

export class SQLiteDatabase extends SqlDatabase {
	private db: Database;

	constructor(path: string) {
		super();
		this.db = new Database(path);
		this.db.exec('PRAGMA journal_mode = WAL');
	}

	protected async all<T>({ sql, params }: Statement): Promise<T[]> {
		return this.db.prepare(sql).all(...params) as T[];
	}

	protected async first<T>({ sql, params }: Statement): Promise<T | null> {
		return (this.db.prepare(sql).get(...params) as T) ?? null;
	}

	protected async run({ sql, params }: Statement): Promise<void> {
		this.db.prepare(sql).run(...params);
	}

	protected async batch(statements: Statement[]): Promise<void> {
		this.db.transaction(() => {
			for (const { sql, params } of statements) this.db.prepare(sql).run(...params);
		})();
	}
}
