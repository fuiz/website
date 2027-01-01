<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import AnswersLayout from '$lib/question-types/common/host/AnswersLayout.svelte';
	import type { AnswersProps } from '$lib/question-types/common/host/types';
	import WritingPrompt from '$lib/question-types/common/host/WritingPrompt.svelte';

	let {
		bindableGameInfo = $bindable(),
		task: _task,
		...shared
	}: AnswersProps<'TypeAnswer'> = $props();
</script>

<AnswersLayout bind:bindableGameInfo {...shared}>
	<WritingPrompt>{m.open_ended_host_hint()}</WritingPrompt>
</AnswersLayout>
