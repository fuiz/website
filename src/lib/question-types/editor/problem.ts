import { createOptionalContext } from '$lib/context';

/** What is wrong with a question, and whether that is its own text rather than its answers */
export type Problem = { text: string; inTitle: boolean };

/** What is wrong with the question being edited, as a function that says it. */
export const [getProblem, setProblem] = createOptionalContext<() => Problem | undefined>();
