<script lang="ts">
	import { resolve } from '$app/paths';
	import { dateFormatter } from '$lib/language/dates';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import { formatAccuracy, headcount, overallAccuracy } from '$lib/reports/reports';
	import type { InternalReport, ReportId } from '$lib/storage';
	import Card from '$lib/ui/Card.svelte';
	import Groups from '~icons/ui/people';
	import HelpCenter from '~icons/ui/question-cards';
	import Target from '~icons/ui/target';

	let { id, report }: { id: ReportId; report: InternalReport } = $props();

	const dateFormat = dateFormatter({
		dateStyle: 'medium',
		timeStyle: 'short'
	});
</script>

<Card href={resolve(localizeHref(`/reports/${id}`))} gap="0.15em" data-fuiz={id}>
	<span class="title" dir="auto" data-transition="title">{report.title.trim() || m.untitled()}</span>
	<time class="when" datetime={new Date(report.playedAt).toISOString()}>
		{m.played_on({ date: dateFormat.format(report.playedAt) })}
	</time>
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
		font-weight: 500;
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

	.stat {
		display: flex;
		align-items: center;
		gap: 0.25em;
	}
</style>
