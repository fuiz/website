<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';

	let {
		value = $bindable(),
		min,
		max,
		children,
		onchange
	}: {
		value: number;
		min: number;
		max: number;
		children?: Snippet;
		onchange?: (value: number) => void;
	} = $props();

	const id = $props.id();

	function set(n: number) {
		if (n < min || n > max) return;
		value = n;
		onchange?.(n);
	}
</script>

<!-- At its limit a button is only said to be off: one that really is would drop the keyboard's
     focus in the middle of pressing it. -->
<div class="group">
	<span class="label" id="{id}-label">{@render children?.()}</span>
	<div class="stepper" role="group" aria-labelledby="{id}-label">
		<button
			type="button"
			aria-disabled={value <= min}
			aria-label={m.decrease()}
			onclick={() => set(value - 1)}>−</button
		>
		<span class="value" role="status">{value}</span>
		<button
			type="button"
			aria-disabled={value >= max}
			aria-label={m.increase()}
			onclick={() => set(value + 1)}>+</button
		>
	</div>
</div>

<style>
	.group {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.8em;
	}

	.label {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 0.5em;
	}

	/* Only the words give way when the row is short of room. */
	.label :global(svg) {
		flex: none;
	}

	.stepper {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
	}

	.stepper button {
		appearance: none;
		background: var(--surface);
		font: inherit;
		color: inherit;
		font-family: var(--alternative-font);
		font-weight: 800;
		border: 1px solid var(--outline);
		width: 1.7em;
		height: 1.7em;
		border-radius: 999px;
		cursor: pointer;
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.stepper button[aria-disabled='true'] {
		opacity: 0.3;
		cursor: default;
	}

	.value {
		font-family: var(--alternative-font);
		font-weight: 800;
		min-width: 1.2em;
		text-align: center;
	}
</style>
