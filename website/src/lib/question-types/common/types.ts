import type { Outcome, SlideView, Task } from '$lib/client';
import type { GenericIdlessSlide, GenericSlide, Media, QuestionType } from '$lib/types';

/** The body in a slide of one type, out of all that a slide can be */
type BodyIn<S, T extends QuestionType> = S extends Record<T, infer Body> ? Body : never;

/** What is in a question of one type, such as `Body<'Slider'>` */
export type Body<T extends QuestionType, M = Media | undefined> = BodyIn<GenericSlide<M>, T>;

/** The same as it is stored and sent, when its answers have no ids */
export type IdlessBody<T extends QuestionType, M = Media | undefined> = BodyIn<
	GenericIdlessSlide<M>,
	T
>;

/** What players are to do while a question is open, such as `TaskOf<'Slider'>` */
export type TaskOf<K extends Task['kind']> = Extract<Task, { kind: K }>;

/** How a question went, such as `OutcomeOf<'Slider'>` */
export type OutcomeOf<K extends Outcome['kind']> = Extract<Outcome, { kind: K }>;

export type OpenSlide = Extract<SlideView, { phase: 'Open' }>;
export type ResultsSlide = Extract<SlideView, { phase: 'Results' }>;
