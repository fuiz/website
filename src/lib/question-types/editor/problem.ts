/** What is wrong with a question, and whether that is its own text rather than its answers */
export type Problem = { text: string; inTitle: boolean };

/** The context with what is wrong with the question being edited, as a function that says it. */
export const PROBLEM = Symbol('problem');
