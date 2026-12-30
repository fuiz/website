<script lang="ts">
	import TextAnswerButton from '$lib/game/TextAnswerButton.svelte';
	import * as m from '$lib/paraglide/messages.js';

	const answers = [m.example_koala(), m.example_cat(), m.example_sloth(), m.example_bat()];
</script>

<div class="shown answers" inert>
	{#each answers as text, index (index)}
		<TextAnswerButton {index} answerText={text} correct={index === 0} />
	{/each}
</div>

<style>
	.shown.answers {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5em;
		padding: 1em;
	}
</style>
