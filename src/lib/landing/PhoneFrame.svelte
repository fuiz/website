<script lang="ts">
	import type { Snippet } from 'svelte';
	import FitText from '$lib/ui/FitText.svelte';

	/** A player's phone, as a picture: the question, and the answers below it. */
	let { question, children }: { question: string; children: Snippet } = $props();
</script>

<div class="phone">
	<!-- Said by the big screen already -->
	<div class="question" dir="auto" aria-hidden="true"><FitText text={question || ' '} contained={false} /></div>
	<div class="answers">{@render children()}</div>
</div>

<style>
	.phone {
		--body: var(--palette-dark);
		box-sizing: border-box;
		min-width: 0;
		height: 100%;
		display: flex;
		flex-direction: column;
		padding: 0.45em;
		border: 0.28em solid var(--body);
		border-radius: 1.6em;
		background: var(--surface);
		container-type: size;
		line-height: 1.25;
	}

	/* Its dark edge would be lost on a dark page. */
	@media screen and (prefers-color-scheme: dark) {
		:global(html:not([data-theme='light'])) .phone {
			--body: color-mix(in srgb, var(--on-surface) 38%, var(--surface));
		}
	}

	@media screen {
		:global(html[data-theme='dark']) .phone {
			--body: color-mix(in srgb, var(--on-surface) 38%, var(--surface));
		}
	}

	.question {
		--fit-width: 88cqw;
		--fit-height: 24cqh;
		--fit-max: 1em;
		--fit-min: 0.6em;
		padding: 0.8em 0.2em 0.7em;
		font-weight: 600;
		text-wrap: balance;
	}

	.answers {
		flex: 1;
		min-height: 0;
	}
</style>
