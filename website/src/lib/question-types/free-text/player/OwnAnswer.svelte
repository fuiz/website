<script lang="ts">
	import type { OwnAnswerProps } from '$lib/question-types/common/player/types';
	import Words from '$lib/question-types/common/player/Words.svelte';
	import { isolate } from '$lib/util';

	let { slide }: OwnAnswerProps<'FreeText'> = $props();

	let { given } = $derived(slide.phase === 'Open' ? slide.task : slide.outcome);
</script>

<Words text={(given ?? []).map(isolate).join(' · ')} />
