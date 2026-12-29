<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ShareResult } from '$lib/clientOnly';
	import { dateFormatter } from '$lib/dates';
	import { longPress } from '$lib/longPress';
	import MediaContainer from '$lib/media/MediaContainer.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime.js';
	import type { Media } from '$lib/types';
	import Card from '$lib/ui/Card.svelte';
	import CopyOutcome from '$lib/ui/CopyOutcome.svelte';
	import type { OverflowItem } from '$lib/ui/OverflowMenu.svelte';
	import OverflowMenu from '$lib/ui/OverflowMenu.svelte';
	import RegularCheckbox from '$lib/ui/regular-checkbox.svelte';
	import BarChart from '~icons/material-symbols/bar-chart';
	import CheckBoxOutline from '~icons/material-symbols/check-box-outline';
	import DeleteOutline from '~icons/material-symbols/delete-outline';
	import Download from '~icons/material-symbols/download';
	import Share from '~icons/material-symbols/share';
	import SlideshowOutlineSharp from '~icons/material-symbols/slideshow-outline-sharp';

	let {
		id,
		title: givenTitle,
		lastEdited,
		slidesCount,
		media,
		reportCount = 0,
		selected = false,
		selecting = false,
		hidden = false,
		ontoggle,
		ondelete,
		onplay,
		ondownload,
		onshare,
		showShare
	}: {
		id: number;
		title: string;
		lastEdited: number;
		slidesCount: number;
		media: Media | undefined;
		reportCount?: number;
		selected?: boolean;
		/** True once anything is selected, so every card keeps its checkbox visible. */
		selecting?: boolean;
		/** Left out by a search */
		hidden?: boolean;
		ontoggle: () => void;
		ondelete: () => void;
		onplay: () => void;
		ondownload: () => void;
		/** Shares the quiz, and says whether its link was copied */
		onshare: () => Promise<ShareResult>;
		showShare?: boolean;
	} = $props();

	/** One whose title was cleared still needs something to be called. */
	let title = $derived(givenTitle.trim() || m.untitled());

	const same_year: { month: 'short'; day: 'numeric' } = { month: 'short', day: 'numeric' };
	const diff_year: { year: 'numeric'; month: 'numeric'; day: 'numeric' } = {
		year: 'numeric',
		month: 'numeric',
		day: 'numeric'
	};

	function dateToString(date: Date): string {
		let currentDate = new Date();
		if (currentDate.getFullYear() === date.getFullYear()) {
			return dateFormatter(same_year).format(date);
		} else {
			return dateFormatter(diff_year).format(date);
		}
	}

	let outcome = $state<CopyOutcome>();
	let menuWrap = $state<HTMLDivElement>();

	let quizHref = $derived(resolve(localizeHref(`/quiz/${id}`)));

	let items = $derived<OverflowItem[]>([
		{ label: m.host(), icon: SlideshowOutlineSharp, onclick: onplay },
		...(showShare
			? [{ label: m.share(), icon: Share, onclick: () => outcome?.during(onshare()) }]
			: []),
		{ label: m.download(), icon: Download, onclick: ondownload },
		// Holding a quiz selects it too, but nothing on a touch screen says so
		...(selecting ? [] : [{ label: m.select(), icon: CheckBoxOutline, onclick: ontoggle }]),
		{ label: m.delete_confirm(), icon: DeleteOutline, danger: true, onclick: ondelete }
	]);

	/** Once some are selected, tapping another adds it, where there is no pointer to aim with. */
	function onclick(event: MouseEvent) {
		if (!selecting || !matchMedia('(hover: none)').matches) return;
		event.preventDefault();
		ontoggle();
	}
</script>

