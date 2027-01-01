<script lang="ts">
	import { expoOut } from 'svelte/easing';
	import { prefersReducedMotion, Tween } from 'svelte/motion';
	import type { EasingFunction } from 'svelte/transition';
	import { formatNumber } from '$lib/language/numbers';

	let {
		value,
		from = value,
		duration,
		delay,
		easing = expoOut
	}: {
		value: number;
		from?: number;
		duration: number;
		delay: number;
		easing?: EasingFunction;
	} = $props();

	// svelte-ignore state_referenced_locally
	const shown = new Tween(from, { easing });

	$effect(() => {
		void shown.set(value, prefersReducedMotion.current ? { duration: 0 } : { duration, delay });
	});
</script>

<div>{formatNumber(Math.round(shown.current))}</div>
