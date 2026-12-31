<script lang="ts">
	import { env } from '$env/dynamic/public';
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';
	import AnswerStage from '$lib/question-types/player/AnswerStage.svelte';
	import { keepDraft } from '$lib/question-types/player/draft';
	import type { Media } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';

	let {
		name,
		score,
		questionText,
		media,
		onanswer
	}: {
		name: string;
		score: number;
		questionText: string;
		media: Media | null | undefined;
		onanswer: (answer: string) => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	const draft = keepDraft('TypeAnswer', questionText);
	const kept = draft.read();
	let value = $state(typeof kept === 'string' ? kept : '');
	$effect(() => draft.write(value));

	// A second space between two words is a slip no one sees, and would make the answer wrong.
	let answer = $derived(value.trim().replace(/\s+/g, ' '));
</script>

<svelte:head>
	{#if media && 'Corkboard' in media.Image}
		<link
			rel="preload"
			as="image"
			href={env.PUBLIC_CORKBOARD_URL + '/get/' + media.Image.Corkboard.id}
		/>
	{/if}
</svelte:head>

<AnswerStage
	{name}
	{score}
	{questionText}
	{media}
	onsubmit={() => {
		if (answer !== '') onanswer(answer);
	}}
>
	<div data-keep="mine">
	<Textfield
		id="answer"
		placeholder={m.answer_text()}
		centered
		required={false}
		disabled={false}
		maxLength={limits.fuiz.maxAnswerTextLength}
		literal
		enterkeyhint="send"
		bind:value
	/>
	</div>
	<FancyButton type="submit" disabled={answer === ''}>
		<span class="submit">{m.submit()}</span>
	</FancyButton>
</AnswerStage>

<style>
	.submit {
		display: block;
		padding: 0.2em 0.6em;
	}
</style>
