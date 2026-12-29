<script lang="ts">
	import { expoOut } from 'svelte/easing';
	import { Tween } from 'svelte/motion';
	import { formatNumber } from '$lib/numbers';

	let {
		value,
		from = value,
		duration,
		delay
	}: { value: number; from?: number; duration: number; delay: number } = $props();

	// svelte-ignore state_referenced_locally
	const shown = new Tween(from, { duration, delay, easing: expoOut });

	$effect(() => {
		shown.target = value;
	});
</script>

<div>{formatNumber(Math.round(shown.current))}</div>
