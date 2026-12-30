<script lang="ts">
	import HelpPage from '$lib/help/HelpPage.svelte';
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';
	import Kind from './Kind.svelte';
</script>

<HelpPage slug="questions" description="The 14 kinds of questions in Fuiz and what each is good for.">
	<h2 id="questions-with-a-right-answer">Questions with a right answer</h2>
	<p>These questions earn points.</p>
	<dl>
		<Kind of="quiz">Players choose from up to {limits.fuiz.multipleChoice.maxAnswerCount} answers, in words or pictures. One or more answers can be right.</Kind>
		<Kind of="true-false">Players decide whether a statement is true.</Kind>
		<Kind of="type-answer">Players type the answer. Add every spelling you accept. Capital letters don’t matter unless you turn on <b>{m.case_sensitive()}</b>.</Kind>
		<Kind of="slider">Players pick a number, such as a year or a temperature. <b>{m.tolerance()}</b> sets how far from the right number still counts.</Kind>
		<Kind of="pin-answer">Players tap a place on a picture. You draw the area that is right.</Kind>
		<Kind of="puzzle">Players put things in order, such as from the smallest to the largest.</Kind>
	</dl>

	<h2 id="questions-without-a-right-answer">Questions without a right answer</h2>
	<p>These questions earn no points. The results show what everybody answered.</p>
	<dl>
		<Kind of="poll">Players choose an option. The results show how many chose each option.</Kind>
		<Kind of="scale">Players pick a point between two ends, such as from disagree to agree.</Kind>
		<Kind of="nps">Players say how likely they are to recommend something, from 0 to 10. The result is a score from −100 to 100.</Kind>
		<Kind of="drop-pin">Players tap a place on a picture. The results show all the places together.</Kind>
		<Kind of="word-cloud">Players send a few words. The more often a word is sent, the larger it is.</Kind>
		<Kind of="open-ended">Players write an answer in their own words.</Kind>
		<Kind of="brainstorm">Players send ideas, then vote for the best ideas.</Kind>
	</dl>

	<h2 id="slides">Slides</h2>
	<p>A slide goes between two questions. Players have nothing to answer.</p>
	<dl>
		<Kind of="info-slide">Shows a heading, some text and a picture.</Kind>
	</dl>

	<h2 id="change-the-kind-of-a-question">Change the kind of a question</h2>
	<p>
		In the editor, press <b>{m.question_type()}</b> and choose another kind. The question and its picture
		stay. Parts that the new kind doesn’t have are removed.
	</p>
</HelpPage>
