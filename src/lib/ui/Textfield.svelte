<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { FullAutoFill } from 'svelte/elements';
	import * as m from '$lib/paraglide/messages.js';
	import ErrorOutline from '~icons/ui/error';
	import { fitting } from './oneLineField';
	import SectionLabel from './SectionLabel.svelte';

	let {
		id,
		placeholder,
		name = 'inside',
		hint = undefined,
		centered = false,
		leading = undefined,
		required,
		disabled,
		readonly = false,
		value = $bindable(),
		textTransform = '',
		autocomplete = 'off',
		maxLength = undefined,
		maxBytes = undefined,
		minLength = undefined,
		showInvalid = true,
		inputmode = undefined,
		enterkeyhint = undefined,
		literal = false
	}: {
		id: string;
		/** Names the field. */
		placeholder: string;
		/**
		 * Where the name is: inside the field while that is empty, or always there above or beside
		 * it, for a field that its text doesn't tell from its neighbours.
		 */
		name?: 'inside' | 'above' | 'beside';
		/** An example of what to type, shown while it is empty. */
		hint?: string;
		centered?: boolean;
		/** A picture ahead of the text */
		leading?: Snippet;
		required: boolean;
		disabled: boolean;
		/** Can't be changed for now, but keeps the focus and a phone's keyboard. */
		readonly?: boolean;
		value: string | undefined;
		textTransform?: string;
		autocomplete?: FullAutoFill | null;
		maxLength?: number;
		/** The most the game server takes, where it counts bytes: Arabic has two to a letter. */
		maxBytes?: number;
		minLength?: number;
		showInvalid?: boolean;
		inputmode?: 'text' | 'search' | 'none' | 'tel' | 'url' | 'email' | 'numeric' | 'decimal';
		/** What a phone's keyboard says on its Enter key. */
		enterkeyhint?: 'send' | 'go' | 'search' | 'done' | 'next';
		/** Takes what is typed as it is: the browser neither corrects nor underlines it. */
		literal?: boolean;
	} = $props();
</script>

<div class={['field', name]}>
	{#if name === 'inside'}
		<label class="sr-only" for={id}>{placeholder}</label>
	{:else}
		<div class="name"><SectionLabel as="label" for={id}>{placeholder}</SectionLabel></div>
	{/if}
	<div class="box">
		{#if leading}<span class="leading">{@render leading()}</span>{/if}
		<input
			class={['text-box', { 'show-invalid': showInvalid, centered }]}
			{id}
			name={id}
			{autocomplete}
			type="text"
			dir="auto"
			style:--tt={textTransform}
			{required}
			{disabled}
			{readonly}
			placeholder={hint ?? (name === 'inside' ? placeholder : undefined)}
			{@attach fitting(maxBytes)}
			bind:value
			maxlength={maxLength}
			minlength={minLength}
			{inputmode}
			{enterkeyhint}
			spellcheck={literal ? false : undefined}
			autocapitalize={literal ? 'off' : undefined}
			autocorrect={literal ? 'off' : undefined}
		/>
		<div class="error">
			<ErrorOutline height="1.2em" title={m.length_too_short()} />
		</div>
	</div>
</div>

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: 0.2em;
		min-width: 0;
	}

	.beside {
		flex-direction: row;
		align-items: center;
		gap: 0.5em;
	}

	.beside .name {
		min-width: var(--name-width, 0);
	}

	.box {
		position: relative;
		display: flex;
		flex: 1;
		min-width: 0;
	}

	input {
		width: 100%;
		min-width: 0;
		padding: 0.35em 0.7em;
		font: inherit;
		font-weight: var(--field-weight, inherit);
		text-align: start;
		text-transform: var(--tt);
		text-overflow: ellipsis;
	}

	input::placeholder {
		font-weight: normal;
		text-transform: none;
	}

	input.centered {
		text-align: center;
	}

	.leading {
		position: absolute;
		inset-block: 0;
		inset-inline-start: 0.75em;
		display: flex;
		align-items: center;
		opacity: 0.68;
		pointer-events: none;
	}

	/* The text's own direction can be another than the page's, but the picture stays put. */
	.box:has(.leading):dir(ltr) input {
		padding-left: 2.3em;
	}

	.box:has(.leading):dir(rtl) input {
		padding-right: 2.3em;
	}

	.error {
		display: none;
	}

	input.show-invalid:invalid {
		padding-inline: 1.8em;

		& ~ .error {
			position: absolute;
			inset-block: 0;
			inset-inline-end: 0.5em;
			display: flex;
			align-items: center;
			color: var(--primary-ink);
		}
	}
</style>
