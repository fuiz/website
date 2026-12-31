import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import type { IdlessFullFuizConfig } from '$lib/types';

/** The question written on the main page: always four places for answers, some left empty. */
export type FirstQuestion = { title: string; answers: string[] };

/** Fewer than this is no choice. */
const MIN_ANSWERS = 2;

/** What is there to begin with, with a place left for one more answer. */
export const exampleQuestion = (): FirstQuestion => ({
	title: m.example_question(),
	answers: [m.example_koala(), m.example_cat(), m.example_sloth(), '']
});

export const isExample = (question: FirstQuestion, example: FirstQuestion): boolean =>
	question.title === example.title &&
	question.answers.every((answer, i) => answer === example.answers[i]);

/**
 * The question with a new title. One written in place of the example's, rather than a small
 * change to it, takes the example's answers away: they answer something else.
 */
export function withTitle(
	question: FirstQuestion,
	title: string,
	example: FirstQuestion
): FirstQuestion {
	const start = [...example.title].slice(0, 3).join('');
	const replaced = question.title.startsWith(start) && !title.startsWith(start);
	return {
		title,
		answers: replaced
			? question.answers.map((answer, i) => (answer === example.answers[i] ? '' : answer))
			: question.answers
	};
}

/** The quiz that starts with it, for the editor to go on from. */
export function quizFrom(question: FirstQuestion): IdlessFullFuizConfig {
	const written = question.answers.filter((answer) => answer.trim());
	while (written.length < MIN_ANSWERS) written.push('');
	const { introduceQuestion, defaultTimeLimit, pointsAwarded } = limits.fuiz.multipleChoice;
	return {
		title: m.untitled(),
		slides: [
			{
				MultipleChoice: {
					title: question.title,
					media: undefined,
					introduce_question: introduceQuestion,
					time_limit: defaultTimeLimit,
					points_awarded: pointsAwarded,
					answers: written.map((Text) => ({ content: { Text }, correct: false }))
				}
			}
		]
	};
}
