// Apart from the rest of what is done with a quiz, such as files and starting games: a phone
// joining a game needs none of that. For the same reason these are not in `slide.ts` with the
// rest of what is known about each type.
import type { Body, IdlessBody } from '$lib/question-types/common/types';
import {
	type GenericFuizConfig,
	type GenericIdlessFuizConfig,
	type GenericIdlessSlide,
	type GenericSlide,
	getQuestionType,
	type QuestionType
} from '$lib/types';

/** Gives each answer of a question an id, or takes the ids away again. */
type Ids<T extends QuestionType> = {
	add: <M>(slide: IdlessBody<T, M>) => Body<T, M>;
	remove: <M>(slide: Body<T, M>) => IdlessBody<T, M>;
};

const textIds = {
	add: (texts: string[]) => texts.map((text, id) => ({ text, id })),
	remove: (answers: { text: string }[]) => answers.map(({ text }) => text)
};

/** How each type does that, or null where no answers are written down. */
const answerIds: { [T in QuestionType]: Ids<T> | null } = {
	MultipleChoice: {
		add: (slide) => ({
			...slide,
			answers: slide.answers.map(({ content, correct }, id) => ({ content, correct, id }))
		}),
		remove: (slide) => ({
			...slide,
			answers: slide.answers.map(({ content, correct }) => ({ content, correct }))
		})
	},
	Poll: {
		add: (slide) => ({ ...slide, answers: slide.answers.map((content, id) => ({ content, id })) }),
		remove: (slide) => ({ ...slide, answers: slide.answers.map(({ content }) => content) })
	},
	TypeAnswer: {
		add: (slide) => ({ ...slide, answers: textIds.add(slide.answers) }),
		remove: (slide) => ({ ...slide, answers: textIds.remove(slide.answers) })
	},
	Order: {
		// Its labels may be `null` here. See `addIds`
		add: <M>(slide: IdlessBody<'Order', M>) =>
			({ ...slide, answers: textIds.add(slide.answers) }) as Body<'Order', M>,
		remove: (slide) => ({ ...slide, answers: textIds.remove(slide.answers) })
	},
	Slider: null,
	Scale: null,
	Pin: null,
	FreeText: null,
	Brainstorm: null,
	InfoSlide: null
};

// Each fits the body it is looked up by, but as TypeScript can't see that, it takes `any`.
const idsOf = (type: QuestionType) => answerIds[type] as Ids<any> | null;

export function removeIds<T>(config: GenericFuizConfig<T>): GenericIdlessFuizConfig<T> {
	return {
		title: config.title,
		slides: config.slides.map((slide) => {
			const type = getQuestionType(slide);
			const body = (slide as unknown as Record<QuestionType, any>)[type];
			// Only the body, as the slide has an id too
			return { [type]: idsOf(type)?.remove(body) ?? body } as GenericIdlessSlide<T>;
		})
	};
}

/**
 * A game sends its quiz back with `null` for a picture or a label there isn't. Whatever shows a
 * quiz takes that for nothing there, so the type leaves it out.
 */
export function addIds<T>(config: GenericIdlessFuizConfig<T | null>): GenericFuizConfig<T> {
	return {
		title: config.title,
		slides: config.slides.map((slide, id) => {
			const type = getQuestionType(slide);
			const body = (slide as Record<QuestionType, any>)[type];
			return { [type]: idsOf(type)?.add(body) ?? body, id } as GenericSlide<T>;
		})
	};
}
