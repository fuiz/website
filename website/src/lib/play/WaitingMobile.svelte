<script lang="ts">
	import FeedbackSign from '$lib/feedback/FeedbackSign.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import PlayerLayout from '$lib/question-types/common/player/PlayerLayout.svelte';

	let {
		name
	}: {
		name: string;
	} = $props();
</script>

<PlayerLayout {name} centered leaves>
	<div data-appear>
	<FeedbackSign variant="waiting-host" captionMaxWidth="16ch">
		{m.waiting_host()}
	</FeedbackSign>
	</div>
</PlayerLayout>
