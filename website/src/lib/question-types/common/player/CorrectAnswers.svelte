<script lang="ts">
	import { correctAnswersOf } from '$lib/question-types/player';
	import { getBody, type Slide } from '$lib/types';

	let { slide }: { slide: Slide } = $props();

	let Answers = $derived(correctAnswersOf(slide));
</script>

<Answers slide={getBody(slide)} />
