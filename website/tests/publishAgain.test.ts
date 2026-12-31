import { describe, expect, it } from 'bun:test';
import { afterDeclining } from '../src/routes/api/git/declined';
import { openMergeRequest, unlessDone } from '../src/routes/api/library/publish-stream/again';

const refusal = (text: string) => async () => {
	throw new Error(`GitLab API error: 400 Bad Request - ${text}`);
};

describe('publishing again', () => {
	it('goes on past what an earlier try got done, and nothing else', async () => {
		await unlessDone(refusal('{"message":"Branch already exists"}'));
		await unlessDone(refusal('{"message":"A file with this name already exists"}'));
		expect(unlessDone(refusal('{"message":"Invalid reference name"}'))).rejects.toThrow('Invalid');
	});

	it('finds the merge request that is open already', () => {
		const conflict = new Error(
			'GitLab API error: 409 Conflict - {"message":["Another open merge request already exists for this source branch: !42"]}'
		);
		expect(openMergeRequest(conflict)).toBe(42);
		expect(openMergeRequest(new Error('GitLab API error: 500 - see !42'))).toBeUndefined();
	});
});

describe('afterDeclining', () => {
	it('goes back to the quiz rather than to signing in again', () => {
		expect(afterDeclining('/publish?id=7')).toBe('/quiz/7/edit');
		expect(afterDeclining('/pt-br/publish?id=7')).toBe('/pt-br/quiz/7/edit');
		expect(afterDeclining('/de/publish')).toBe('/de/create');
		expect(afterDeclining('/library')).toBe('/library');
	});
});
