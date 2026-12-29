<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import { getLook } from '$lib/presentation.svelte';
	import { symbolFor } from '$lib/symbols';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import FitText, { type FitMetrics, longestWord } from '$lib/ui/FitText.svelte';
	import Check from '~icons/custom/check';
	import Close from '~icons/custom/close';

	let {
		index,
		answerText,
		correct,
		count = undefined,
		fit = undefined,
		onclick
	}: {
		index: number;
		answerText: string;
		correct: boolean | undefined;
		/** How many chose it, for screen readers: the chart says so to everyone else. */
		count?: number | undefined;
		fit?: FitMetrics;
		/** Left out on the big screen, where the answers are only shown. */
		onclick?: (() => void) | undefined;
	} = $props();

	const look = getLook();
	let symbol = $derived(symbolFor(look.symbols, index));
	let opacity = $derived(correct === false ? '50%' : '100%');
</script>

<div class="root" data-keep="answer-{index}" data-appear={onclick ? undefined : index} style:--opacity={opacity}>
	<FancyButton type="button" active={onclick !== undefined} {onclick} palette={index} height="100%">
		<div class="row" data-spoken>
			<div class="icon">
				<symbol.icon title={symbol.label()} height="1em" width="1em" />
			</div>
			<div class="text" dir="auto">
				{#if fit}
					<FitText text={answerText} metrics={fit} />
				{:else}
					<span
						class="plain"
						style:--longest={longestWord(answerText)}
						>{answerText}</span
					>
				{/if}
			</div>
			{#if correct === false}
				<div class="icon">
					<Close height="1em" title={m.wrong()} />
				</div>
			{:else if correct === true}
				<div class="icon">
					<Check height="1em" title={m.correct()} />
				</div>
			{/if}
			{#if count !== undefined}<span class="for-screen-readers">: {count}</span>{/if}
		</div>
	</FancyButton>
</div>

<style>
	.for-screen-readers {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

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
