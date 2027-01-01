<script lang="ts">
	import { cardSize } from '$lib/game/ResponseList.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import AnswersLayout from '$lib/question-types/common/host/AnswersLayout.svelte';
	import type { AnswersProps } from '$lib/question-types/common/host/types';
	import Board from './Board.svelte';

	let { bindableGameInfo = $bindable(), task, ...shared }: AnswersProps<'Votes'> = $props();

	let { ideas, max_votes } = $derived(task);

	/** Nobody can give more votes than there are ideas; phones say the same. */
	let votes = $derived(Math.min(max_votes, ideas.length));

	let responses = $derived(ideas.map((idea) => ({ text: idea })));
</script>

<AnswersLayout
	bind:bindableGameInfo
	{...shared}
	media={undefined}
	smallest={cardSize(responses.length)}
>
	<Board {responses} note={m.brainstorm_vote_hint({ count: votes })} />
</AnswersLayout>
