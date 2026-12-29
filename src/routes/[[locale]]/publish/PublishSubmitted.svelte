<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import FancyAnchorButton from '$lib/ui/FancyAnchorButton.svelte';
	import CheckCircle from '~icons/material-symbols/check-circle-outline';

	let { prUrl, title }: { prUrl: string; title: string } = $props();

	let heading = $state<HTMLElement>();

	// The form that was submitted is long, and this takes its place: up to where it can be read,
	// and heard
	onMount(() => {
		window.scrollTo(0, 0);
		heading?.focus({ preventScroll: true });
	});
</script>

<div class="card">
	<CheckCircle height="2.5em" width="2.5em" class="icon" />
	<h1 bind:this={heading} tabindex="-1">{m.submitted_title()}</h1>
	<p class="quiz" dir="auto">{title}</p>
	<p class="desc">{m.submitted_desc()}</p>
	<div class="cta">
		<FancyAnchorButton href={prUrl} palette="gitlab">
			<div class="cta-label">{m.view_on_gitlab()}</div>
		</FancyAnchorButton>
	</div>
	<a class="secondary" href={resolve(localizeHref('/library'))}>{m.browse_library()}</a>
</div>

<style>
	.card {
		min-height: 45vh;
		max-width: 26em;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.6em;
		text-align: center;
	}

	.card :global(.icon) {
		color: var(--correct);
	}

	h1 {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: 1.6em;
		line-height: 1.2;
		outline: none;
	}

	.quiz {
		margin: 0;
		font-weight: 600;
	}

	.desc {
		margin: 0 0 0.6em;
		opacity: 0.7;
		line-height: 1.45;
	}

	.cta-label {
		font-family: var(--alternative-font);
		padding: 0 1em;
	}

	.secondary {
		margin-top: 0.3em;
		color: inherit;
		opacity: 0.75;
		text-decoration: none;
		font-size: 0.95em;
	}

	.secondary:hover {
		opacity: 1;
		text-decoration: underline;
	}
</style>
