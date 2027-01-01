<script lang="ts">
	import { placed } from '$lib/feedback/recap/replyParts';
	import Result from '$lib/question-types/common/player/Result.svelte';
	import type { ResultProps } from '$lib/question-types/common/player/types';
	import { symbolsFrom } from '../shared/symbolsFrom';
	import OrderTiles from './OrderTiles.svelte';

	let { outcome, ...shared }: ResultProps<'Order'> = $props();

	let { items, shown, given } = $derived(outcome);
</script>

<Result
	{...shared}
	order={given === null ? undefined : placed(given, items)}
	symbols={symbolsFrom(shown, items)}
>
	{#snippet correctAnswer()}
		<OrderTiles {items} {shown} />
	{/snippet}
</Result>
