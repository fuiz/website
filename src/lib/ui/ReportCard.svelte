<script lang="ts">
	import { resolve } from '$app/paths';
	import { dateFormatter } from '$lib/dates';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import { formatAccuracy, headcount, overallAccuracy } from '$lib/reports';
	import type { InternalReport, ReportId } from '$lib/storage';
	import Card from '$lib/ui/Card.svelte';
	import Groups from '~icons/material-symbols/groups-outline';
	import HelpCenter from '~icons/material-symbols/help-center-outline';
	import Target from '~icons/material-symbols/target';

	let { id, report }: { id: ReportId; report: InternalReport } = $props();

	const dateFormat = dateFormatter({
		dateStyle: 'medium',
		timeStyle: 'short'
	});
</script>

<Card href={resolve(localizeHref(`/reports/${id}`))} gap="0.15em" data-fuiz={id}>
	<span class="title" dir="auto" data-transition="title">{report.title.trim() || m.untitled()}</span>
	<span class="when">{m.played_on({ date: dateFormat.format(report.playedAt) })}</span>
	<span class="stats">
		<span class="stat" title={m.number_of_players()}>
			<span class="sr-only">{m.number_of_players()}:</span>
			<Groups height="1em" width="1em" />
			{headcount(report)}
		</span>
		<span class="stat" title={m.slides_count({ count: report.questions.length })}>
			<HelpCenter height="1em" width="1em" />
			<span aria-hidden="true">{report.questions.length}</span>
			<span class="sr-only">{m.slides_count({ count: report.questions.length })}</span>
		</span>
		<span class="stat" title={m.accuracy()}>
			<span class="sr-only">{m.accuracy()}:</span>
			<Target height="1em" width="1em" />
			{formatAccuracy(overallAccuracy(report))}
		</span>
	</span>
</Card>

<style>
	.title {
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	.when {
		font-size: 0.75em;
		opacity: 0.65;
	}

	.stats {
		display: flex;
		flex-wrap: wrap;
		gap: 0 0.8em;
		margin-top: 0.4em;
		font-size: 0.8em;
		opacity: 0.8;
		font-variant-numeric: tabular-nums;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.stat {
		display: flex;
		align-items: center;
		gap: 0.25em;
	}
</style>
