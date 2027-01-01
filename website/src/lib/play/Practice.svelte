<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { carryOver } from '$lib/animation/carryOver.svelte';
	import {
		type Answer,
		loadClient,
		PracticeSession,
		type PracticeUpdate,
		type PracticeView
	} from '$lib/client';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import Loading from '$lib/feedback/Loading.svelte';
	import { setRecap } from '$lib/feedback/recap/context';
	import Announcer from '$lib/game/Announcer.svelte';
	import Crumbs from '$lib/navigation/Crumbs.svelte';
	import { openedFrom } from '$lib/navigation/listPlace';
	import * as m from '$lib/paraglide/messages.js';
	import { setPractice } from '$lib/question-types/common/player/practice';
	import { addIds } from '$lib/quiz/ids';
	import type { IdlessFuizConfig } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import { recapFrom } from './fromClient';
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

	/** Takes the server's part, once it is here */
	let session: PracticeSession | undefined;
	let view = $state.raw<PracticeView>();
	let problem = $state<{ title: string; retry: boolean }>();

	/** Tells one time through from the next, which may start with the same question */
	let round = $state(0);
	let viewing = $state<number>();
	let recap = $derived(recapFrom(view?.recap ?? []));

	onMount(async () => {
		const loaded = await loadClient();
		if (loaded === 'ready') {
			session = new PracticeSession(config);
			view = session.view();
		} else if (loaded === 'unsupported') {
			problem = { title: m.cannot_run_game(), retry: false };
		} else {
			problem = { title: m.cannot_connect(), retry: true };
		}
	});

	function apply(update: PracticeUpdate | undefined) {
		if (update?.view) view = update.view;
	}

	function give(answer: Answer) {
		apply(session?.answer(answer));
	}

	function next() {
		apply(session?.next());
		viewing = undefined;
	}

	function startOver() {
		apply(session?.start_over());
		round += 1;
	}

	function retryMissed() {
		apply(session?.retry_missed());
		round += 1;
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
		() => `${round}:${view?.at}:${view?.can_go_on}`,
		() => `${round}:${view?.at}`
	);

	setPractice({
		get title() {
			return title;
		},
		get leaveHref() {
			return leaveHref;
		},
		get at() {
			return (view?.at ?? 0) + 1;
		},
		get count() {
			return view?.of ?? 0;
		},
		get next() {
			return view?.can_go_on ? next : undefined;
		},
		leave
	});

	setRecap({
		get entries() {
			return recap;
		},
		get viewing() {
			return viewing;
		},
		get locked() {
			return !view?.can_go_on;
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
		{#if problem}
			<ErrorPage {...problem} />
		{:else if !view || !screens}
			<Loading />
		{:else if view.slide}
			{const { SlideScreens } = $derived(screens)}
			{#key `${round}:${view.at}`}
				<SlideScreens
					slide={view.slide}
					score={0}
					name={title}
					showAnswers
					onanswer={give}
				/>
			{/key}
		{:else}
			{const { Summary } = $derived(screens)}
			<Summary score={null} {recap} config={addIds(config)}>
				{#snippet bar()}
					<Crumbs parent={title} href={leaveHref} onclick={leave} title={m.practice()} />
				{/snippet}
				{#snippet actions()}
					{#if view && view.missed > 0 && view.missed < view.of}
						<FancyButton onclick={retryMissed}>
							<span class="label">{m.retry_wrong()}</span>
						</FancyButton>
						<QuietButton onclick={startOver}>{m.start_over()}</QuietButton>
					{:else}
						<FancyButton onclick={startOver}>
							<span class="label">{m.start_over()}</span>
						</FancyButton>
					{/if}
				{/snippet}
			</Summary>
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
