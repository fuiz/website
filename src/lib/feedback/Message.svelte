<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fade } from 'svelte/transition';

	let {
		message,
		icon,
		action,
		background,
		color
	}: {
		/** One line, or several shown as a list */
		message: string | string[];
		icon: Snippet;
		/** Something to do about it, at the end of the box */
		action?: Snippet;
		background: string;
		color: string;
	} = $props();
</script>

{#if typeof message === 'string' ? message : message.length}
	<div
		class={['message', { list: typeof message !== 'string' && message.length > 1 }]}
		in:fade={{ duration: 150 }}
		style:--bg={background}
		style:--fg={color}
	>
		{@render icon()}
		{#if typeof message === 'string' || message.length === 1}
			<div class="text">{typeof message === 'string' ? message : message[0]}</div>
		{:else}
			<ul class="text">
				{#each message as line, i (i)}
					<li>{line}</li>
				{/each}
			</ul>
		{/if}
		{@render action?.()}
	</div>
{/if}

<style>
	.message {
		width: 100%;
		display: flex;
		align-items: center;
		padding: 5px 10px;
		box-sizing: border-box;
		border-radius: 0.7em;
		gap: 10px;
		font-weight: bold;
		background: var(--bg);
		color: var(--fg);
		word-wrap: anywhere;
	}

	.text {
		flex: 1;
		text-align: center;
	}

	/* Several lines read as a list, from the start of the line */
	.list {
		align-items: flex-start;
		padding-block: 8px;
	}

	ul.text {
		margin: 0;
		padding: 0;
		list-style: none;
		text-align: start;
		display: flex;
		flex-direction: column;
		gap: 0.25em;
	}
</style>
