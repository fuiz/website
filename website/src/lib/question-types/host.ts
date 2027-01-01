import type { Component } from 'svelte';
import type { Outcome, Task } from '$lib/client';
import * as brainstorm from './brainstorm/host';
import type { AnswersProps, StatisticsProps } from './common/host/types';
import * as freeText from './free-text/host';
import * as multipleChoice from './multiple-choice/host';
import * as order from './order/host';
import * as pin from './pin/host';
import * as poll from './poll/host';
import * as scale from './scale/host';
import * as slider from './slider/host';
import * as typeAnswer from './type-answer/host';

/** While a question is open */
type Open = {
	[K in Task['kind']]: { Answers: Component<AnswersProps<K>, object, 'bindableGameInfo'> };
};

/** Once it is over */
type Results = {
	[K in Outcome['kind']]: {
		Statistics: Component<StatisticsProps<K>, object, 'bindableGameInfo'>;
	};
};

/**
 * What the big screen shows for each type, from the `host` folder of each. An info slide isn't
 * here, as it is never open nor has results.
 */
const hostScreens: Open & Results = {
	MultipleChoice: multipleChoice,
	TypeAnswer: typeAnswer,
	Slider: slider,
	Pin: pin,
	Order: order,
	Poll: poll,
	Scale: scale,
	FreeText: freeText,
	Brainstorm: brainstorm,
	// A brainstorm is open twice: first for ideas, then for votes
	Ideas: { Answers: brainstorm.Ideas },
	Votes: { Answers: brainstorm.Voting }
};

// Each fits the task or outcome it is looked up by, but as TypeScript can't see that, it takes `any`.

export const answersScreen = (task: Task) =>
	hostScreens[task.kind].Answers as Component<AnswersProps<any>, object, 'bindableGameInfo'>;

export const statisticsScreen = (outcome: Outcome) =>
	hostScreens[outcome.kind].Statistics as Component<
		StatisticsProps<any>,
		object,
		'bindableGameInfo'
	>;
