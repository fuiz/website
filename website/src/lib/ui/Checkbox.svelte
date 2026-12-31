<script lang="ts">
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { scale } from 'svelte/transition';
	import * as m from '$lib/paraglide/messages.js';
	import Check from '~icons/ui/check';

	let {
		value = $bindable(),
		color = undefined,
		attention = false,
		label = undefined
	}: {
		value: boolean;
		color?: string;
		attention?: boolean;
		/** What it is checked for, which stays the same either way */
		label?: string;
	} = $props();

	let duration = $derived(prefersReducedMotion.current ? 0 : 200);
</script>

<button
	class="root"
	role="checkbox"
	aria-checked={value}
	type="button"
	aria-label={label}
	title={value ? m.marked_as_correct() : m.marked_as_wrong()}
	style:--fill={color ?? 'var(--btn-bg, var(--primary))'}
	onclick={() => (value = !value)}
>
	<span class={['box', { on: value, attention: attention && !value }]}>
		{#if value}
			<span
				class="fill"
				in:scale={{ easing: cubicOut, duration, start: 0.5 }}
				out:scale={{ easing: cubicOut, duration: duration / 2, start: 0.5 }}
			>
				<Check height="100%" width="100%" />
			</span>
		{/if}
	</span>
</button>

<style>
	.root {
		height: 100%;
		aspect-ratio: 1 / 1;
		padding: 0;
		background: transparent;
		width: auto;
		box-sizing: border-box;
		font: inherit;
		color: inherit;
		border: none;
	}

	.box {
		position: relative;
		display: block;
		height: 100%;
		width: auto;
		aspect-ratio: 1 / 1;
		background: var(--fill);
		transition: background-color var(--quick) var(--ease-out);
		border: 0.12em solid currentcolor;
		border-radius: 50%;
		overflow: hidden;
		box-sizing: border-box;
	}

	.box.on {
		background: currentcolor;
	}

	/* Laid over the box: inside it, Safari makes the box as wide as a drawing without a size. */
	.fill {
		position: absolute;
		inset: 0;
		padding: 0.05em;
		box-sizing: border-box;
		color: var(--fill);
	}

	.fill > :global(svg) {
		display: block;
	}

	/* Twice, to be noticed; it doesn't go on while the question is being written */
	.attention {
		animation: heartbeat 600ms ease-in-out 4 alternate;
	}

	@media (prefers-reduced-motion: reduce) {
		.attention {
			animation: none;
		}
	}

	@keyframes heartbeat {
		50% {
			transform: scale(1);
		}

		to {
			transform: scale(0.8);
		}
	}
</style>
