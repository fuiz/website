<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import type { ReportBody as Report } from '$lib/storage';
	import ReportBody from '$lib/ui/ReportBody.svelte';

	/** The players of the main page */
	const results: Report['results'] = [
		['Mia', [980, 960, 1000]],
		['Omar', [910, 880, 0]],
		['Lena', [850, 790, 0]],
		['Yuki', [930, 0, 0]],
		['Sam', [0, 720, 0]]
	];
	const right = (question: number) => results.filter(([, points]) => points[question] > 0).length;
	const titles = m.example_planet_questions();
	const report: Report = {
		title: '',
		playedAt: 0,
		playerCount: results.length,
		questions: titles.split(' | ').map((title, i) => ({
			title,
			correct: right(i),
			wrong: results.length - right(i),
			pointsAwarded: 1000
		})),
		results
	};
</script>

<div class="shown report" inert><ReportBody {report} /></div>

<style>
	.shown.report {
		padding: 0.9em 1.3em 1.4em;
		font-size: 0.9em;
	}

	/* One card, not two in another */
	.report :global(.parts) {
		grid-template-columns: minmax(0, 1fr);
		gap: 1.8em;
	}

	.report :global(section) {
		padding: 0;
		background: none;
		box-shadow: none;
	}
</style>
