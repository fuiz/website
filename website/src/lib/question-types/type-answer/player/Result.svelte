<script lang="ts">
	import Result from '$lib/question-types/common/player/Result.svelte';
	import type { ResultProps } from '$lib/question-types/common/player/types';

	let { outcome, ...shared }: ResultProps<'TypeAnswer'> = $props();
</script>

<Result {...shared}>
	{#snippet correctAnswer()}
		{#each outcome.answers as answer, i (i)}
			<p><bdi>{answer}</bdi></p>
		{/each}
	{/snippet}
</Result>
