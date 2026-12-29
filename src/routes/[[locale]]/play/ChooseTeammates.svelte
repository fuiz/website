<script lang="ts">
	import { carryOver } from '$lib/animation/carryOver.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import PlayerLayout from '$lib/question-types/player/PlayerLayout.svelte';
	import Chip from '$lib/ui/Chip.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';

	let {
		name,
		selected,
		suggestions,
		notFound = false,
		ownName = '',
		max_selection,
		onsearch,
		ondeselect
	}: {
		name: string;
		selected: string[];
		suggestions: string[];
		/** Whether the last search matched nobody. */
		notFound?: boolean;
		/** The searching player, whom the search leaves out. */
		ownName?: string;
		max_selection: number;
		onsearch: (query: string) => void;
		ondeselect: (name: string) => void;
	} = $props();

	let query = $state('');
	/** What was last searched for, which the server's reply is about. */
	let searched = $state('');

	/** Whether the server still has to say what came of a search. */
	let asked = false;

	function ask(value: string) {
		searched = value;
		asked = true;
		noteKeyboard();
		onsearch(value);
	}

	function submitSearch() {
		const value = query.trim();
		if (value.length === 0) return;
		ask(value);
	}

	let foundSelf = $derived(
		searched !== '' && ownName.toLowerCase().startsWith(searched.toLowerCase())
	);

	let screen = $state<HTMLElement>();

	// A name picked goes from the list to the ones chosen.
	carryOver(
		() => selected.join('\n'),
		() => 'teammates',
		() => screen
	);

	// The button that had the focus goes with the name, which would leave a keyboard at the
	// top of the page. A finger needs no focus, and would get the phone's keyboard instead.
	let byKeyboard = false;

	function noteKeyboard() {
		byKeyboard = document.activeElement?.matches(':focus-visible') ?? false;
	}

	function remove(teammate: string) {
		noteKeyboard();
		ondeselect(teammate);
	}

	// Found and chosen, so the field is free for the next name. A name nobody has stays,
	// to be corrected, and so does one half typed when the phone comes back to the game.
	// svelte-ignore state_referenced_locally
	let before = selected;
	$effect(() => {
		void suggestions;
		const chosen = selected !== before;
		if (chosen && asked && selected.length >= before.length) query = '';
		if (chosen && byKeyboard) {
			(screen?.querySelector('input') ?? screen?.querySelector<HTMLElement>('.note'))?.focus();
		}
		if (chosen) byKeyboard = false;
		asked = false;
		before = selected;
	});
</script>

<PlayerLayout {name} centered leaves>
	<div class="screen" bind:this={screen}>
		<div class="content">
			<div class="above">
			<h1 data-spoken data-keep="heading">{m.choose_teammates()}</h1>
			<div class="advice" data-spoken data-keep="advice">{m.choose_teammates_desc()}</div>

			{#if selected.length > 0}
				<div class="chips">
					{#each selected as teammate (teammate)}
						<span class="chosen" data-spoken data-keep={`mate:${teammate}`} data-appear>
							<Chip
								selected
								removable
								ariaLabel={m.remove_teammate({ name: teammate })}
								onclick={() => remove(teammate)}
							>
								<bdi>{teammate}</bdi>
							</Chip>
						</span>
					{/each}
				</div>
			{/if}
			</div>

			{#if selected.length < max_selection}
				<form
					class="search-form"
					onsubmit={(e) => {
						e.preventDefault();
						submitSearch();
					}}
				>
					<Textfield
						id="teammate-search"
						placeholder={m.type_teammate_name()}
						autocomplete="off"
						required={false}
						showInvalid={false}
						disabled={false}
						bind:value={query}
					/>
					<FancyButton type="submit" disabled={query.trim().length === 0}>
						<span class="action">{m.search()}</span>
					</FancyButton>
				</form>
				<div class="below">
				{#if notFound && query.trim() === searched}
					<div class="note" data-spoken>{foundSelf ? m.teammate_is_you() : m.teammate_not_found()}</div>
				{/if}

				{#if suggestions.length > 0}
					<div class="suggestions">
						{#each suggestions as suggestion (suggestion)}
							<button
								class="suggestion"
								type="button"
								onclick={() => ask(suggestion)}
							>
								<bdi data-spoken data-keep={`mate:${suggestion}`}>{suggestion}</bdi>
							</button>
						{/each}
					</div>
				{/if}
				</div>
			{:else}
				<!-- Everyone is chosen, and nothing left to do -->
				<div class="below">
					<div class="note" data-spoken tabindex="-1">{m.waiting_host()}</div>
				</div>
			{/if}
		</div>
	</div>
</PlayerLayout>

<style>
	/* As much room above the field as below it, so names found or chosen move neither the
	   field nor the button. */
	.above {
		flex: 1 1 5em;
		justify-content: flex-end;
	}

	.below {
		flex: 1 1 0;
	}

	.above,
	.below {
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 100%;
		gap: 1em;
	}

	.note,
	.suggestions {
		animation: appear var(--appear) var(--ease-out);
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
	}

	.content {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 1em;
		padding: 1em;
		box-sizing: border-box;
		max-width: 24em;
		width: 100%;
		margin-inline: auto;
		/* The screen scrolls rather than squeezing it */
		min-height: 100%;
		height: max-content;
	}

	/* The screen scrolls, not a box in the middle of it. */
	.screen {
		width: 100%;
		height: 100%;
		overflow-y: auto;
	}

	.note:focus {
		outline: none;
	}

	.note {
		color: var(--on-surface-variant);
		text-wrap: balance;
	}

	h1 {
		margin: 0;
		font-weight: bold;
		font-family: var(--alternative-font);
		/* With the browser's text at its largest, a long word still fits a phone. */
		font-size: min(1.5em, 8.5vw);
		line-height: 1.2;
		text-wrap: balance;
	}

	.chosen {
		display: flex;
		max-width: 100%;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5em;
		justify-content: center;
	}

	.search-form {
		display: flex;
		flex-direction: column;
		width: 100%;
		gap: 0.6em;
		font-size: 1.2em;
	}

	/* Never wraps, so with large text it would be wider than the field. */
	.search-form :global(label) {
		font-size: min(1em, 5vw);
	}

	.action {
		font-family: var(--alternative-font);
		font-size: min(1em, 7.5vw);
	}

	.suggestions {
		display: flex;
		flex-direction: column;
		width: 100%;
		gap: 0.3em;
	}

	.suggestion {
		background: var(--surface-container-high);
		border: none;
		padding: 0.6em 0.8em;
		border-radius: 0.6em;
		font-family: inherit;
		font-size: 1.2em;
		color: inherit;
		text-align: start;
		cursor: pointer;
		/* The same height whatever script the name is in. */
		line-height: 1.25;
		overflow-wrap: anywhere;
	}

	.suggestion:hover {
		background-image: linear-gradient(var(--hover), var(--hover));
	}

	.suggestion:focus-visible {
		outline: 2px solid var(--primary-ink);
		outline-offset: 2px;
	}

	/* A phone on its side with its keyboard up: the field comes first. */
	@media (max-height: 17em) {
		.content,
		.above {
			gap: 0.5em;
		}

		.content {
			padding-block: 0.3em;
		}

		h1 {
			font-size: 1.1em;
		}

		.advice {
			display: none;
		}

		.search-form {
			display: grid;
			grid-template-columns: 1fr auto;
			align-items: center;
		}
	}
</style>
