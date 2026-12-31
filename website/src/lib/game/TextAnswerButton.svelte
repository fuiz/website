<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import { getLook } from '$lib/presentation.svelte';
	import { symbolFor } from '$lib/symbols';
	import Formatted from '$lib/text/Formatted.svelte';
	import { plainText } from '$lib/text/markup';
	import type { Media } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import { type FitMetrics, longestWord } from '$lib/ui/FitText.svelte';
	import Check from '~icons/ui/check';
	import Close from '~icons/ui/close';
	import AnswerFace from './AnswerFace.svelte';
	import PictureAnswer from './PictureAnswer.svelte';

	let {
		index,
		answerText,
		media = undefined,
		correct,
		count = undefined,
		fit = undefined,
		beside = false,
		pressed = undefined,
		onclick
	}: {
		index: number;
		/** For a picture, what describes it */
		answerText: string;
		media?: Media | null | undefined;
		correct: boolean | undefined;
		/** How many chose it, for screen readers: the chart says so to everyone else. */
		count?: number | undefined;
		/** Of all the answers, when the button is one to tap and fills the room it is given. */
		fit?: FitMetrics;
		/** Whether the symbol of a picture is beside it, where height is scarce */
		beside?: boolean;
		/** For an answer that stays picked until pressed again. */
		pressed?: boolean;
		/** Left out on the big screen, where the answers are only shown. */
		onclick?: (() => void) | undefined;
	} = $props();

	const look = getLook();
	let symbol = $derived(symbolFor(look.symbols, index));
	let opacity = $derived(correct === false ? '50%' : '100%');
</script>

<div class="root" data-keep="answer-{index}" data-appear={onclick ? undefined : index} style:--opacity={opacity}>
	<FancyButton type="button" active={onclick !== undefined} {onclick} {pressed} palette={index} height="100%">
		{#if media}
			<PictureAnswer {index} {media} {correct} fill={fit !== undefined} {beside} />
			{#if count !== undefined}<span class="sr-only">: {count}</span>{/if}
		{:else if fit}
			<AnswerFace {index} text={answerText} {fit} />
		{:else}
			<span class="row" data-spoken>
				<span class="symbol">
					<symbol.icon title={symbol.label()} height="1.4em" width="1.4em" />
				</span>
				<span class="text" dir="auto">
					<span class="plain" style:--longest={longestWord(plainText(answerText))}><Formatted text={answerText} /></span>
				</span>
				{#if correct === false}
					<span class="icon">
						<Close height="1em" title={m.wrong()} />
					</span>
				{:else if correct === true}
					<span class="icon">
						<Check height="1em" title={m.correct()} />
					</span>
				{/if}
				{#if count !== undefined}<span class="sr-only">: {count}</span>{/if}
			</span>
		{/if}
	</FancyButton>
</div>

<style>

	.root {
		opacity: var(--opacity);
	}

	.row {
		position: relative;
		height: 100%;
		width: 100%;
		display: flex;
		align-items: center;
	}

	.icon {
		display: flex;
		padding: 0.2em;
	}

	/* What players look for on their phones, so as large as the button allows. */
	.symbol {
		display: flex;
		padding-inline: 0.2em;
	}

	.text {
		height: 100%;
		flex: 1;
		display: flex;
		justify-content: center;
		align-items: center;
		text-align: center;
		text-wrap: balance;
		/* The symbol keeps the other end off the edge. */
		padding-inline-end: 0.3em;
		word-break: break-word;
		container-type: inline-size;
	}

	/* Small enough for the longest word to stay whole, down to about half. */
	.plain {
		font-size: clamp(0.55em, 160cqw / var(--longest), 1em);
	}
</style>