<Card padding="0" {selected} {hidden} data-fuiz={id}>
	<div class="entry">
		{#if reportCount > 0}
			<span
				class="report-chip"
				role="img"
				title={m.reports_count({ count: reportCount })}
				aria-label={m.reports_count({ count: reportCount })}
			>
				<BarChart height="0.9em" width="0.9em" />
				{reportCount}
			</span>
		{/if}

		<!-- Both controls sit outside `.main`, which is itself an anchor. -->
		<button
			class="select"
			class:shown={selecting || selected}
			onclick={ontoggle}
			aria-pressed={selected}
			aria-label={m.select_item({ title })}
		>
			<RegularCheckbox checked={selected} />
		</button>

		<a
			class="main"
			href={quizHref}
			aria-label={title}
			{onclick}
			use:longPress={{ onlongpress: ontoggle }}
			data-transition="cover"
		>
			<MediaContainer {media} fit="cover" />
		</a>

		<!--
			The footer is a row rather than part of the anchor so the menu can sit at its top
			right; a button cannot live inside `<a>`. The text keeps its own link to the same
			place, out of the tab order so the card is still one stop.
		-->
		<div class="foot">
			<a
				class="foot-text"
				href={quizHref}
				tabindex="-1"
				{onclick}
				use:longPress={{ onlongpress: ontoggle }}
			>
				<span class="name-slot">
					<span class="name" dir="auto" {title} data-transition="title">{title}</span>
				</span>
				<span class="desc">
					<span>{dateToString(new Date(lastEdited))}</span> •
					<span>{m.slides_count({ count: slidesCount })}</span>
				</span>
			</a>
			<div class="menu-slot" bind:this={menuWrap}>
				<OverflowMenu id="quiz-menu-{id}" label="{m.options()}: {title}" {items} />
				<CopyOutcome bind:this={outcome} source={menuWrap} />
			</div>
		</div>
	</div>
</Card>

<style>
	.entry {
		display: flex;
		flex-direction: column;
		/* A long press would otherwise start a text selection and raise the iOS link
		   callout. `manipulation` keeps vertical scrolling but drops the double-tap
		   delay, so the press timer is not competing with it. */
		user-select: none;
		-webkit-touch-callout: none;
		touch-action: manipulation;
		width: 100%;
		position: relative;
	}

	:global(.card[hidden]):has(> .entry) {
		display: none;
	}

	/* The card is a plain box, since its links and menu live inside it, so it takes the
	   hover feedback a link card would when the entry inside is hovered. */
	:global(.card):has(> .entry:where(:focus-within, :hover)) {
		background-image: linear-gradient(var(--card-hover), var(--card-hover));
	}

	/* Around the card as on any other: inside it, the picture would cover it */
	:global(.card):has(> .entry > .main:focus-visible) {
		outline: 2px solid var(--primary-ink);
		outline-offset: 2px;
	}

	/*
	 * Only the top corners, at the card's own radius, so the artwork paints its own
	 * antialiased curve along the card's edge.
	 */
	.main {
		/* Its own shape, whatever the text below takes up, so all pictures are one size */
		aspect-ratio: 12 / 7;
		position: relative;
		display: block;
		border-radius: var(--card-radius, 0.7em) var(--card-radius, 0.7em) 0 0;
		overflow: hidden;
		outline: none;
	}

	.foot {
		position: relative;
		padding-block: 0.3em;
		padding-inline: 0.4em;
		min-width: 0;
	}

	.foot-text {
		display: block;
		font-size: 0.75em;
		color: inherit;
		text-decoration: inherit;
		outline: none;
		overflow-wrap: anywhere;
		/* Room for a name on two lines, so the pictures along a row are all one height. */
		min-height: 3lh;
	}

	/* A block, as a view transition can't move a line of text that wraps */
	.name {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		min-height: 1.6em;
		/* Where the name runs against the page, its three dots reach a little past the line */
		padding-inline-end: 0.25em;
		margin-inline-end: -0.25em;
	}

	/* Clear of the menu, which the line below runs under. Around the name rather than on
	   it, whose own direction may differ from the page's. */
	.name-slot {
		display: block;
		margin-inline-end: 2.1em;
	}

	.desc {
		display: block;
		opacity: 0.7;
	}

	/* The line breaks between the date and the count, never inside them. */
	.desc span {
		white-space: nowrap;
	}

	.menu-slot {
		position: absolute;
		top: 0.3em;
		inset-inline-end: 0.15em;
	}

	.report-chip {
		position: absolute;
		top: 0.35em;
		inset-inline-start: 0.35em;
		z-index: 2;
		display: flex;
		align-items: center;
		gap: 0.2em;
		padding: 0.15em 0.4em;
		border-radius: 999px;
		background: var(--on-surface);
		color: var(--surface);
		font-size: 0.7em;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	/* The chart has room around it in its own picture */
	.report-chip > :global(svg) {
		margin-inline-start: -0.1em;
	}

	.select {
		position: absolute;
		top: 0.35em;
		inset-inline-end: 0.35em;
		z-index: 3;
		display: flex;
		padding: 0.2em;
		border: none;
		border-radius: 0.3em;
		background: color-mix(in srgb, var(--surface) 85%, transparent);
		color: inherit;
		font: inherit;
		cursor: pointer;
		opacity: 0;
		transition: opacity var(--quick) var(--ease-out);
	}

	.select.shown,
	.entry:where(:global(:hover, :focus-within)) .select {
		opacity: 1;
	}

	/* A finger can't hover to bring it up, and would tap it unseen in the picture's corner.
	   Holding a quiz selects it, and then they all show. */
	@media (hover: none) {
		.select:not(.shown) {
			pointer-events: none;
		}
	}
</style>
