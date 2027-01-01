import type { LintIssue } from '../../common/lint';

export { default as OptionsBar } from './OptionsBar.svelte';
export { default as SlideEditor } from './SlideEditor.svelte';
export { default as Thumbnail } from './Thumbnail.svelte';

/** Shown at the picture */
export const showsItself: LintIssue[] = ['no_media', 'no_target'];
