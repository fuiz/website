<script lang="ts">
	import type { OwnAnswerProps } from '$lib/question-types/common/player/types';
	import OrderTiles from './OrderTiles.svelte';

	let { slide }: OwnAnswerProps<'Order'> = $props();

	let { given } = $derived(slide.phase === 'Open' ? slide.task : slide.outcome);
	let shown = $derived(slide.phase === 'Open' ? slide.task.items : slide.outcome.shown);
</script>

<OrderTiles items={given ?? []} {shown} mine />
