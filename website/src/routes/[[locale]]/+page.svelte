<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { env } from '$env/dynamic/public';
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import {
		exampleQuestion,
		type FirstQuestion,
		isExample,
		quizFrom
	} from '$lib/landing/firstQuestion';
	import GameScores from '$lib/landing/GameScores.svelte';
	import { mayHaveQuizzes, noteOwnQuizzes, OWN_SHOWN } from '$lib/landing/ownQuizzes';
	import PracticePhone from '$lib/landing/PracticePhone.svelte';
	import QuestionMaker from '$lib/landing/QuestionMaker.svelte';
	import QuestionTypes from '$lib/landing/QuestionTypes.svelte';
	import TeamPhones from '$lib/landing/TeamPhones.svelte';
	import YourQuizzes from '$lib/landing/YourQuizzes.svelte';
	import { formatNumber } from '$lib/language/numbers';
	import Footer from '$lib/layout/Footer.svelte';
	import MainHeader from '$lib/layout/MainHeader.svelte';
	import OnlinePublished from '$lib/library/OnlinePublished.svelte';
	import Anchor from '$lib/navigation/Anchor.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale, localizeHref } from '$lib/paraglide/runtime';
	import type { Database } from '$lib/storage';
	import { galleryCache } from '$lib/storage/galleryCache';
	import type { Creation } from '$lib/types';
	import FancyAnchorButton from '$lib/ui/FancyAnchorButton.svelte';
	import SavedWhere from '$lib/ui/SavedWhere.svelte';
	import { toSorted } from '$lib/util';
	import Code from '~icons/ui/code';
	import Computer from '~icons/ui/computer';
	import DrawingPencil from '~icons/ui/drawing-pencil';
	import type { Snapshot } from './$types';

	let { data } = $props();

	const title = m.main_title();
	const description = m.about_fuiz_desc();

	/** Around the name, which is a link and stands elsewhere in each language */
	const [beforeName, afterName] = m.run_by({ name: '\n' }).split('\n');

	/** Said where it is another language than the page, though not for a kind of the same one. */
	const isIn = (language: string | null) => language?.split('-')[0] === getLocale().split('-')[0];

	const example = exampleQuestion();
	let question = $state.raw<FirstQuestion>(example);

	// Whoever looks at something else first finds their question again
	export const snapshot: Snapshot<FirstQuestion> = {
		capture: () => question,
		restore: (kept) => {
			question = kept;
		}
	};

	let notSaved = $state(false);
	/** A double click makes one quiz, not two. */
	let making = false;

	/** The quizzes in this browser, those last worked on first */
	let own = $state.raw(newestFirst(galleryCache.status?.creations));
	let db = $state.raw<Database | undefined>(galleryCache.status?.db);
	/** Whether they are backed up is still being asked */
	let asking = $state(true);

	function newestFirst(creations: Creation[] | undefined) {
		return creations && toSorted(creations, (a, b) => b.lastEdited - a.lastEdited);
	}

	// Whoever has quizzes finds them here instead of what the site is about
	onMount(async () => {
		try {
			if (!(await mayHaveQuizzes())) return;
			const { getLocalCreations, loadDatabase, loadLocalOnly } = await import('$lib/storage');
			own = newestFirst(await getLocalCreations(await loadLocalOnly(), own, OWN_SHOWN)) ?? [];
			// Not under the hands of somebody who has started on something
			noteOwnQuizzes(own.length, scrollY === 0 && isExample(question, example));
			if (own.length === 0) return;
			db = await loadDatabase();
			asking = false;
		} catch (error) {
			console.error('Failed to read the quizzes', error);
			if (!own?.length) noteOwnQuizzes(0);
		}
	});

	/**
	 * Straight on to the editor, with the question written here or, for whoever has quizzes
	 * already, an empty one. Otherwise the link goes to where they are kept, as it does without
	 * any script.
	 */
	async function create(event: MouseEvent) {
		const isReturning = !!document.documentElement.dataset.quizzes;
		if (!isReturning && isExample(question, example)) return;
		if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
		event.preventDefault();
		if (making) return;
		making = true;
		notSaved = false;
		try {
			const { addCreation, generateUuid, loadDatabase } = await import('$lib/storage');
			const id = await addCreation(
				{
					lastEdited: Date.now(),
					uniqueId: generateUuid(),
					versionId: 0,
					config: isReturning ? { title: m.untitled(), slides: [] } : quizFrom(question)
				},
				await loadDatabase()
			);
			await goto(resolve(localizeHref(`/quiz/${id}/edit`)));
		} catch (error) {
			console.error('Failed to save the quiz', error);
			notSaved = true;
		} finally {
			making = false;
		}
	}
