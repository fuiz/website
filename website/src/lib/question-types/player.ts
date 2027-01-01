import type { Component } from 'svelte';
import type { Outcome, Task } from '$lib/client';
import { getQuestionType, type QuestionType, type Slide } from '$lib/types';
import * as brainstorm from './brainstorm/player';
import type { AnswersProps, OwnAnswerProps, ResultProps } from './common/player/types';
import type { Body, OpenSlide, ResultsSlide } from './common/types';
import * as freeText from './free-text/player';
import * as infoSlide from './info-slide/player';
import * as multipleChoice from './multiple-choice/player';
import * as order from './order/player';
import * as pin from './pin/player';
import * as poll from './poll/player';
import * as scale from './scale/player';
import * as slider from './slider/player';
import * as typeAnswer from './type-answer/player';

/** While a question is open */
type Open = {
	[K in Task['kind']]: {
		/** What it is answered with */
		Answers: Component<AnswersProps<K>>;
		/** What the player answered */
		OwnAnswer: Component<OwnAnswerProps<K>>;
	};
};

/** Once it is over */
type Results = {
	[K in Outcome['kind']]: {
		/** How the player did, or only that they answered where nothing is right */
		Result: Component<ResultProps<K>>;
		OwnAnswer: Component<OwnAnswerProps<K>>;
	};
};

/** At the end of the game */
type Recap = {
	/** What would have been right */
	[T in QuestionType]: { CorrectAnswers: Component<{ slide: Body<T> }> };
};

/** What a player's phone shows for each type, from the `player` folder of each */
const playerScreens: Open & Results & Recap = {
	MultipleChoice: multipleChoice,
	TypeAnswer: typeAnswer,
	Slider: slider,
	Pin: pin,
	Order: order,
	Poll: poll,
	Scale: scale,
	FreeText: freeText,
	Brainstorm: brainstorm,
	InfoSlide: infoSlide,
	// A brainstorm is open twice: first for ideas, then for votes
	Ideas: { Answers: brainstorm.Ideas, OwnAnswer: brainstorm.OwnAnswer },
	Votes: { Answers: brainstorm.Voting, OwnAnswer: brainstorm.OwnAnswer }
};

// Each fits what it is looked up by, but as TypeScript can't see that, it takes `any`.

export const answersScreen = (task: Task) =>
	playerScreens[task.kind].Answers as Component<AnswersProps<any>>;

export const resultScreen = (outcome: Outcome) =>
	playerScreens[outcome.kind].Result as Component<ResultProps<any>>;

export const ownAnswerIn = (slide: OpenSlide | ResultsSlide) =>
	playerScreens[slide.phase === 'Open' ? slide.task.kind : slide.outcome.kind]
		.OwnAnswer as Component<OwnAnswerProps<any>>;

export const correctAnswersOf = (slide: Slide) =>
	playerScreens[getQuestionType(slide)].CorrectAnswers as Component<{ slide: any }>;
