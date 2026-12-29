import type { Component } from 'svelte';
import { limits } from '$lib/clientOnly';
import * as m from '$lib/paraglide/messages.js';
import type { Slide } from '$lib/types';
import Brainstorm from '~icons/custom/slide-brainstorm';
import DropPin from '~icons/custom/slide-drop-pin';
import Info from '~icons/custom/slide-info';
import MultipleChoice from '~icons/custom/slide-multiple-choice';
import Nps from '~icons/custom/slide-nps';
import OpenEnded from '~icons/custom/slide-open-ended';
import PinAnswer from '~icons/custom/slide-pin-answer';
import Poll from '~icons/custom/slide-poll';
import Ranking from '~icons/custom/slide-ranking';
import Scale from '~icons/custom/slide-scale';
import ShortAnswer from '~icons/custom/slide-short-answer';
import Slider from '~icons/custom/slide-slider';
import TrueFalse from '~icons/custom/slide-true-false';
import WordCloud from '~icons/custom/slide-word-cloud';

/**
 * The three families the add-slide picker groups by: questions that have a right
 * answer, questions that just gather what the room thinks, and slides that only
 * present something.
 */
export type SlideGroup = 'test' | 'opinion' | 'present';

export type SlideTemplate = {
	/** Stable key, used for `{#each}` and for tests. */
	key: string;
	group: SlideGroup;
	icon: Component;
	label: () => string;
	description: () => string;
	/** Builds a fresh slide. `id` is the caller's new slide id. */
	create: (id: number) => Slide;
};

const question = {
	multipleChoice: limits.fuiz.multipleChoice,
	typeAnswer: limits.fuiz.typeAnswer,
	order: limits.fuiz.order,
	slider: limits.fuiz.slider,
	scale: limits.fuiz.scale,
	poll: limits.fuiz.poll,
	pin: limits.fuiz.pin,
	freeText: limits.fuiz.freeText,
	brainstorm: limits.fuiz.brainstorm,
	infoSlide: limits.fuiz.infoSlide
};

