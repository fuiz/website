import type { LintIssue } from '../../common/lint';

export { default as OptionsBar } from './OptionsBar.svelte';
export { default as SlideEditor } from './SlideEditor.svelte';
export { default as Thumbnail } from './Thumbnail.svelte';

/** Shown next to the setting at fault */
export const showsItself: LintIssue[] = [
	'empty_range',
	'correct_out_of_range',
	'correct_between_stops',
	'too_many_stops'
];
