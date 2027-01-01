<script lang="ts">
	import { parseNumber, writeNumber } from '$lib/text/typing';
	import Textfield from './Textfield.svelte';

	/**
	 * A number edited as text. What is being typed stays as typed, since on the way to `-0.5`
	 * it isn't a number yet, and the value follows whenever it is one.
	 */
	let {
		id,
		label,
		value = $bindable(),
		signed = false
	}: {
		id: string;
		label: string;
		value: number;
		/** Whether it can be below zero. The number pad of an iPhone has no minus. */
		signed?: boolean;
	} = $props();

	let draft = $state<string>();
</script>

<div class="field" onfocusout={() => (draft = undefined)}>
	<Textfield
		{id}
		placeholder={label}
		name="above"
		required={false}
		disabled={false}
		inputmode={signed ? 'text' : 'decimal'}
		bind:value={
			() => draft ?? writeNumber(value),
			(text) => {
				draft = text;
				const number = parseNumber(text ?? '');
				if (number !== undefined) value = number;
			}
		}
	/>
</div>

<style>
	.field {
		min-width: 0;
	}
</style>
