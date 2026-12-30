<script lang="ts">
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import Named from '$lib/help/Named.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { ReportBody as Report } from '$lib/storage';
	import ReportBody from '$lib/ui/ReportBody.svelte';
	import Bubbles from '~icons/ui/bubbles';
	import Podium from '~icons/ui/podium';

	/** The players of the main page */
	const results: Report['results'] = [
		['Mia', [980, 960, 1000]],
		['Omar', [910, 880, 0]],
		['Lena', [850, 790, 0]],
		['Yuki', [930, 0, 0]],
		['Sam', [0, 720, 0]]
	];
	const right = (question: number) => results.filter(([, points]) => points[question] > 0).length;

	const report: Report = {
		title: '',
		playedAt: 0,
		playerCount: results.length,
		questions: [
			'Which planet is the largest?',
			'How many moons does Mars have?',
			'Which planet spins on its side?'
		].map((title, i) => ({
			title,
			correct: right(i),
			wrong: results.length - right(i),
			pointsAwarded: 1000
		})),
		results
	};
</script>

<HelpPage slug="reports" description="How to save the results of a game, read a report and download it for Excel.">
	<h2 id="save-a-report">Save a report</h2>
	<p>
		At the end of a game, press <b>{m.save_report()}</b>. A report is saved only when you press the
		button. If you leave without it, the results are lost.
	</p>

	<h2 id="what-a-report-shows">What a report shows</h2>
	<p>
		The questions that most players got wrong come first. Each player has a row, with a square for each
		question.
	</p>
	<div class="shown report" inert><ReportBody {report} /></div>

	<h2 id="find-a-saved-report">Find a saved report</h2>
	<p>
		The page of a quiz lists the reports of its games. <HelpLink to="/reports">Reports</HelpLink> lists
		the reports of all quizzes. Reports are
		<HelpLink to="/help/saving">saved in your browser</HelpLink>, as quizzes are.
	</p>

	<h2 id="download-for-excel">Download for Excel</h2>
	<dl>
		<Named id="download-results" icon={Podium} name={m.download_results()}>
			The points of each player in each question.
		</Named>
		<Named id="download-responses" icon={Bubbles} name={m.download_responses()}>
			What each player answered. The button is in the menu of the report.
		</Named>
	</dl>
</HelpPage>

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
