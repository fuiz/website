<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { trueFalsePairs } from '$lib/question-types/trueFalse';
	import type { Slide } from '$lib/types';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import SectionLabel from '$lib/ui/SectionLabel.svelte';
	import ExpandMore from '~icons/material-symbols/expand-more';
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
		<SectionLabel>{m.question_type()}</SectionLabel>
		<button type="button" onclick={onchangetype} aria-haspopup="dialog">
			{#if template}
				<template.icon height="1.5em" width="1.5em" />
				<span>{template.label()}</span>
			{/if}
			<ExpandMore height="1.1em" width="1.1em" />
		</button>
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
		gap: 0.2em;
		padding: 0.4em 0.4em 0;
	}

	.type button {
		appearance: none;
		font: inherit;
		color: inherit;
		text-align: start;
		display: flex;
		align-items: center;
		gap: 0.4em;
		border: 1px solid var(--outline);
		border-radius: 0.7em;
		padding-block: 0.35em;
		padding-inline: 0.5em;
		background: var(--surface);
		cursor: pointer;
	}

	.type button:hover {
		background-image: linear-gradient(var(--hover), var(--hover));
	}

	.type button:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}

	.type button > :global(svg) {
		flex-shrink: 0;
	}

	.type span {
		flex: 1;
		min-width: 0;
		overflow-wrap: break-word;
		line-height: 1.2;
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

		.type > :global(.section-label) {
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
