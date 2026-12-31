<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { online } from 'svelte/reactivity/window';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { limits, type ShareResult } from '$lib/clientOnly';
	import LoadingCircle from '$lib/feedback/LoadingCircle.svelte';
	import BackLink from '$lib/navigation/BackLink.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import type { Database } from '$lib/storage';
	import CopyOutcome from '$lib/ui/CopyOutcome.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';
	import Download from '~icons/ui/download';
	import Publish from '~icons/ui/paper-plane';
	import Redo from '~icons/ui/redo';
	import LiveTv from '~icons/ui/screen-play';
	import Share from '~icons/ui/share';
	import Undo from '~icons/ui/undo';
	import SaveNote from './SaveNote.svelte';
	import type { SaveState } from './saveState';

	let {
		title = $bindable(),
		id,
		problems,
		onproblem,
		onshare,
		ondownload,
		showPublish,
		showShare,
		history,
		saved,
		db,
		onretry
	}: {
		title: string;
		id: number;
		/** What keeps the fuiz from being hosted, and the question each problem is on */
		problems: { message: string; slide?: number }[];
		/** Goes to the question a problem is on */
		onproblem: (slide: number) => void;
		/** Shares the fuiz, and says whether its link was copied */
		onshare: () => Promise<ShareResult>;
		ondownload: () => void;
		showPublish?: boolean;
		showShare?: boolean;
		history: { canUndo: boolean; canRedo: boolean; undo: () => void; redo: () => void };
		/** Where the changes are by now */
		saved: SaveState | undefined;
		db: Database;
		/** Tries the backup again */
		onretry: () => void;
	} = $props();

	let outcome = $state<CopyOutcome>();
	/** Whether the quiz is on its way up, which takes a moment with pictures */
	let sharing = $state(false);

	async function share() {
		if (sharing) return;
		sharing = true;
		const copied = await onshare();
		sharing = false;
		outcome?.show(copied);
	}

	// For browsers that don't show what a hovered button points to by themselves
	onMount(() => {
		import('interestfor');
	});

	let arrows = $state<HTMLElement>();

	/** At the last step the button is of no more use, and the keyboard goes on to the other. */
	async function go(step: () => void) {
		step();
		await tick();
		const [undo, redo] = arrows?.querySelectorAll('button') ?? [];
		if (undo?.disabled) redo?.focus();
		else if (redo?.disabled) undo?.focus();
	}

	let shareWrapper = $state<HTMLDivElement>();
	let problemList = $state<HTMLDivElement>();

	/** The first few problems are enough to go on with, and the next follow as those are solved. */
	const FEW = 5;
	/** Without a connection there are no games and no links; the note about saving says so */
	let isOffline = $derived(online.current === false);

	let shown = $derived(problems.length > FEW + 1 ? problems.slice(0, FEW) : problems);
</script>

