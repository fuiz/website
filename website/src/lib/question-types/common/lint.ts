export type LintIssue =
	| 'no_answers'
	| 'no_correct'
	| 'empty_answer'
	| 'duplicate_answers'
	| 'no_media'
	| 'no_target'
	| 'correct_out_of_range'
	| 'correct_between_stops'
	| 'too_many_stops'
	| 'empty_range'
	| 'empty_slide'
	| 'no_entries'
	| 'text_too_long';

export function hasDuplicates(values: string[]): boolean {
	return new Set(values.map((value) => value.trim())).size !== values.length;
}

/** What can be wrong with answers that are only words */
export function lintTexts(answers: { text: string }[]): LintIssue | undefined {
	if (answers.length === 0) return 'no_answers';
	if (answers.some(({ text }) => !text.trim())) return 'empty_answer';
	if (hasDuplicates(answers.map(({ text }) => text))) return 'duplicate_answers';
	return undefined;
}
