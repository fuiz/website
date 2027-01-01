import type { Snippet } from 'svelte';
import type { Answer, Outcome, Task } from '$lib/client';
import type { OpenSlide, OutcomeOf, ResultsSlide, TaskOf } from '../types';

/** What every screen about a question gets */
type QuestionProps = {
	name: string;
	/** The player's points so far */
	score: number;
	questionText: string;
	media: OpenSlide['asked']['media'];
};

/** What the screen to answer on gets, such as `AnswersProps<'Slider'>` */
export type AnswersProps<K extends Task['kind']> = QuestionProps & {
	task: TaskOf<K>;
	/** Whether the answers may be read on phones before the results */
	showAnswers: boolean;
	onanswer: (answer: Answer) => void;
};

/** What the screen with the player's result gets */
export type ResultProps<K extends Outcome['kind']> = QuestionProps & {
	outcome: OutcomeOf<K>;
	/** How the answer did, if there was one before time ran out */
	verdict: ResultsSlide['verdict'];
	/** Why the right answer is right, if the host wrote it down */
	explanation: ResultsSlide['explanation'];
	/** What the player answered */
	ownAnswer: Snippet;
};

/** What shows the player's own answer gets, both while the question is open and in its results */
export type OwnAnswerProps<K extends Task['kind'] | Outcome['kind']> = {
	slide:
		| (Omit<OpenSlide, 'task'> & { task: Extract<Task, { kind: K }> })
		| (Omit<ResultsSlide, 'outcome'> & { outcome: Extract<Outcome, { kind: K }> });
	/** Whether the answers may be read on phones before the results */
	showAnswers: boolean;
};
