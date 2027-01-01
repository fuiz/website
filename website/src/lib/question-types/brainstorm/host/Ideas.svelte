<script lang="ts">
	import { cardSize } from '$lib/game/ResponseList.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import AnswersLayout from '$lib/question-types/common/host/AnswersLayout.svelte';
	import type { AnswersProps } from '$lib/question-types/common/host/types';
	import Bulb from '~icons/ui/bulb';
	import Board from './Board.svelte';

	// The collection half of a brainstorm: ideas land on the board live as
	// players send them, so the room can see it filling up.
	let { bindableGameInfo = $bindable(), task, ...shared }: AnswersProps<'Ideas'> = $props();

	let responses = $derived(task.ideas.map((idea) => ({ text: idea })));
</script>

<AnswersLayout
	bind:bindableGameInfo
	{...shared}
	media={undefined}
	smallest={cardSize(responses.length)}
>
	<Board {responses} emptyMessage={m.waiting_for_ideas()} emptyIcon={Bulb} />
</AnswersLayout>
