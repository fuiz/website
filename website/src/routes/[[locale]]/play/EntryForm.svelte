<script module lang="ts">
	/** How long sending may take before the form shows it. */
	const PATIENCE_MS = 200;

	/** Since when a form has been sending, which the next one may still be about. */
	let since = 0;

	/** What that form still shows meanwhile. */
	let shown = '';
</script>

<script lang="ts">
	import { onMount, type Snippet, tick, untrack } from 'svelte';
	import { leave } from '$lib/animation/leave';
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import LoadingCircle from '$lib/feedback/LoadingCircle.svelte';
	import { getRecap } from '$lib/feedback/recap/context';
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
		leaves = true,
		onsubmit,
		children,
		help
	}: {
		title: string;
		/** What the button says. */
		action: string;
		sending: boolean;
		errorMessage?: string;
		/** Whether to start in the field, on a screen that follows another by itself. */
		focus?: boolean;
		/** Whether it fades away, unless the next form is this one again. */
		leaves?: boolean;
		onsubmit: () => void;
		/** The field. */
		children: Snippet;
		/** Where to read more, under the button. Nothing moves to make room for it. */
		help?: Snippet;
	} = $props();

	let form = $state<HTMLFormElement>();

	const field = () => form?.querySelector('input');

	onMount(() => {
		if (focus) field()?.focus();
	});

	// Back to the field when there is something to correct.
	let wasSending = false;
	$effect(() => {
		if (wasSending && !sending) field()?.focus();
		wasSending = sending;
	});

	/** A press on the button keeps the focus in the field, and with it a phone's keyboard. */
	function keepFocus(event: MouseEvent) {
		if (document.activeElement === field()) event.preventDefault();
	}

	// svelte-ignore state_referenced_locally
	let wait = $state(sending ? PATIENCE_MS - (performance.now() - since) : PATIENCE_MS);

	// The last problem stays until there is an answer, so nothing moves in between. The same
	// one again is a new one, to be seen and heard once more.
	// svelte-ignore state_referenced_locally
	let problem = $state.raw({ message: sending ? shown : errorMessage });
	let heading = $state<HTMLElement>();
	// svelte-ignore state_referenced_locally
	let asked = sending;
	$effect.pre(() => {
		const message = errorMessage;
		if (sending) {
			if (!asked) {
				since = performance.now();
				wait = PATIENCE_MS;
				shown = untrack(() => problem.message);
			}
			asked = true;
			return;
		}
		untrack(() => {
			if (!asked && message === problem.message) return;
			asked = false;
			const top = heading?.getBoundingClientRect().top;
			problem = { message };
			if (top !== undefined) makeRoom(top);
		});
	});

	/** The heading moves up from where it was, for a problem below it. */
	async function makeRoom(top: number) {
		await tick();
		if (!heading || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const by = top - heading.getBoundingClientRect().top;
		if (Math.abs(by) < 1) return;
		heading.animate(
			{ transform: [`translateY(${by}px)`, 'none'] },
			{ duration: 260, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }
		);
	}

	const recap = getRecap();
</script>

<div class="screen" out:leave|global={{ when: () => leaves && !recap?.locked }}>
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
			<div class="above">
				<h1 bind:this={heading}>{title}</h1>
				<div class="problem" role="alert">
					{#key problem}
						<ErrorMessage errorMessage={problem.message} />
					{/key}
				</div>
			</div>
			{@render children()}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="submit" style:--wait="{wait}ms" onmousedown={keepFocus}>
				<FancyButton type="submit" disabled={sending}>
					<span class="action">
						<span class="label">
							{#if sending}
								<span class="spinner"><LoadingCircle borderWidth={3} /></span>
							{/if}
							{action}
						</span>
					</span>
				</FancyButton>
				{#if help}<div class="help">{@render help()}</div>{/if}
			</div>
		</form>
		</main>
		<footer><Footer /></footer>
	</div>
</NiceBackground>
</div>

<style>
	.screen {
		height: 100%;
	}

	/* On its way out, over the next screen. By the attribute and not a style set for it: when
	   messages come in a burst, the same screen may be wanted again before it is gone. */
	.screen:global([inert]) {
		position: fixed;
		inset: var(--safe);
		z-index: 5;
	}

	/* only says the problem out loud; adds no box of its own */
	.problem {
		display: contents;
	}

	.problem > :global(*) {
		animation: appear var(--appear) var(--ease-out);
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
	}

	/* As much room above the field and the button as below them, so a problem moves only the
	   heading and never the button from under a finger. */
	.above {
		flex: 1 1 2em;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		gap: 0.6em;
	}

	form::after {
		content: '';
		flex: 1 1 0;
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

	.label {
		position: relative;
	}

	.submit {
		position: relative;
	}

	.help {
		position: absolute;
		inset-inline: 0;
		top: calc(100% + 1em);
		font-size: 1rem;
		text-align: center;
	}

	/* Beside the word, which stays where it is */
	.spinner {
		position: absolute;
		inset-inline-end: calc(100% + 0.35em);
		inset-block: 0;
		margin-block: auto;
		height: 0.8em;
		aspect-ratio: 1;
		animation: appear var(--quick) var(--wait) backwards;
	}

	/* An answer that comes at once leaves no time for a grey button. */
	.submit :global(button:disabled .back) {
		transition-delay: var(--wait);
	}

	.submit :global(button:disabled .front) {
		transition-delay: 0ms, var(--wait);
	}

	/* A form that takes over from another one sending goes on from there. */
	@starting-style {
		.submit :global(button:disabled .front) {
			background-color: var(--primary);
		}

		.submit :global(button:disabled .back) {
			background-color: color-mix(in srgb, var(--primary) 80%, black);
		}
	}

	/* A phone on its side with its keyboard up has room for little else than the field and
	   the button. */
	@media (max-height: 17em) {
		header,
		.help {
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

		form::after {
			display: none;
		}

		.above {
			display: contents;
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
