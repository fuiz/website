<script lang="ts">
	import TextAnswerButton from '$lib/game/TextAnswerButton.svelte';
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import Named from '$lib/help/Named.svelte';
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';
	import Hourglass from '~icons/ui/hourglass-top';
	import Stopwatch from '~icons/ui/stopwatch';

	const answers = [m.example_koala(), m.example_cat(), m.example_sloth(), m.example_bat()];
</script>

<HelpPage slug="first-quiz" description="How to write a quiz: the question, its answers, the time and the explanation.">
	<h2 id="start-a-quiz">Start a quiz</h2>
	<p>
		On <HelpLink to="/create">Your quizzes</HelpLink>, press <b>{m.start_blank()}</b>. Type a title at
		the top, then press <b>{m.add_slide()}</b>. Start with <b>{m.multiple_choice()}</b>. The others are
		in <HelpLink to="/help/questions">Kinds of questions</HelpLink>.
	</p>

	<h2 id="write-the-answers">Write the answers</h2>
	<p>
		A multiple choice question has up to {limits.fuiz.multipleChoice.maxAnswerCount} answers. Tick the
		right one. When the time is up, the game shows which answer was right:
	</p>
	<div class="shown answers" inert>
		{#each answers as text, index (index)}
			<TextAnswerButton {index} answerText={text} correct={index === 0} />
		{/each}
	</div>

	<h2 id="set-the-time-for-a-question">Set the time for a question</h2>
	<dl>
		<Named id="time-before-answers" icon={Hourglass} name={m.time_before_answers()}>
			How long the question is shown before the answers, so that everybody can read it.
		</Named>
		<Named id="time-limit" icon={Stopwatch} name={m.time_limit()}>
			How long players have to answer.
		</Named>
	</dl>
	<p>
		<b>{m.same_times_points_everywhere()}</b> copies the times and points to all other questions.
	</p>

	<h2 id="add-an-explanation">Add an explanation</h2>
	<p>
		Press <b>{m.add_explanation()}</b> and write why the answer is right. The explanation is shown with
		the results, and to players who <HelpLink to="/help/practice">practice alone</HelpLink>.
	</p>

	<h2 id="test-your-quiz">Test your quiz</h2>
	<p>
		Your changes are saved as you type. Go back to the quiz and press <b>{m.practice()}</b> to see it as
		players do. If something is missing, such as a right answer, the quiz says in which question.
	</p>
</HelpPage>

<style>
	.shown.answers {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5em;
		padding: 1em;
	}
</style>
