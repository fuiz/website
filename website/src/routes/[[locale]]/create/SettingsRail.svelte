<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { trueFalsePairs } from '$lib/question-types/trueFalse';
	import type { Slide } from '$lib/types';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import SelectTrigger from '$lib/ui/SelectTrigger.svelte';
	import { applyToAll, followsAll, hasTimes, isScored, slideKind } from './convert';
	import { slideTemplates } from './slideTemplates';

	let {
		slides,
		slide,
		onchangetype,
		children
	}: {
		slides: Slide[];
		/** The question being edited */
		slide: Slide;
		/** Offers the other types it could be */
		onchangetype: () => void;
		/** The settings of its type */
		children: Snippet;
	} = $props();

	let template = $derived.by(() => {
		const kind = slideKind(slide, trueFalsePairs());
		return slideTemplates.find(({ key }) => key === kind);
	});

	let shareable = $derived(hasTimes(slide) && slides.filter(hasTimes).length > 1);
</script>

<aside aria-label={m.options()}>
	<div class="type">
		<SelectTrigger caption={m.question_type()} value={template?.label() ?? ''} onclick={onchangetype}>
			{#snippet leading()}
				{#if template}
					<template.icon height="1.3em" width="1.3em" />
				{/if}
			{/snippet}
		</SelectTrigger>
	</div>
	{@render children()}
	{#if shareable}
		<div class="share">
			<QuietButton done={followsAll(slides, slide)} onclick={() => applyToAll(slides, slide)}>
				{isScored(slide) ? m.same_times_points_everywhere() : m.same_times_everywhere()}
			</QuietButton>
		</div>
	{/if}
</aside>

<style>
	aside {
		width: 12em;
		flex-shrink: 0;
		box-sizing: border-box;
		background: var(--surface-container-low);
	}

	.type {
		display: flex;
		flex-direction: column;
		padding: 0.4em 0.4em 0;
	}

	.share {
		padding: calc(0.4em / 0.85);
		font-size: 0.85em;
		line-height: 1.25;
	}

	@media only screen and (max-width: 900px) {
		aside {
			width: auto;
		}

		.share {
			padding-top: 0;
		}
	}

	/* The question is what counts on a phone: the type says itself what it is, and a button
	   with nothing to do can go. */
	@media only screen and (max-width: 36em) {
		.type {
			padding: calc(0.4em / 0.9) calc(0.4em / 0.9) 0;
			font-size: 0.9em;
		}

		.type :global(.section-label) {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}

		.share:has(> :global([aria-disabled])) {
			display: none;
		}
	}
</style>
