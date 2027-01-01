<script lang="ts">
	import type { OwnAnswerProps } from '$lib/question-types/common/player/types';
	import Words from '$lib/question-types/common/player/Words.svelte';
	import { isolate } from '$lib/util';

	let { slide }: OwnAnswerProps<'Ideas'> | OwnAnswerProps<'Votes'> | OwnAnswerProps<'Brainstorm'> =
		$props();

	let own = $derived(slide.phase === 'Open' ? slide.task : slide.outcome);
</script>

{#snippet ideas(texts: string[])}
	<Words text={texts.map(isolate).join(' · ')} />
{/snippet}
{#if own.kind === 'Ideas'}
	{@render ideas(own.given ?? [])}
{:else if own.kind === 'Votes'}
	{#each own.given ?? [] as picked (picked)}
		<p data-keep="idea-{picked}"><bdi>{own.ideas[picked]}</bdi></p>
	{/each}
{:else if own.ideas !== null}
	{@render ideas(own.ideas)}
{:else}
	{#each own.votes ?? [] as idea, index (index)}
		<p><bdi>{idea}</bdi></p>
	{/each}
{/if}
