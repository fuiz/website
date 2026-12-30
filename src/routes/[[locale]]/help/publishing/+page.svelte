<script lang="ts">
	import planet from '$lib/assets/example_planet.svg';
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { subjectLabel } from '$lib/subjectStyle';
	import LibraryTile from '$lib/ui/LibraryTile.svelte';
</script>

<HelpPage slug="publishing" description="How to put your quiz in the Fuiz library, and what happens before it is there.">
	<h2 id="before-you-publish">Before you publish</h2>
	<p>
		You need a free account on GitLab, the website where the library is kept. Fuiz takes you to GitLab
		to log in, then back to your quiz.
	</p>
	<p>
		The questions and answers have to be accurate, useful to other people and suitable for all ages.
		The pictures have to be yours or free to use, such as those from
		<HelpLink to="/help/pictures">{m.find_image()}</HelpLink>.
	</p>

	<h2 id="submit-a-quiz">Submit a quiz</h2>
	<p>
		Open the quiz, then its menu, and press <b>{m.publish()}</b>. Choose a subject and a cover, and type
		the name of the author. Then press <b>{m.submit_for_review()}</b>.
	</p>
	<p>
		The author can have any name. What you submit is public on GitLab, under your GitLab account.
	</p>

	<h2 id="how-a-quiz-is-reviewed">How a quiz is reviewed</h2>
	<p>
		A reviewer reads the quiz and may ask you a question on GitLab. When the reviewer approves the quiz,
		it appears in <HelpLink to="/library">the library</HelpLink>. Anyone can then find, host and copy the quiz.
	</p>
	<div class="shown tile" inert>
		<LibraryTile
			title="Solar System"
			image={{ src: planet, alt: '' }}
			slidesCount={12}
			community
			details={subjectLabel('Science')}
		/>
	</div>

	<h2 id="changes-after-publishing">Changes after publishing</h2>
	<p>
		Your own quiz stays in your browser. Your later changes don’t reach the quiz in the library.
	</p>
</HelpPage>

<style>
	.shown.tile {
		width: 15em;
		padding: 0.5em;
	}
</style>
