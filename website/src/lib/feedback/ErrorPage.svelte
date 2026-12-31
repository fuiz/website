<script lang="ts">
	import { resolve } from '$app/paths';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import FancyAnchorButton from '$lib/ui/FancyAnchorButton.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import GhostIcon from '~icons/custom/ghost';

	let {
		title,
		detail = undefined,
		action = undefined,
		retry = false
	}: {
		title: string;
		detail?: string | undefined;
		/** Where to go from here, the home page unless something is closer. */
		action?: { label: string; href: string } | undefined;
		/** Offers to load the page again, for a problem that may have passed. */
		retry?: boolean;
	} = $props();

	let way = $derived(action ?? { label: m.go_home(), href: resolve(localizeHref('/')) });
</script>

<TypicalPage centered>
	<div class="root">
		<div class="ghost" aria-hidden="true"><GhostIcon height="1em" width="1em" /></div>
		<h1>{title}</h1>
		{#if detail}
			<p>{detail}</p>
		{/if}
		<div class="actions">
			{#if retry}
				<div>
					<FancyButton onclick={() => location.reload()}>
						<span class="label strong">{m.retry()}</span>
					</FancyButton>
				</div>
			{/if}
			<div>
				<FancyAnchorButton href={way.href} palette={retry ? 'tertiary' : undefined}>
					<span class="label">{way.label}</span>
				</FancyAnchorButton>
			</div>
		</div>
	</div>
</TypicalPage>

<style>
	.root {
		min-height: 100%;
		box-sizing: border-box;
		max-width: 26em;
		margin: auto;
		padding: 2em 1em;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.5em;
		text-align: center;
	}

	.ghost {
		display: flex;
		font-size: 5em;
		opacity: 0.25;
	}

	h1 {
		margin: 0;
		font-family: var(--alternative-font);
		/* smaller only where large text would run off a phone */
		font-size: min(1.6em, 11vw);
		line-height: 1.2;
		text-wrap: balance;
	}

	p {
		margin: 0;
		opacity: 0.7;
		text-wrap: balance;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.4em 0.6em;
		margin-top: 0.7em;
	}

	.label {
		display: block;
		padding: 0.1em 0.8em;
	}

	/* As bold as the link beside it */
	.strong {
		font-weight: bold;
	}
</style>
