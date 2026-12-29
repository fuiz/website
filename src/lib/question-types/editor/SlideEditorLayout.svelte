<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		media,
		title,
		children
	}: {
		media?: Snippet;
		title?: Snippet;
		children?: Snippet;
	} = $props();

	let editor = $state<HTMLElement>();

	/** From the question on to its first answer. */
	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter' || event.isComposing) return;
		event.preventDefault();
		const fields = ['textarea', 'input:not([type=checkbox])'].map((field) =>
			editor?.querySelector<HTMLElement>(`:scope > :not(.header) ${field}`)
		);
		(fields[0] ?? fields[1])?.focus();
	}
</script>

<div class="editor" bind:this={editor}>
	<div class="header">
		<!-- Only listens to the field inside -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="title-cell" {onkeydown}>{@render title?.()}</div>
		<div class="media-cell">{@render media?.()}</div>
	</div>
	{@render children?.()}
</div>

<style>
	.editor {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 0.6em;
		padding: 0.6em 0.4em 0.4em;
		align-items: center;
		justify-content: space-between;
	}

	.header {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		width: 100%;
		max-width: 32ch;
	}

	/* A large screen has the height for a picture worth looking at. */
	@media (min-width: 900px) and (min-height: 850px) {
		.header {
			max-width: 60dvh;
			--image-max-height: 36dvh;
		}

		.title-cell {
			max-width: 32ch;
			margin-inline: auto;
		}
	}

	.title-cell {
		width: 100%;
		text-align: center;
	}

	.media-cell {
		display: flex;
		justify-content: center;
		width: 100%;
	}
</style>
