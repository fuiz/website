<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import QuestionCircle from '~icons/ui/question-circle';

	/**
	 * A question mark beside something whose name doesn't explain it, which opens a sentence or two.
	 * Goes after what it is about, and not inside its label: a press on it would read as part of the
	 * name. See the README beside this for when to use one.
	 */
	let {
		id,
		about,
		to,
		link,
		children
	}: {
		id: string;
		/** The name of what it explains */
		about: string;
		/** The article with the rest, and what the link to it says */
		to?: `/help/${string}`;
		link?: string;
		/** Its text, from a message that the article uses too */
		children: Snippet;
	} = $props();

	const tip = $derived(`help-${id}`);
	let popover = $state<HTMLDivElement>();
</script>

<button
	type="button"
	class="mark"
	popovertarget={tip}
	style:anchor-name="--{tip}"
	title={m.help()}
	aria-label="{m.help()}: {about}"
>
	<QuestionCircle height="1.15em" width="1.15em" aria-hidden="true" />
</button>
<!-- Right after its button, so that it is what a screen reader and the Tab key come to next -->
<div bind:this={popover} id={tip} popover="auto" class="floating tip" style:position-anchor="--{tip}">
	<p>{@render children()}</p>
	{#if to && link}
		<!-- In another tab, as what is on this page isn't finished yet -->
		<a
			href={resolve(localizeHref(to) as '/')}
			target="_blank"
			rel="noopener noreferrer"
			onclick={() => popover?.hidePopover()}>{link}</a
		>
	{/if}
</div>

<style>
	.mark {
		position: relative;
		flex: none;
		display: inline-flex;
		padding: 0.3em;
		border: none;
		border-radius: 50%;
		background: none;
		color: var(--on-surface-variant);
		font: inherit;
		cursor: pointer;
	}

	/* Larger to a finger than to the eye */
	.mark::after {
		content: '';
		position: absolute;
		inset: -0.3em;
	}

	.mark:is(:hover, :has(+ :popover-open)) {
		background: var(--hover);
		color: var(--on-surface);
	}

	.mark:focus-visible {
		outline: 2px solid var(--on-surface);
	}

	.tip {
		position: fixed;
		inset: auto;
		width: max-content;
		max-width: min(18em, 100vw - var(--safe-x) - 1.5em);
		margin: 0.35em 0;
		padding: 0.7em 0.85em 0.75em;
		position-area: bottom span-right;
		position-try-fallbacks: flip-inline, flip-block, bottom span-all, top span-all;
		font-size: 1rem;
		font-weight: 400;
		line-height: 1.4;
		text-align: start;
	}

	.tip:dir(rtl) {
		position-area: bottom span-left;
	}

	p {
		margin: 0;
		text-wrap: pretty;
	}

	a {
		display: inline-block;
		margin-top: 0.45em;
		border-radius: 0.15em;
		color: inherit;
		font-weight: 600;
		text-underline-offset: 0.2em;
	}

	a:focus-visible {
		outline: 2px solid var(--on-surface);
		outline-offset: 0.15em;
	}
</style>
