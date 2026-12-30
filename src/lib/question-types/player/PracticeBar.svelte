<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import Close from '~icons/ui/close';
	import type { Practice } from './practice';

	/** The top of a question in practice: the way out, the quiz, and how far along it is. */
	let { practice }: { practice: Practice } = $props();
</script>

<header>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the page -->
	<a href={practice.leaveHref} title={m.exit()} aria-label={m.exit()} onclick={practice.leave}>
		<Close height="1.25em" width="1.25em" aria-hidden="true" />
	</a>
	<span class="title" dir="auto">{practice.title}</span>
	<span class="at">{practice.at} / {practice.count}</span>
</header>

<style>
	header {
		display: flex;
		align-items: center;
		gap: 0.5em;
		padding: 0.2em 0.4em;
		position: relative;
		z-index: 1;
	}

	a {
		flex: none;
		display: grid;
		place-items: center;
		padding: 0.5em;
		border-radius: 0.6em;
		color: inherit;

		&:hover {
			background: var(--hover);
		}
	}

	.title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-family: var(--alternative-font);
	}

	.at {
		flex: none;
		padding-inline-end: 0.5em;
		font-family: var(--alternative-font);
		font-variant-numeric: tabular-nums;
	}
</style>
