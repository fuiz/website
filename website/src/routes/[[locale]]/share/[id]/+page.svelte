<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import { copyOnce } from '$lib/library/libraryCopies';
	import MediaContainer from '$lib/media/MediaContainer.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import { canPractice, isScored } from '$lib/question-types/slides';
	import QuestionCards from '$lib/quiz/QuestionCards.svelte';
	import QuestionsHeading from '$lib/quiz/QuestionsHeading.svelte';
	import QuizHero from '$lib/quiz/QuizHero.svelte';
	import { getMedia, type Media } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';

	let { data } = $props();

	let quiz = $derived(data.fuiz);
	let title = $derived(quiz.title.trim() || m.untitled());
	let picture = $derived(
		quiz.slides.reduce<Media | undefined>((found, slide) => found || getMedia(slide), undefined)
	);

	let showAnswers = $state(false);

	/** The pictures are in the quiz itself, so the server would send each of them twice */
	let inBrowser = $state(false);
	onMount(() => {
		inBrowser = true;
	});

	/** Someone who goes elsewhere while a big quiz is saved isn't pulled back to it */
	let left = false;
	onDestroy(() => {
		left = true;
	});

	let copying = $state(false);
	let failed = $state(false);

	/** Saves a copy on this device, then opens it, or its page to host it from. */
	async function copyThen(open: '' | '/host') {
		const pressed = document.activeElement;
		copying = true;
		failed = false;
		try {
			const id = await copyOnce(`share_${data.id}`, async () => data.fuiz);
			if (left) return;
			await goto(resolve(localizeHref(`/quiz/${id}${open}`)));
		} catch (error) {
			console.error('Failed to save the quiz', error);
			failed = true;
		}
		copying = false;
		// a button loses the keyboard while it is disabled
		await tick();
		if (!left && document.activeElement === document.body && pressed instanceof HTMLElement) {
			pressed.focus({ preventScroll: true });
		}
	}
</script>

<PageHead title={`${title} | Fuiz`} description={m.shared_quiz_desc()} />
<svelte:head>
	<!-- Meant for whoever was given the link -->
	<meta name="robots" content="noindex" />
</svelte:head>

<TypicalPage>
	{#snippet bar()}
		<h1 dir="auto">{title}</h1>
	{/snippet}
	<div class="page">
		<QuizHero>
			{#snippet cover()}
				<div class="cover">
					{#if inBrowser}<MediaContainer media={picture} fit="cover" />{/if}
				</div>
			{/snippet}
			{#snippet info()}
				<p class="shared">{m.shared_quiz_desc()}</p>
				<p class="count">{m.slides_count({ count: quiz.slides.length })}</p>
			{/snippet}
			{#snippet actions()}
				<FancyButton onclick={() => copyThen('')} disabled={copying}>
					<span class="action">{m.save_copy()}</span>
				</FancyButton>
				<FancyButton onclick={() => copyThen('/host')} disabled={copying} palette="secondary">
					<span class="action">{m.host()}</span>
				</FancyButton>
				{#if canPractice(quiz)}
					<QuietButton onclick={() => goto(resolve(localizeHref(`/share/${data.id}/practice`)))}>
						<span class="action">{m.practice()}</span>
					</QuietButton>
				{/if}
				{#if failed}
					<p class="failed" role="alert">{m.quiz_not_saved()}</p>
				{/if}
			{/snippet}
		</QuizHero>
		<section>
			<QuestionsHeading
				count={quiz.slides.length}
				withAnswers={quiz.slides.some(isScored)}
				bind:showAnswers
			/>
			{#if inBrowser}<QuestionCards config={quiz} {showAnswers} />{/if}
		</section>
	</div>
</TypicalPage>

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: 1em;
		padding: 0.6em 0 2em;
	}

	section {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
	}

	/* The picture fills whatever is around it that has a place of its own */
	.cover {
		position: relative;
		flex: 1;
	}

	p {
		margin: 0;
	}

	.count {
		font-size: 0.95em;
		opacity: 0.85;
	}

	.action {
		font-family: var(--alternative-font);
	}

	.failed {
		color: var(--danger);
	}
</style>
