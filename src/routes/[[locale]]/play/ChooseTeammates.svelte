<script lang="ts">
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

	function submitSearch() {
		const value = query.trim();
		if (value.length === 0) return;
		searched = value;
		onsearch(value);
	}

	function pickSuggestion(suggestion: string) {
		searched = suggestion;
		onsearch(suggestion);
	}

	let foundSelf = $derived(
		searched !== '' && ownName.toLowerCase().startsWith(searched.toLowerCase())
	);

	let screen = $state<HTMLElement>();

	// The button that had the focus goes with the name, which would leave a keyboard at the
	// top of the page. A finger needs no focus, and would get the phone's keyboard instead.
	let byKeyboard = false;

	function remove(teammate: string) {
		byKeyboard = document.activeElement?.matches(':focus-visible') ?? false;
		ondeselect(teammate);
	}

	// Found and chosen, so the field is free for the next name. A name nobody has stays,
	// to be corrected.
	// svelte-ignore state_referenced_locally
	let before = selected;
	$effect(() => {
		if (selected === before) return;
		// The same number for someone who was chosen already
		if (selected.length >= before.length) query = '';
		else if (byKeyboard) screen?.querySelector('input')?.focus();
		before = selected;
	});
</script>

<PlayerLayout {name} centered>
	<div class="screen" bind:this={screen}>
		<div class="content">
			<h1 data-spoken>{m.choose_teammates()}</h1>
			<div class="advice" data-spoken>{m.choose_teammates_desc()}</div>

			{#if selected.length > 0}
				<div class="chips">
					{#each selected as teammate (teammate)}
						<span class="chosen" data-spoken>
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
				{#if notFound && query.trim() === searched}
					<div class="note" data-spoken>{foundSelf ? m.teammate_is_you() : m.teammate_not_found()}</div>
				{/if}

				{#if suggestions.length > 0}
					<div class="suggestions">
						{#each suggestions as suggestion (suggestion)}
							<button
								class="suggestion"
								type="button"
								onclick={() => pickSuggestion(suggestion)}
							>
								<bdi data-spoken>{suggestion}</bdi>
							</button>
						{/each}
					</div>
				{/if}
			{:else}
				<!-- Everyone is chosen, and nothing left to do -->
				<div class="note" data-spoken>{m.waiting_host()}</div>
			{/if}
		</div>
	</div>
</PlayerLayout>

<style>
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
		margin: auto;
	}

	/* The screen scrolls, not a box in the middle of it. */
	.screen {
		width: 100%;
		max-height: 100%;
		display: flex;
		overflow-y: auto;
	}

	.note {
		color: var(--on-surface-variant);
		text-wrap: balance;
	}

	h1 {
		margin: 0;
		font-weight: bold;
		font-family: var(--alternative-font);
		font-size: 1.5em;
		line-height: 1.2;
		text-wrap: balance;
	}

	/* only marks a name as news; adds no box of its own */
	.chosen {
		display: contents;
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

	.action {
		font-family: var(--alternative-font);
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
		.content {
			gap: 0.5em;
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
