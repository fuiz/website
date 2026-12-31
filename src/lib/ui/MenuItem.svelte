<script lang="ts">
	import type { Component } from 'svelte';

	/** Something to do, in a menu */
	let {
		label,
		icon: Icon,
		hint,
		danger = false,
		disabled = false,
		onclick
	}: {
		label: string;
		icon?: Component | undefined;
		/** A few words more, under it */
		hint?: string | undefined;
		danger?: boolean | undefined;
		disabled?: boolean | undefined;
		onclick: () => void;
	} = $props();
</script>

<button type="button" class={{ danger }} {disabled} {onclick}>
	{#if Icon}
		<span class="icon"><Icon height="1.25em" width="1.25em" /></span>
	{/if}
	<span class="words">
		<span class="label">{label}</span>
		{#if hint}<span class="hint">{hint}</span>{/if}
	</span>
</button>

<style>
	button {
		appearance: none;
		display: flex;
		align-items: center;
		gap: 0.6em;
		box-sizing: border-box;
		width: 100%;
		padding: 0.3em;
		padding-inline-end: 0.9em;
		border: none;
		border-radius: 0.6em;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		white-space: nowrap;
		cursor: pointer;
	}

	.icon {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.1em;
		height: 2.1em;
		border-radius: 0.45em;
		background: var(--hover);
		transition:
			background-color var(--quick) var(--ease-out),
			color var(--quick) var(--ease-out);
	}

	.words {
		min-width: 0;
		display: flex;
		flex-direction: column;
		line-height: 1.25;
	}

	.label {
		overflow: hidden;
		text-overflow: ellipsis;
		font-weight: 600;
	}

	.hint {
		font-size: 0.8em;
		color: var(--on-surface-variant);
	}

	button:where(:hover, :focus-visible):not(:disabled) {
		background: var(--hover);
	}

	button:where(:hover, :focus-visible):not(:disabled) .icon {
		background: var(--on-surface);
		color: var(--surface);
	}

	button:focus-visible {
		outline: 2px solid var(--on-surface);
		outline-offset: -2px;
	}

	button:disabled {
		opacity: 0.4;
		cursor: default;
	}

	.danger {
		color: var(--danger);
	}

	.danger .icon {
		background: color-mix(in srgb, var(--danger) 14%, transparent);
	}

	button.danger:where(:hover, :focus-visible):not(:disabled) .icon {
		background: var(--danger);
	}
</style>
