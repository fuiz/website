<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import AnswersLayout from '$lib/question-types/common/host/AnswersLayout.svelte';
	import type { AnswersProps } from '$lib/question-types/common/host/types';
	import WritingPrompt from '$lib/question-types/common/host/WritingPrompt.svelte';

	let { bindableGameInfo = $bindable(), task, ...shared }: AnswersProps<'FreeText'> = $props();

	let { mode, max_entries } = $derived(task);
</script>

<AnswersLayout
	bind:bindableGameInfo
	{...shared}
>
	<WritingPrompt>
		{#if mode === 'WordCloud'}
			{max_entries > 1 ? m.word_cloud_host_hint({ count: max_entries }) : m.word_cloud_host_hint_one()}
		{:else}
			{m.open_ended_host_hint()}
		{/if}
	</WritingPrompt>
</AnswersLayout>
