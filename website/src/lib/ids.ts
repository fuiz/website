// Apart from clientOnly.ts, which brings the code for files and starting games along: a phone
// joining a game needs none of that.
import {
	type GenericFuizConfig,
	type GenericIdlessFuizConfig,
	type GenericIdlessSlide,
	type GenericSlide,
	getQuestionType,
	type QuestionType
} from './types';

/**
 * Rebuilds a slide from just its body, dropping the editor-only ids that hang
 * off the slide and its answers. Used for the slide types whose answers carry
 * no ids of their own.
 */
function bodyOnly<T>(slide: GenericIdlessSlide<T> | GenericSlide<T>): GenericIdlessSlide<T> {
	const kind = getQuestionType(slide);
	return { [kind]: (slide as Record<QuestionType, unknown>)[kind] } as GenericIdlessSlide<T>;
}

export function removeIds<T>(config: GenericFuizConfig<T>): GenericIdlessFuizConfig<T> {
	return {
		title: config.title,
		slides: config.slides.map((slide) => {
			switch (true) {
				case 'MultipleChoice' in slide:
					return {
						MultipleChoice: {
							...slide.MultipleChoice,
							answers: slide.MultipleChoice.answers.map(({ content, correct }) => ({
								content,
								correct
							}))
						}
					};
				case 'Poll' in slide:
					return {
						Poll: {
							...slide.Poll,
							answers: slide.Poll.answers.map(({ content }) => content)
						}
					};
				case 'TypeAnswer' in slide:
					return {
						TypeAnswer: {
							...slide.TypeAnswer,
							answers: slide.TypeAnswer.answers.map(({ text }) => text)
						}
					};
				case 'Order' in slide:
					return {
						Order: {
							...slide.Order,
							answers: slide.Order.answers.map(({ text }) => text)
						}
					};
				default:
					// Slider, scale, pin, free text, brainstorm and info slides
					// have no id-bearing answers to strip.
					return bodyOnly(slide);
			}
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
			switch (true) {
				case 'MultipleChoice' in slide:
					return {
						MultipleChoice: {
							...slide.MultipleChoice,
							answers: slide.MultipleChoice.answers.map(({ content, correct }, id) => ({
								content,
								correct,
								id
							}))
						},
						id
					};
				case 'Poll' in slide:
					return {
						Poll: {
							...slide.Poll,
							answers: slide.Poll.answers.map((content, id) => ({ content, id }))
						},
						id
					};
				case 'TypeAnswer' in slide:
					return {
						TypeAnswer: {
							...slide.TypeAnswer,
							answers: slide.TypeAnswer.answers.map((text, id) => ({
								text,
								id
							}))
						},
						id
					};
				case 'Order' in slide:
					return {
						Order: {
							...slide.Order,
							answers: slide.Order.answers.map((text, id) => ({
								text,
								id
							}))
						},
						id
					};
				default:
					return { ...bodyOnly(slide), id };
			}
		}) as GenericSlide<T>[]
	};
}
