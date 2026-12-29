<script lang="ts">
	import type { Snippet } from 'svelte';
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import LoadingCircle from '$lib/feedback/LoadingCircle.svelte';
	import Footer from '$lib/layout/Footer.svelte';
	import Header from '$lib/layout/Header.svelte';
	import NiceBackground from '$lib/layout/NiceBackground.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';

	/** One question on the way into a game, the code or the name, with the field that answers it. */
	let {
		title,
		action,
		sending,
		errorMessage = '',
		focus = false,
		onsubmit,
		children
	}: {
		title: string;
		/** What the button says. */
		action: string;
		sending: boolean;
		errorMessage?: string;
		/** Whether to start in the field, on a screen that follows another by itself. */
		focus?: boolean;
		onsubmit: () => void;
		/** The field. */
		children: Snippet;
	} = $props();

	let form = $state<HTMLFormElement>();

	// The field is switched off while it sends, which drops the focus and a phone's
	// keyboard. Give both back when there is something to correct.
	// svelte-ignore state_referenced_locally
	let ready = !focus;
	$effect(() => {
		if (sending) {
			ready = false;
		} else if (!ready) {
			ready = true;
			form?.querySelector('input')?.focus();
		}
	});
</script>

<NiceBackground>
	<div class="page">
		<header>
			<Header />
		</header>
		<main>
		<form
			bind:this={form}
			onsubmit={(event) => {
				event.preventDefault();
				onsubmit();
			}}
		>
			<h1>{title}</h1>
			<div class="problem" role="alert"><ErrorMessage {errorMessage} /></div>
			{@render children()}
			<FancyButton disabled={sending}>
				<div class="action">
					{#if sending}
						<div class="spinner">
							<LoadingCircle borderWidth={3} />
						</div>
					{/if}
					{action}
				</div>
			</FancyButton>
		</form>
		</main>
		<footer><Footer /></footer>
	</div>
</NiceBackground>

<style>
	/* only says the problem out loud; adds no box of its own */
	.problem {
		display: contents;
	}

	/* The same size on the way in as in the game, where the text is smaller. A field
	   under 16px also makes iPhones zoom in on it. */
	.page {
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		overflow-y: auto;
		font-size: 1.25rem;
	}

	header {
		margin: 0.5em 0;
	}

	main {
		flex: 1 0 auto;
		width: 100%;
		display: flex;
		justify-content: center;
	}

	form {
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: stretch;
		gap: 0.6em;
		width: min(15em, 100% - 2em);
		padding-block: 0.5em;
	}

	h1 {
		margin: 0 0 0.3em;
		font-family: var(--alternative-font);
		/* With the browser's text at its largest, a long word still fits a phone. */
		font-size: min(1.4em, 11vw);
		line-height: 1.2;
		text-align: center;
		text-wrap: balance;
	}

	.action {
		display: flex;
		align-items: center;
		justify-content: center;
		font-family: var(--alternative-font);
	}

	.spinner {
		height: 0.8em;
		aspect-ratio: 1;
		margin: 0 5px;
	}

	/* A phone on its side with its keyboard up has room for little else than the field and
	   the button. */
	@media (max-height: 17em) {
		header {
			display: none;
		}

		form {
			gap: 0.4em;
			padding-block: 0.4em;
		}

		h1 {
			margin: 0;
			font-size: 1.1em;
		}

		/* Side by side, there is room left for a problem of two lines. */
		form {
			display: grid;
			grid-template-columns: 1fr auto;
			align-content: center;
			align-items: center;
			width: min(30em, 100% - 2em);
		}

		.action {
			padding-inline: 0.6em;
		}

		h1,
		.problem > :global(*) {
			grid-column: 1 / -1;
		}
	}
</style>