</script>

<svelte:head>
	<title>{title}</title>
	<meta property="og:title" content={title} />
	<meta name="description" content={description} />
	<meta property="og:description" content={description} />
	<link rel="canonical" href={env.PUBLIC_PLAY_URL + localizeHref('/')} />
</svelte:head>

{#snippet createButton()}
	<div class="create">
		<div class="button">
			<FancyAnchorButton href={resolve(localizeHref('/create'))} onclick={create}>
				<span class="label">
					<DrawingPencil height="1.2em" width="1.2em" aria-hidden="true" />
					<span>{m.create()}</span>
				</span>
			</FancyAnchorButton>
		</div>
	</div>
{/snippet}

<div class="home page-width">
	<MainHeader showLibrary={data.showLibrary} selfHosted={data.selfHosted} />
	<main>
		<!-- Which of the two shows is known before there is any script: see ownQuizzes.ts -->
		<section class="yours">
			<div class="heading">
				<h1>{m.your_quizzes()}</h1>
				<a href={resolve(localizeHref('/create'))}>{m.all_quizzes()}</a>
				{@render createButton()}
			</div>
			{#if notSaved}
				<div class="problem" role="alert"><ErrorMessage errorMessage={m.quiz_not_saved()} /></div>
			{/if}
			<YourQuizzes creations={own} />
			<SavedWhere {db} {asking} />
		</section>
		<section class="first newcomer">
			<div class="title">
				<h1>{m.home_title()}</h1>
				{#if !data.selfHosted}<p>{m.what_fuiz_is()}</p>{/if}
			</div>
			<div class="maker"><QuestionMaker bind:question {example} /></div>
			{@render createButton()}
			{#if notSaved}
				<div class="problem" role="alert"><ErrorMessage errorMessage={m.quiz_not_saved()} /></div>
			{/if}
		</section>
		{#if data.readyMade.length > 0}
			<section>
				<div class="heading">
					<h2>{m.ready_to_play()}</h2>
					<a href={resolve(localizeHref('/library'))}>{m.library()}</a>
				</div>
				<div class="shelf">
					{#each data.readyMade as fuiz (fuiz.id)}
						<OnlinePublished
							data={fuiz}
							showCommunity={false}
							showLanguage={!isIn(fuiz.language)}
						/>
					{/each}
				</div>
			</section>
		{/if}
		{#if !data.selfHosted}
			<section>
				<h2>{m.host_a_game()}</h2>
				<GameScores />
			</section>
			<section class="ways">
				<div>
					<h2>{m.play_in_teams()}</h2>
					<p>{m.teams_talk_desc()}</p>
					<div class="picture"><TeamPhones /></div>
				</div>
				<div>
					<h2>{m.practice_alone()}</h2>
					<p>{m.practice_alone_desc()}</p>
					<div class="picture"><PracticePhone /></div>
				</div>
			</section>
			<section>
				<h2>{m.more_than_choice()}</h2>
				<QuestionTypes />
			</section>
			<section class="source">
				<div>
					<h2>{m.open_source()}</h2>
					<p>{m.open_source_desc()}</p>
				</div>
				<div class="links">
					<a href="https://gitlab.com/fuiz" target="_blank" rel="noopener">
						<Code height="1.2em" width="1.2em" aria-hidden="true" />{m.source_code()}
					</a>
					<a href="https://gitlab.com/fuiz/self-hosted" target="_blank" rel="noopener">
						<Computer height="1.2em" width="1.2em" aria-hidden="true" />{m.run_your_own()}
					</a>
				</div>
			</section>
			<section class="last">
				<div>
					<!-- Not known on a page that couldn't ask for it -->
					{#if data.playersJoined !== undefined}
						<h2>{m.players_so_far({ count: formatNumber(data.playersJoined) })}</h2>
					{/if}
					<p>
						{beforeName}<!-- i18n-ignore --><Anchor href="https://beyondexpiry.org/">Beyond&nbsp;Expiry</Anchor
						>{afterName}
					</p>
				</div>
				{@render createButton()}
			</section>
		{/if}
	</main>
	<footer>
		<Footer community={!data.selfHosted} />
	</footer>
</div>

<style>
	.home {
		--button-width: 14.5em;
		/* A little less than the screen it stands on */
		--phone-height: clamp(15.8rem, 100svh - 24rem, min(34rem, 46vw));
		/* Between things side by side */
		--gap: 1.4rem;
		font-size: 1.0625rem;
		line-height: 1.4;
	}

	footer {
		margin-top: 3em;
		font-size: 1rem;
	}

	h1,
	h2 {
		margin: 0;
		font-family: var(--alternative-font);
		font-weight: 800;
		line-height: 1.1;
		letter-spacing: -0.03em;
		text-wrap: balance;
		overflow-wrap: break-word;
	}

	h1,
	.last h2 {
		font-size: 4em;
	}

	h2 {
		font-size: 2.8em;
	}

	section {
		padding-top: 6.5em;
	}

	section > h2:not(:only-child) {
		margin-bottom: 0.7em;
	}

	/*
	 * The first screen but for the next heading, whatever its height, unless there is no room for
	 * the question.
	 */
	.first {
		display: grid;
		grid-template:
			'title create' auto
			'maker maker' minmax(17rem, 1fr)
			'problem problem' auto / minmax(0, 1fr) auto;
		align-items: center;
		gap: 1.3em 1.5em;
		padding-top: 1.1em;
	}

	@media (width > 43.75rem) {
		.first + section {
			padding-top: 5em;
		}

		.first {
			min-height: min(100svh - 15.8rem, 44rem);
		}
	}

	.yours,
	:global([data-quizzes]) .newcomer {
		display: none;
	}

	:global([data-quizzes]) .yours {
		display: flex;
		flex-direction: column;
		gap: var(--gap);
		padding-top: 1.1em;
	}

	.yours + :global(.newcomer + section) {
		padding-top: 5em;
	}

	.yours .heading {
		align-items: center;
		gap: 0.6em 1.4em;
		margin: 0;
	}

	.yours h1 {
		font-size: 2.8em;
	}

	/* Beside the button, rather than beside the heading */
	.yours .heading a:not(.create *) {
		margin-inline-start: auto;
	}

	.title {
		grid-area: title;
	}

	.title p {
		margin: 0.5em 0 0;
		color: var(--on-surface-variant);
		font-size: 1.25em;
		font-weight: 500;
		text-wrap: balance;
	}

	.maker {
		grid-area: maker;
		display: grid;
		min-height: 100%;
	}

	.problem {
		grid-area: problem;
	}

	.create {
		grid-area: create;
		display: flex;
		align-items: center;
	}

	.button {
		width: var(--button-width);
	}

	.label {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.45em;
		padding: 0.4em 0.2em;
		font-family: var(--alternative-font);
		font-size: 1.2em;
		white-space: nowrap;
	}

	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.3em 1em;
		margin-bottom: 2em;
	}

	.heading a {
		color: inherit;
		border-radius: 0.15em;
		font-size: 1.1em;
		font-weight: 600;
		text-decoration-thickness: 0.08em;
		text-underline-offset: 0.2em;
	}

	.heading a:focus-visible {
		outline: 2px solid var(--on-surface);
		outline-offset: 0.1em;
	}

	.shelf {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--gap);
		font-size: 1.1em;
	}

	/* Only a few and large, so their names can be too, with nothing kept free under them. */
	.shelf :global(.info) {
		flex: 1;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding: 0.7em 0.8em 0.75em;
		font-size: 1em;
	}

	.shelf :global(.title) {
		min-height: 0;
	}

	/* Side by side with their pictures level, however many lines the words above take */
	.ways {
		display: grid;
		grid-template: auto auto auto / repeat(2, minmax(0, 1fr));
		column-gap: var(--gap);
	}

	.ways > div {
		display: grid;
		grid-row: span 3;
		grid-template-rows: subgrid;
	}

	.ways h2 {
		align-self: end;
		font-size: 2.3em;
	}

	.picture {
		margin-top: 1.6em;
		padding: 1.8em 1em;
		border: 1px solid var(--outline);
		border-radius: 1rem;
		background: var(--surface-raised);
		box-shadow: var(--raised-shadow);
	}

	.ways p,
	.source p {
		margin: 0.6em 0 0;
		font-size: 1.15em;
		text-wrap: balance;
		opacity: 0.85;
	}

	.source {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 1.4em 2em;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.7em;
	}

	/* As the quiet buttons are elsewhere */
	.links a {
		display: flex;
		align-items: center;
		gap: 0.5em;
		padding: 0.55em 1.1em 0.7em;
		border-radius: 0.7em;
		background: var(--surface-container-high);
		box-shadow: inset 0 -0.15em color-mix(in srgb, var(--on-surface) 22%, transparent);
		color: inherit;
		font-weight: 600;
		text-decoration: none;
	}

	.links a:hover {
		background-image: linear-gradient(var(--hover), var(--hover));
	}

	.links a:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}

	.last p {
		margin: 1em 0 0;
		font-size: 1.15em;
		text-wrap: balance;
		opacity: 0.85;
	}

	.last {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: start;
		gap: 1.5em;
	}

	.last h2 {
		margin: 0;
	}

	.last p {
		margin-top: 0.8em;
	}

	/* In the middle of the line beside it, as at the top. */
	.last .create {
		grid-area: auto;
		min-height: 4.4em;
	}

	/* A small laptop or a tablet */
	@media (width <= 68rem) {
		.home {
			--button-width: 12.5em;
		}

		h1,
		.last h2 {
			font-size: 3em;
		}

		/* As tall as the button's line beside it */
		.last .create {
			min-height: 3.3em;
		}

		.last h2 {
			margin-top: 0.06em;
		}
	}

	@media (width <= 43.75rem) {
		section {
			padding-top: 4.5em;
		}

		h1,
		.last h2 {
			font-size: min(2.5em, 11.5vw);
			hyphens: auto;
		}

		h2 {
			font-size: min(2em, 9vw);
		}

		.yours h1 {
			font-size: min(2.1em, 9vw);
		}

		/* On the line of the heading, or at the start of its own */
		.yours .heading a:not(.create *) {
			margin-inline-start: 0;
		}

		.yours .create {
			flex: 1 0 100%;
		}

		.first {
			display: flex;
			flex-direction: column;
			align-items: stretch;
			gap: 1em;
			padding-top: 0.8em;
		}

		.button {
			width: 100%;
		}

		.title p {
			font-size: 1.1em;
		}

		.last {
			grid-template-columns: minmax(0, 1fr);
		}

		.ways {
			display: block;
		}

		.ways h2 {
			font-size: min(2em, 9vw);
		}

		.ways > div + div {
			margin-top: 4.5em;
		}

		.picture {
			margin-top: 1.2em;
			padding-block: 1.3em;
		}

		.shelf {
			grid-template-columns: minmax(0, 1fr);
		}

		/* Two are enough to go through on the way down. */
		.shelf > :global(:nth-child(n + 3)) {
			display: none;
		}
	}

	/* Without their colours the answers print as pale words in empty boxes. */
	@media print {
		.home {
			print-color-adjust: exact;
		}

		section {
			break-inside: avoid;
			padding-top: 2em;
		}

		.create,
		footer {
			display: none;
		}
	}
</style>
