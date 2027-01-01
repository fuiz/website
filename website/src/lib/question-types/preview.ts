import type { Component } from 'svelte';
import { getQuestionType, type IdlessSlide, type QuestionType } from '$lib/types';
import Brainstorm from './brainstorm/Preview.svelte';
import type { IdlessBody } from './common/types';
import FreeText from './free-text/Preview.svelte';
import InfoSlide from './info-slide/Preview.svelte';
import MultipleChoice from './multiple-choice/Preview.svelte';
import Order from './order/Preview.svelte';
import Pin from './pin/Preview.svelte';
import Poll from './poll/Preview.svelte';
import Scale from './scale/Preview.svelte';
import Slider from './slider/Preview.svelte';
import TypeAnswer from './type-answer/Preview.svelte';

type Props<T extends QuestionType> = {
	slide: IdlessBody<T>;
	/** Whether to reveal the answer key. Opinion and info slides have none. */
	showAnswers: boolean;
};

/** What the library shows of the answers of each type */
const previews: { [T in QuestionType]: Component<Props<T>> } = {
	MultipleChoice,
	TypeAnswer,
	Slider,
	Pin,
	Order,
	Poll,
	Scale,
	FreeText,
	Brainstorm,
	InfoSlide
};

/** It fits what is in the slide, but as TypeScript can't see that, it takes `any`. */
export const previewOf = (slide: IdlessSlide) =>
	previews[getQuestionType(slide)] as Component<Props<any>>;
