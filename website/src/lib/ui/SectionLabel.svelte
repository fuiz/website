<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * The small caption that names the block beside or below it:
	 * Question 3, Teams, Export.
	 *
	 * Carries typography and nothing else. Spacing belongs to whatever is being
	 * labelled, so a caller sets `--section-label-margin` or
	 * `--section-label-padding` on any ancestor and it inherits down, rather than
	 * every call site redeclaring the same six font properties.
	 */
	let {
		as = 'div',
		for: htmlFor,
		trailing,
		children
	}: {
		/** Tag to render, for when the label is also the section's heading or a field's label. */
		as?: 'div' | 'span' | 'h2' | 'h3' | 'label';
		/** The field a `label` names */
		for?: string;
		/** Right-aligned companion on the same line, such as a count or a hint. */
		trailing?: Snippet;
		children: Snippet;
	} = $props();
</script>

<svelte:element
	this={as}
	for={as === 'label' ? htmlFor : undefined}
	class={['section-label', { split: trailing !== undefined }]}
>
	<span>{@render children()}</span>
	{#if trailing}
		{@render trailing()}
	{/if}
</svelte:element>

<style>
	.section-label {
		font-family: var(--main-font);
		font-size: 0.85em;
		font-weight: 700;
		opacity: 0.65;
		margin: var(--section-label-margin, 0);
		padding: var(--section-label-padding, 0);
	}

	.split {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 0.5em;
	}
</style>
