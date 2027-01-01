import type { Component } from 'svelte';
import { getQuestionType, type QuestionType, type Slide } from '$lib/types';
import * as brainstorm from './brainstorm/editor';
import type { LintIssue } from './common/lint';
import type { Body } from './common/types';
import * as freeText from './free-text/editor';
import * as infoSlide from './info-slide/editor';
import * as multipleChoice from './multiple-choice/editor';
import * as order from './order/editor';
import * as pin from './pin/editor';
import * as poll from './poll/editor';
import * as scale from './scale/editor';
import * as slider from './slider/editor';
import * as typeAnswer from './type-answer/editor';

/** What the editor needs of a type, from the `editor` folder of each */
type Editor<T extends QuestionType> = {
	/** Where the question is written */
	SlideEditor: Component<{ slide: Body<T> }, object, 'slide'>;
	/** Its settings, beside that */
	OptionsBar: Component<{ activeSlide: Body<T> }, object, 'activeSlide'>;
	/** The question in the list of all of them */
	Thumbnail: Component<{ slide: Body<T> }>;
	/** The problems its `SlideEditor` points out by itself, if any */
	showsItself?: LintIssue[];
};

const editors: { [T in QuestionType]: Editor<T> } = {
	MultipleChoice: multipleChoice,
	TypeAnswer: typeAnswer,
	Slider: slider,
	Pin: pin,
	Order: order,
	Poll: poll,
	Scale: scale,
	FreeText: freeText,
	Brainstorm: brainstorm,
	InfoSlide: infoSlide
};

/**
 * What edits a slide. It fits what is in that slide, but as TypeScript can't see that, it takes
 * `any`.
 */
export const editorOf = (slide: Slide) => editors[getQuestionType(slide)] as Editor<any>;
