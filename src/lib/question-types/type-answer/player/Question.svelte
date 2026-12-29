<script lang="ts">
	import { env } from '$env/dynamic/public';
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';
	import AnswerStage from '$lib/question-types/player/AnswerStage.svelte';
	import type { Media } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';

	let value = $state('');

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
		media: Media | undefined;
		onanswer: (answer: string) => void;
	} = $props();

	let answer = $derived(value.trim());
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
	<Textfield
		id="answer"
		placeholder={m.answer_text()}
		required={false}
		disabled={false}
		maxLength={limits.fuiz.maxAnswerTextLength}
		literal
		bind:value
	/>
	<FancyButton disabled={answer === ''}>
		<div class="submit">{m.submit()}</div>
	</FancyButton>
</AnswerStage>

<style>
	.submit {
		padding: 0.2em 0.6em;
	}
</style>