<header class="topbar">
	<div class="start">
		<!-- Read ahead, while pointed at, the quizzes would lack what is typed next -->
		<div data-sveltekit-preload-data="false" data-sveltekit-preload-code="hover">
			<BackLink href={resolve(localizeHref('/create'))}>
				<span class="back">{m.your_quizzes()}</span>
			</BackLink>
		</div>
		<SaveNote state={saved} {db} {onretry} />
	</div>

	<div class="title-wrap" data-transition="title">
		<Textfield
			bind:value={title}
			placeholder={m.fuiz_title()}
			centered
			required={false}
			id="title"
			disabled={false}
			maxLength={limits.fuiz.maxTitleLength}
			maxBytes={limits.fuiz.maxTitleLength}
		/>
	</div>

	<div class="end">
	<div class="history" bind:this={arrows}>
		<IconButton
			alt={m.undo()}
			padding="0.4em"
			disabled={!history.canUndo}
			onclick={() => go(history.undo)}
		>
			<Undo height="1.1em" />
		</IconButton>
		<IconButton
			alt={m.redo()}
			padding="0.4em"
			disabled={!history.canRedo}
			onclick={() => go(history.redo)}
		>
			<Redo height="1.1em" />
		</IconButton>
	</div>

	<div class="actions">
		{#if showPublish}
			<IconButton
				alt={m.publish_title()}
				disabled={isOffline}
				padding="0.4em"
				onclick={() => goto(resolve(localizeHref('/publish?id=' + id)))}
			>
				<Publish height="1.1em" />
			</IconButton>
		{/if}
		{#if showShare}
			<div bind:this={shareWrapper} aria-busy={sharing}>
				<IconButton alt={m.share()} padding="0.4em" disabled={isOffline} onclick={share}>
					{#if sharing}
						<span class="spinner"><LoadingCircle borderWidth={2} /></span>
					{:else}
						<Share height="1.1em" />
					{/if}
				</IconButton>
				<CopyOutcome bind:this={outcome} source={shareWrapper} below />
			</div>
		{/if}
		<IconButton alt={m.download()} padding="0.4em" onclick={ondownload}>
			<Download height="1.1em" />
		</IconButton>
		<div class="host-wrap">
			<!-- With problems it looks out of use, but a press still tells what they are. -->
			<FancyButton
				muted={problems.length > 0}
				disabled={isOffline && problems.length === 0}
				interestfor={problems.length > 0 ? 'error-popover' : undefined}
				onclick={() => {
					if (problems.length > 0) problemList?.showPopover();
					else goto(resolve(localizeHref(`/quiz/${id}/host`)));
				}}
			>
				<span class="host-label">
					<LiveTv height="1.1em" />
					<span>{m.host()}</span>
				</span>
			</FancyButton>
			{#if problems.length > 0}
				<div bind:this={problemList} id="error-popover" popover="auto" class="floating lines">
					{#each shown as { message, slide }, i (i)}
						{#if slide === undefined}
							<div class="line">{message}</div>
						{:else}
							<button
								type="button"
								class="line"
								onclick={() => {
									problemList?.hidePopover();
									onproblem(slide);
								}}
							>
								{message}
							</button>
						{/if}
					{/each}
					{#if shown.length < problems.length}
						<div class="line">{m.and_more({ count: problems.length - shown.length })}</div>
					{/if}
				</div>
			{/if}
		</div>
	</div>
	</div>
</header>

<style>
	.topbar {
		display: flex;
		align-items: center;
		gap: 0.7em;
		/* In line with what is below at either side */
		padding: 0.4em;
		background: var(--surface-container-low);
		z-index: 1;
	}

	.start {
		font-weight: 600;
		white-space: nowrap;
	}

	/* As much at either side, for the title to be right over the question */
	.start,
	.end {
		flex: 1 0 0;
		min-width: max-content;
		display: flex;
		align-items: center;
		gap: 0.7em;
	}

	.end {
		justify-content: flex-end;
	}

	.title-wrap {
		--field-weight: 600;
		flex: 0 1 36ch;
		min-width: 12ch;
	}

	.actions {
		display: flex;
		align-items: center;
		gap: 0.15em;
		flex-shrink: 0;
	}

	.history {
		display: flex;
		gap: 0.15em;
		flex-shrink: 0;
		margin-inline-end: -0.4em;
	}

	/* As large as the icon it stands in for */
	.spinner {
		display: flex;
		box-sizing: border-box;
		width: 1.2em;
		height: 1.1em;
		padding: 0.05em 0.1em;
	}

	.host-wrap {
		display: inline-block;
		margin-inline-start: 0.3em;
		anchor-name: --start;
	}

	.host-label {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		padding: 0 0.6em;
		font-family: var(--alternative-font);
		white-space: nowrap;
	}

	@media (max-width: 40em) {
		.topbar {
			flex-wrap: wrap;
			justify-content: space-between;
			gap: 0.5em;
		}

		.start,
		.end {
			display: contents;
		}

		.title-wrap {
			order: 1;
			flex-grow: 1;
			/* With the arrows beside it, a line of its own */
			flex-basis: calc(100% - 6em);
			max-width: none;
		}

		.history {
			order: 2;
		}
	}

	/* The arrow alone, still read out in full: the buttons need the room */
	@media (max-width: 30em) {
		.back {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}

	@media (max-width: 25em) {
		.host-label {
			padding: 0;
		}

		.actions {
			gap: 0;
		}
	}

	/* 320px, where a scroll bar can take some of it too */
	@media (max-width: 21em) {
		.topbar {
			column-gap: 0.2em;
		}

		.host-wrap {
			margin-inline-start: 0.15em;
		}
	}

	/* One problem per line, as wide as the longest; laid out only while open, so the
	   popover stays hidden otherwise */
	.lines {
		position: fixed;
		inset: auto;
		padding: 0.4em;
		flex-direction: column;
		width: max-content;
		box-sizing: border-box;
		max-width: min(28em, 100vw - var(--safe-x) - 2em);
		/* On a very small window it scrolls rather than running off */
		max-height: calc(100% - 1em);
		overflow-y: auto;
		/* the button sits at the top of the page: below it, right edges lined up, clear of
		   the window's edges */
		position-anchor: --start;
		position-area: bottom span-left;
		position-try-fallbacks: flip-block;
		margin: 0.5em;
	}

	.lines:popover-open {
		display: flex;
	}

	.line {
		appearance: none;
		font: inherit;
		color: inherit;
		text-align: start;
		background: none;
		border: 1px solid transparent;
		border-radius: 0.35em;
		padding: 0.2em 0.4em;
	}

	/* Leads to the question */
	button.line {
		cursor: pointer;
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}

	button.line:hover {
		background: var(--hover);
	}

	button.line:focus-visible {
		outline: 2px solid currentColor;
	}
</style>
