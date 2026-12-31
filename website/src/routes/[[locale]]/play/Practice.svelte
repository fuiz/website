<script lang="ts">
	import { untrack } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { carryOver } from '$lib/animation/carryOver.svelte';
	import { addIds } from '$lib/clientOnly';
	import Loading from '$lib/feedback/Loading.svelte';
	import { type RecapEntry, setRecap } from '$lib/feedback/recap/context';
	import Announcer from '$lib/game/Announcer.svelte';
	import { openedFrom } from '$lib/listPlace';
	import Crumbs from '$lib/navigation/Crumbs.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { symbolsFrom } from '$lib/question-types/order/shared/symbolsFrom';
	import { setPractice } from '$lib/question-types/player/practice';
	import type { IdlessFuizConfig } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import type { State } from '.';
	import {
		answeredWith,
		asked,
		explanationOf,
		isOpinion,
		type PracticeAnswer,
		practiceEntry,
		practiceRun
	} from './practice';
	import SlideScreens from './SlideScreens.svelte';
	import { loadScreens, type Screens } from './screens';

	/**
	 * A quiz gone through alone, on this device and at one's own pace: no host, no code, no
	 * clock, and nothing sent anywhere. The questions look as they do in a game.
	 */
	let {
		config,
		title,
		leaveHref
	}: {
		config: IdlessFuizConfig;
		title: string;
		/** The page of the quiz, already resolved */
		leaveHref: string;
	} = $props();

	let screens = $state.raw<Screens>();
	$effect(() =>
		loadScreens(
			(loaded) => {
				screens = loaded;
			},
			() => true
		)
	);

	/** The slides to go through, by their place in the quiz */
	let run = $state.raw(untrack(() => practiceRun(config)));
	/** How far into those */
	let at = $state(0);
	/** Tells one time through from the next, which may start with the same question */
	let round = $state(0);
	let entries = $state.raw<RecapEntry[]>([]);
	let latest = $state.raw<RecapEntry>();
	let viewing = $state<number>();

	let index = $derived(run[at]);
	let slide = $derived(config.slides.at(index ?? config.slides.length));

	/** The question as it was first shown, with an order mixed up only once */
	let question = $derived.by(() => {
		void round;
		return slide && asked(slide);
	});
	let answer = $state.raw<PracticeAnswer>();

	let current = $derived.by((): Extract<State, { Slide: unknown }> | undefined => {
		if (!slide || !question || index === undefined) return undefined;
		const shown = answer === undefined ? question : answeredWith(slide, question, answer);
		return (
			shown && {
				index,
				count: config.slides.length,
				score: 0,
				Slide: shown,
				explanation: answer === undefined ? undefined : explanationOf(slide)
			}
		);
	});

	let missed = $derived(entries.filter(({ graded, verdict }) => graded && verdict !== 'Correct'));

	function give(given: PracticeAnswer) {
		if (index === undefined || answer !== undefined) return;
		answer = given;
		latest = practiceEntry(config, index, given);
		if (current && 'Order' in current.Slide) {
			const { answers, shown } = current.Slide;
			latest.symbols = answers && symbolsFrom(shown, answers);
		}
		// Nothing to be told about an opinion, so straight on
		if (isOpinion(config.slides[index])) next();
	}

	function next() {
		if (latest) entries = [...entries, latest];
		latest = undefined;
		answer = undefined;
		viewing = undefined;
		at += 1;
	}

	function start(slides: number[]) {
		entries = [];
		at = 0;
		round += 1;
		run = slides;
	}

	/** Whether the page of the quiz is the one before this in the browser's history */
	let fromQuiz = false;
	afterNavigate((navigation) => {
		fromQuiz = openedFrom(page.route.id?.replace('/practice', '') ?? '', navigation);
	});

	/** Back to it, rather than to another of it after this */
	function leave(event: MouseEvent) {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
		if (!fromQuiz) return;
		event.preventDefault();
		history.back();
	}

	carryOver(
		() => `${round}:${at}:${answer !== undefined}`,
		() => `${round}:${at}`
	);

	setPractice({
		get title() {
			return title;
		},
		get leaveHref() {
			return leaveHref;
		},
		get at() {
			return at + 1;
		},
		get count() {
			return run.length;
		},
		get next() {
			const isRead = slide !== undefined && 'InfoSlide' in slide;
			return isRead || answer !== undefined ? next : undefined;
		},
		leave
	});

	setRecap({
		get entries() {
			return entries;
		},
		get viewing() {
			return viewing;
		},
		get locked() {
			return answer === undefined && !(slide && 'InfoSlide' in slide);
		},
		inTeam: false,
		view(index) {
			viewing = index;
		}
	});
</script>

<!-- As in a game, a browser that translates pages would translate the questions. -->
<div class="practice" translate="no">
	<Announcer>
		{#if current && screens}
			{#key `${round}:${at}`}
				<SlideScreens
					{current}
					{screens}
					name={title}
					showAnswers
					send={{
						choice: give,
						choices: (picked) => give([...new Set(picked)]),
						text: give,
						order: give,
						number: give,
						point: give,
						poll: give,
						entries: give,
						ideas: give,
						votes: give
					}}
				/>
			{/key}
		{:else if screens && entries.length > 0}
			{const { Summary } = $derived(screens)}
			<Summary score={undefined} recap={entries} config={addIds(config)}>
				{#snippet bar()}
					<Crumbs parent={title} href={leaveHref} onclick={leave} title={m.practice()} />
				{/snippet}
				{#snippet actions()}
					{#if missed.length > 0 && missed.length < run.length}
						<FancyButton onclick={() => start(missed.map(({ index }) => index))}>
							<span class="label">{m.retry_wrong()}</span>
						</FancyButton>
						<QuietButton onclick={() => start(practiceRun(config))}>{m.start_over()}</QuietButton>
					{:else}
						<FancyButton onclick={() => start(practiceRun(config))}>
							<span class="label">{m.start_over()}</span>
						</FancyButton>
					{/if}
				{/snippet}
			</Summary>
		{:else}
			<Loading />
		{/if}
	</Announcer>
</div>

<style>
	/* Only marks what isn't to be translated; adds no box of its own. */
	.practice {
		display: contents;
	}

	.label {
		display: block;
		padding: 0.1em 0;
	}
</style>
