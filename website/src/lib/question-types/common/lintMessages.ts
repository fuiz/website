import { formatNumber } from '$lib/language/numbers';
import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import type { GenericFuizConfig } from '$lib/types';
import { lintProblems, slideTypeLabel } from '../slides';
import type { LintIssue } from './lint';

export function lintIssueMessage(issue: LintIssue | undefined): string | undefined {
	if (issue === undefined) return undefined;
	switch (issue) {
		case 'no_answers':
			return m.no_answers();
		case 'no_correct':
			return m.no_correct();
		case 'empty_answer':
			return m.empty_answer();
		case 'duplicate_answers':
			return m.duplicate_answers();
		case 'no_media':
			return m.no_media();
		case 'no_target':
			return m.no_target();
		case 'correct_out_of_range':
			return m.correct_out_of_range();
		case 'correct_between_stops':
			return m.correct_between_stops();
		case 'too_many_stops':
			return m.too_many_stops({
				count: formatNumber(limits.fuiz.slider.maxSteps)
			});
		case 'empty_range':
			return m.empty_range();
		case 'empty_slide':
			return m.empty_slide();
		case 'no_entries':
			return m.no_entries();
		case 'text_too_long':
			return m.text_too_long();
	}
}

/**
 * What is wrong with a fuiz, one line per slide naming its number and type, for places that
 * see the whole fuiz at once, and where (from 0)
 */
export function describeProblems<T>(
	config: GenericFuizConfig<T>
): { message: string; slide?: number }[] {
	if (config.slides.length === 0) return [{ message: m.no_slides() }];
	return lintProblems(config).map(({ issue, slide }) => ({
		message: m.lint_on_slide({
			number: slide + 1,
			type: slideTypeLabel(config.slides[slide]),
			problem: problemDescription(issue)
		}),
		slide
	}));
}

/** Only the lines; undefined when nothing is wrong */
export function lintProblemMessages<T>(config: GenericFuizConfig<T>): string[] | undefined {
	const problems = describeProblems(config);
	return problems.length === 0 ? undefined : problems.map(({ message }) => message);
}

/** The slide to fix (from 0) when exactly one slide has a problem */
export function onlyProblemSlide<T>(config: GenericFuizConfig<T>): number | undefined {
	const problems = lintProblems(config);
	return problems.length === 1 ? problems[0].slide : undefined;
}

/** The issue as a statement of what is wrong, rather than an instruction */
function problemDescription(issue: LintIssue): string {
	switch (issue) {
		case 'no_answers':
			return m.lint_no_answers();
		case 'no_correct':
			return m.lint_no_correct();
		case 'empty_answer':
			return m.lint_empty_answer();
		case 'duplicate_answers':
			return m.lint_duplicate_answers();
		case 'no_media':
			return m.lint_no_media();
		case 'no_target':
			return m.lint_no_target();
		case 'correct_out_of_range':
			return m.lint_out_of_range();
		case 'correct_between_stops':
			return m.lint_between_stops();
		case 'too_many_stops':
			return m.lint_too_many_stops();
		case 'empty_range':
			return m.lint_empty_range();
		case 'empty_slide':
			return m.lint_empty_slide();
		case 'no_entries':
			return m.lint_no_entries();
		case 'text_too_long':
			return m.text_too_long();
	}
}
