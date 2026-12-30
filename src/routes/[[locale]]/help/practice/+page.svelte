<script lang="ts">
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import PracticePhone from '$lib/landing/PracticePhone.svelte';
	import * as m from '$lib/paraglide/messages.js';
</script>

<HelpPage slug="practice" description="How to go through a quiz alone, without a host, a code or a clock.">
	<h2 id="start-practicing">Start practicing</h2>
	<p>
		Press <b>{m.practice()}</b> on one of <HelpLink to="/create">your quizzes</HelpLink>, or on
		<HelpLink to="/help/library">a quiz from the library</HelpLink>. There is no host and no clock. Practice works on phones and computers.
	</p>

	<h2 id="after-each-answer">After each answer</h2>
	<p>
		You see whether you were right, the right answer, and the explanation if the quiz has one. Press
		<b>{m.next()}</b> to go on.
	</p>
	<div class="shown"><PracticePhone /></div>
	<p>A question without a right answer, such as a poll, goes straight to the next question.</p>

	<h2 id="retry-wrong-answers">Retry wrong answers</h2>
	<p>
		The last page lists every question with your answer. Press <b>{m.retry_wrong()}</b> to repeat only
		the questions you got wrong.
	</p>
	<p>Your answers are deleted when you leave the page. Nobody gets a report.</p>

	<h2 id="let-a-class-practice">Let a class practice</h2>
	<p>
		<HelpLink to="/help/sharing">Share the quiz</HelpLink> with the class. Everybody gets their own copy
		to practice with. For a quiz from the library, send the address of its page.
	</p>
	<p>
		You don’t see how the class did. To get results,
		<HelpLink to="/help/host">host a game</HelpLink>.
	</p>
</HelpPage>
