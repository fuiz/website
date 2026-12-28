<script lang="ts">
	import { resolve } from '$app/paths';
	import { longPress } from '$lib/longPress';
	import MediaContainer from '$lib/media/MediaContainer.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale, localizeHref } from '$lib/paraglide/runtime.js';
	import type { Media } from '$lib/types';
	import Card from '$lib/ui/Card.svelte';
	import type { OverflowItem } from '$lib/ui/OverflowMenu.svelte';
	import OverflowMenu from '$lib/ui/OverflowMenu.svelte';
	import RegularCheckbox from '$lib/ui/regular-checkbox.svelte';
	import BarChart from '~icons/material-symbols/bar-chart';
	import DeleteOutline from '~icons/material-symbols/delete-outline';
	import Download from '~icons/material-symbols/download';
	import Share from '~icons/material-symbols/share';
	import SlideshowOutlineSharp from '~icons/material-symbols/slideshow-outline-sharp';

	let {
		id,
		title,
		lastEdited,
		slidesCount,
		media,
		reportCount = 0,
		selected = false,
		selecting = false,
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
		ontoggle: () => void;
		ondelete: () => void;
		onplay: () => void;
		ondownload: () => void;
		onshare: (showCopied: () => void) => void;
		showShare?: boolean;
	} = $props();

	const same_year: { month: 'short'; day: 'numeric' } = { month: 'short', day: 'numeric' };
	const diff_year: { year: 'numeric'; month: 'numeric'; day: 'numeric' } = {
		year: 'numeric',
		month: 'numeric',
		day: 'numeric'
	};

	function dateToString(date: Date): string {
		let currentDate = new Date();
		if (currentDate.getFullYear() === date.getFullYear()) {
			return date.toLocaleDateString(getLocale(), same_year);
		} else {
			return date.toLocaleDateString(getLocale(), diff_year);
		}
	}

	let copiedPopover = $state<HTMLDivElement>();
	let menuWrap = $state<HTMLDivElement>();
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;

	function showCopied() {
		try {
			copiedPopover?.showPopover({ source: menuWrap });
		} catch {
			/* already shown */
		}
		clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => {
			try {
				copiedPopover?.hidePopover();
			} catch {
				/* already hidden */
			}
		}, 1500);
	}

	let quizHref = $derived(resolve(localizeHref(`/quiz/${id}`)));

	let items = $derived<OverflowItem[]>([
		{ label: m.host(), icon: SlideshowOutlineSharp, onclick: onplay },
		...(showShare ? [{ label: m.share(), icon: Share, onclick: () => onshare(showCopied) }] : []),
		{ label: m.download(), icon: Download, onclick: ondownload },
		{ label: m.delete_confirm(), icon: DeleteOutline, danger: true, onclick: ondelete }
	]);
</script>

<Card padding="0" {selected} data-fuiz={id}>
	<div class="entry">
		{#if reportCount > 0}
			<span class="report-chip" title={m.reports_count({ count: reportCount })}>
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
			<a class="foot-text" href={quizHref} tabindex="-1" use:longPress={{ onlongpress: ontoggle }}>
				<span class="name-slot">
					<span class="name" dir="auto" {title} data-transition="title">{title}</span>
				</span>
				<span class="desc">
					<span>{dateToString(new Date(lastEdited))}</span> •
					<span>{m.slides_count({ count: slidesCount })}</span>
				</span>
			</a>
			<div class="menu-slot" bind:this={menuWrap}>
				<OverflowMenu id="quiz-menu-{id}" label={m.options()} {items} />
				<div bind:this={copiedPopover} popover="manual" class="fuiz-popover copied-popover">
					{m.copied()}
				</div>
			</div>
		</div>
	</div>
</Card>

<style>
	.entry {
		display: flex;
		flex-direction: column;
		max-height: 22ch;
		/* A long press would otherwise start a text selection and raise the iOS link
		   callout. `manipulation` keeps vertical scrolling but drops the double-tap
		   delay, so the press timer is not competing with it. */
		user-select: none;
		-webkit-touch-callout: none;
		touch-action: manipulation;
		/* Without a set width, Firefox narrows the box to keep 6:5 once max-height
		   caps it, leaving a gap down the card's right side in a single column. */
		width: 100%;
		aspect-ratio: 6 / 5;
		position: relative;
	}

	/* Two narrow cards in a row wrap their text more, which mustn't eat up the picture. */
	@media (max-width: 30em) {
		.entry {
			aspect-ratio: 1;
		}
	}

	/* The card is a plain box, since its links and menu live inside it, so it takes the
	   hover feedback a link card would when the entry inside is hovered. */
	:global(.card):has(> .entry:where(:focus-within, :hover)) {
		background-image: linear-gradient(var(--card-hover), var(--card-hover));
	}

	.entry:has(.main:focus-visible) {
		outline: 2px solid var(--primary);
		outline-offset: -2px;
	}

	/*
	 * Only the top corners, at the card's own radius, so the artwork paints its own
	 * antialiased curve along the card's edge.
	 */
	.main {
		flex: 1;
		min-height: 0;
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
	}

	/* A block, as a view transition can't move a line of text that wraps */
	.name {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		min-height: 1.6em;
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
		transition: opacity 120ms ease-out;
	}

	.select.shown,
	.entry:where(:global(:hover, :focus-within)) .select {
		opacity: 1;
	}

	.copied-popover {
		position-area: left;
	}
</style>
