<script lang="ts">
	import { previewOf } from '$lib/question-types/preview';
	import { getBody, type IdlessSlide } from '$lib/types';

	let {
		slide,
		showAnswers
	}: {
		slide: IdlessSlide;
		/** Whether to reveal the answer key. Opinion and info slides have none. */
		showAnswers: boolean;
	} = $props();

	let Preview = $derived(previewOf(slide));
</script>

<Preview slide={getBody(slide)} {showAnswers} />
