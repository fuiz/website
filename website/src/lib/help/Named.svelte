<script lang="ts">
	import type { Component, Snippet } from 'svelte';

	/** One of several things by their names, each with a sentence or two about it. Goes in a `<dl>`. */
	let {
		id,
		icon: Icon,
		name,
		children
	}: { id: string; icon: Component; name: string; children: Snippet } = $props();
</script>

<div {id}>
	<dt><Icon height="1.35em" width="1.35em" aria-hidden="true" />{name}</dt>
	<dd>{@render children()}</dd>
</div>

<style>
	div {
		--icon: 1.35em;
		--apart: 0.7em;
		scroll-margin-top: 2em;
	}

	div + :global(div) {
		margin-top: 0.9em;
	}

	/* Come to from the search, among others that look like it */
	div:target {
		border-radius: 0.3em;
		background: var(--surface-container-high);
		box-shadow: 0 0 0 0.55em var(--surface-container-high);
	}

	dt {
		display: flex;
		align-items: center;
		gap: var(--apart);
		font-weight: 700;
	}

	dt > :global(svg) {
		flex: none;
	}

	dd {
		margin: 0;
		margin-inline-start: calc(var(--icon) + var(--apart));
	}
</style>
