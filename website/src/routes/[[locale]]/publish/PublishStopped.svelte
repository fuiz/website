<script lang="ts">
	import { onMount } from 'svelte';
	import QuizInTheWay, { type InTheWay } from './QuizInTheWay.svelte';

	/** For a quiz that can't be published whatever is filled in: why not, and the quiz to blame. */
	let { heading, text, quiz }: { heading: string; text: string; quiz: InTheWay } = $props();

	let title = $state<HTMLElement>();

	// It takes the place of the form, so it is what to read, and hear, next
	onMount(() => title?.focus());
</script>

<div class="card">
	<h1 bind:this={title} tabindex="-1">{heading}</h1>
	<p>{text}</p>
	<div class="quiz"><QuizInTheWay {quiz} /></div>
</div>

<style>
	.card {
		box-sizing: border-box;
		width: min(100%, 36em);
		margin-inline: auto;
		padding: 1.6em;
		border-radius: 0.9em;
		background: var(--surface-raised);
		box-shadow: var(--raised-shadow);
	}

	h1 {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: 1.5em;
		line-height: 1.2;
		text-wrap: balance;
		outline: none;
	}

	p {
		margin: 0.5em 0 0;
		line-height: 1.45;
		text-wrap: pretty;
	}

	.quiz {
		margin-top: 1.3em;
		padding-top: 1.3em;
		border-top: 1px solid color-mix(in srgb, var(--on-surface) 14%, transparent);
	}

	/* The form was there a moment ago */
	@media (prefers-reduced-motion: no-preference) {
		.card {
			animation: appear 0.25s var(--ease-out);
		}
	}

	@keyframes appear {
		from {
			opacity: 0;
			transform: translateY(0.5em);
		}
	}

	@media (width <= 43.75rem) {
		.card {
			padding: 1.2em;
		}
	}
</style>
