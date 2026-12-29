/**
 * Publishing again after it stopped halfway goes to the same branch, where some of it may be
 * done already. GitLab refuses to do that part twice, which is fine.
 */

const saysAlreadyThere = (error: unknown) => /already exists/i.test(String(error));

/** Does a step, unless an earlier try got it done */
export async function unlessDone(step: () => Promise<unknown>): Promise<void> {
	try {
		await step();
	} catch (error) {
		if (!saysAlreadyThere(error)) throw error;
	}
}

/** The number of the merge request that is already open for the branch, if that is the problem */
export function openMergeRequest(error: unknown): number | undefined {
	const text = String(error);
	if (!/another open merge request already exists/i.test(text)) return undefined;
	const number = /!(\d+)/.exec(text)?.[1];
	return number === undefined ? undefined : Number(number);
}
