<script lang="ts">
	import type { FullAutoFill } from 'svelte/elements';
	import * as m from '$lib/paraglide/messages.js';
	import ErrorOutline from '~icons/material-symbols/error-outline';
	import { fitting } from './oneLineField';

	let {
		id,
		placeholder,
		hint = undefined,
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
		/** Names the field: sits inside it while empty, on its border once filled. */
		placeholder: string;
		/** An example of what to type. Shown while empty, with the name already on the border. */
		hint?: string;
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

<div>
	<input
		class={{ 'show-invalid': showInvalid, hinted: hint !== undefined }}
		{id}
		name={id}
		{autocomplete}
		type="text"
		dir="auto"
		style:--tt={textTransform}
		{required}
		{disabled}
		{readonly}
		placeholder={hint ?? ''}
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
	<label for={id}>{placeholder}</label>
	<div id="error">
		<ErrorOutline height="1.2em" title={m.length_too_short()} />
	</div>
</div>

<style>
	div {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	label {
		text-align: center;
		color: color-mix(in srgb, currentColor 68%, transparent);
		padding: 0 8px;
		position: absolute;
		pointer-events: none;
		border-radius: 5px 5px 0 0;
		top: 50%;
		transform: translateY(-50%);
		line-height: 10px;
		white-space: nowrap;
		transform-origin: top;
		transition:
			top var(--quick) var(--ease-out),
			transform var(--quick) var(--ease-out);
	}

	input:is(:global(:not(:placeholder-shown), :focus, :active)) + label,
	input.hinted + label {
		top: 0;
		/* Covers the border behind the label, so it has to match what the field sits on.
		   A parent on a different surface sets `--label-bg`. */
		background: var(--label-bg, var(--surface));
		/* One transform rather than `scale` plus `transform`: the production CSS minifier
		   drops a separate `scale` next to a `transform`. */
		transform: scale(0.75) translateY(-50%);
	}

	input::placeholder {
		color: color-mix(in srgb, currentColor 68%, transparent);
		opacity: 1;
	}

	#error {
		display: none;
	}

	input.show-invalid:invalid {
		padding-inline-end: 1.8em;

		& ~ #error {
			color: var(--primary-ink);
			display: flex;
			justify-content: center;
			align-items: center;
			position: absolute;
			bottom: 0;
			top: 0;
			inset-inline-end: 0.4em;
		}
	}

	input:focus + label {
		color: var(--primary-ink);
	}

	input {
		background: none;
		border: 1px solid var(--outline);
		border-radius: 0.7em;
		width: 100%;
		color: inherit;
		box-sizing: border-box;
		font: inherit;
		text-align: center;
		text-transform: var(--tt);
		padding: 8px 5px;
		resize: none;
		text-overflow: ellipsis;
		transition: border-color var(--quick) var(--ease-out);
	}

	input:disabled {
		border-style: dashed;
		background: var(--surface-container-low);
		color: var(--on-surface-variant);
		cursor: not-allowed;
	}

	input:focus {
		outline: none;
		border-color: var(--primary-ink);
	}
</style>