export const slideTemplates: SlideTemplate[] = [
	// --- Test knowledge ---
	{
		key: 'quiz',
		group: 'test',
		icon: MultipleChoice,
		label: m.multiple_choice,
		description: m.multiple_choice_desc,
		create: (id) => ({
			MultipleChoice: {
				title: '',
				media: undefined,
				introduce_question: question.multipleChoice.introduceQuestion,
				time_limit: question.multipleChoice.defaultTimeLimit,
				points_awarded: question.multipleChoice.pointsAwarded,
				answers: [
					{ content: { Text: '' }, correct: false, id: 0 },
					{ content: { Text: '' }, correct: false, id: 1 }
				]
			},
			id
		})
	},
	{
		key: 'true-false',
		group: 'test',
		icon: TrueFalse,
		label: m.true_or_false,
		description: m.true_or_false_desc,
		// A true/false question is a two-option quiz; pre-filling the options is
		// the whole difference, so it shares the multiple-choice slide type.
		create: (id) => ({
			MultipleChoice: {
				title: '',
				media: undefined,
				introduce_question: question.multipleChoice.introduceQuestion,
				time_limit: question.multipleChoice.defaultTimeLimit,
				points_awarded: question.multipleChoice.pointsAwarded,
				answers: [
					{ content: { Text: m.answer_true() }, correct: true, id: 0 },
					{ content: { Text: m.answer_false() }, correct: false, id: 1 }
				]
			},
			id
		})
	},
	{
		key: 'type-answer',
		group: 'test',
		icon: ShortAnswer,
		label: m.short_answer,
		description: m.short_answer_desc,
		create: (id) => ({
			TypeAnswer: {
				title: '',
				introduce_question: question.typeAnswer.introduceQuestion,
				time_limit: question.typeAnswer.defaultTimeLimit,
				points_awarded: question.typeAnswer.pointsAwarded,
				case_sensitive: false,
				answers: [{ text: '', id: 0 }]
			},
			id
		})
	},
	{
		key: 'slider',
		group: 'test',
		icon: Slider,
		label: m.slider,
		description: m.slider_desc,
		create: (id) => ({
			Slider: {
				title: '',
				introduce_question: question.slider.introduceQuestion,
				time_limit: question.slider.defaultTimeLimit,
				points_awarded: question.slider.pointsAwarded,
				range: { min: 0, max: 100, step: 1 },
				correct: 50,
				tolerance: 5
			},
			id
		})
	},
	{
		key: 'pin-answer',
		group: 'test',
		icon: PinAnswer,
		label: m.pin_answer,
		description: m.pin_answer_desc,
		create: (id) => ({
			Pin: {
				title: '',
				introduce_question: question.pin.introduceQuestion,
				time_limit: question.pin.defaultTimeLimit,
				points_awarded: question.pin.pointsAwarded,
				correct_area: {
					Ellipse: { center: { x: 0.5, y: 0.5 }, radius_x: 0.15, radius_y: 0.2 }
				}
			},
			id
		})
	},
	{
		key: 'puzzle',
		group: 'test',
		icon: Ranking,
		label: m.puzzle,
		description: m.puzzle_desc,
		create: (id) => ({
			Order: {
				title: '',
				introduce_question: question.order.introduceQuestion,
				time_limit: question.order.defaultTimeLimit,
				points_awarded: question.order.pointsAwarded,
				axis_labels: { from: '', to: '' },
				answers: [
					{ text: '', id: 0 },
					{ text: '', id: 1 }
				]
			},
			id
		})
	},

	// --- Collect opinions ---
	{
		key: 'poll',
		group: 'opinion',
		icon: Poll,
		label: m.poll,
		description: m.poll_desc,
		create: (id) => ({
			Poll: {
				title: '',
				introduce_question: question.poll.introduceQuestion,
				time_limit: question.poll.defaultTimeLimit,
				points_awarded: 0,
				answers: [
					{ content: { Text: '' }, id: 0 },
					{ content: { Text: '' }, id: 1 }
				]
			},
			id
		})
	},
	{
		key: 'scale',
		group: 'opinion',
		icon: Scale,
		label: m.scale,
		description: m.scale_desc,
		create: (id) => ({
			Scale: {
				title: '',
				introduce_question: question.scale.introduceQuestion,
				time_limit: question.scale.defaultTimeLimit,
				points_awarded: 0,
				min: 1,
				max: question.scale.defaultAgreementMax,
				style: 'Agreement',
				labels: {}
			},
			id
		})
	},
	{
		key: 'nps',
		group: 'opinion',
		icon: Nps,
		label: m.nps_scale,
		description: m.nps_scale_desc,
		// NPS is a scale with a fixed 0-10 range and its own reporting.
		create: (id) => ({
			Scale: {
				title: '',
				introduce_question: question.scale.introduceQuestion,
				time_limit: question.scale.defaultTimeLimit,
				points_awarded: 0,
				min: question.scale.npsMin,
				max: question.scale.npsMax,
				style: 'Nps',
				labels: { low: m.nps_low(), high: m.nps_high() }
			},
			id
		})
	},
	{
		key: 'drop-pin',
		group: 'opinion',
		icon: DropPin,
		label: m.drop_pin,
		description: m.drop_pin_desc,
		// The same board as a pin answer, minus the target: nothing is right.
		create: (id) => ({
			Pin: {
				title: '',
				introduce_question: question.pin.introduceQuestion,
				time_limit: question.pin.defaultTimeLimit,
				points_awarded: 0,
				correct_area: null
			},
			id
		})
	},
	{
		key: 'word-cloud',
		group: 'opinion',
		icon: WordCloud,
		label: m.word_cloud,
		description: m.word_cloud_desc,
		create: (id) => ({
			FreeText: {
				title: '',
				introduce_question: question.freeText.introduceQuestion,
				time_limit: question.freeText.defaultTimeLimit,
				points_awarded: 0,
				mode: 'WordCloud',
				max_entries: question.freeText.wordCloudEntries,
				max_entry_length: question.freeText.wordCloudEntryLength
			},
			id
		})
	},
	{
		key: 'open-ended',
		group: 'opinion',
		icon: OpenEnded,
		label: m.open_ended,
		description: m.open_ended_desc,
		create: (id) => ({
			FreeText: {
				title: '',
				introduce_question: question.freeText.introduceQuestion,
				time_limit: question.freeText.defaultTimeLimit,
				points_awarded: 0,
				mode: 'OpenEnded',
				max_entries: question.freeText.openEndedEntries,
				max_entry_length: question.freeText.openEndedEntryLength
			},
			id
		})
	},
	{
		key: 'brainstorm',
		group: 'opinion',
		icon: Brainstorm,
		label: m.brainstorm,
		description: m.brainstorm_desc,
		create: (id) => ({
			Brainstorm: {
				title: '',
				introduce_question: question.brainstorm.introduceQuestion,
				idea_time_limit: question.brainstorm.defaultIdeaTimeLimit,
				vote_time_limit: question.brainstorm.defaultVoteTimeLimit,
				points_awarded: 0,
				max_ideas_per_player: question.brainstorm.maxIdeasPerPlayer,
				max_votes_per_player: question.brainstorm.maxVotesPerPlayer,
				max_idea_length: question.brainstorm.maxIdeaLength
			},
			id
		})
	},

	// --- Present info ---
	{
		key: 'info-slide',
		group: 'present',
		icon: Info,
		label: m.info_slide,
		description: m.info_slide_desc,
		create: (id) => ({
			InfoSlide: {
				title: '',
				body: undefined,
				duration: question.infoSlide.defaultDuration
			},
			id
		})
	}
];

export const slideGroups: { group: SlideGroup; label: () => string }[] = [
	{ group: 'test', label: m.group_test_knowledge },
	{ group: 'opinion', label: m.group_collect_opinions },
	{ group: 'present', label: m.group_present_info }
];
