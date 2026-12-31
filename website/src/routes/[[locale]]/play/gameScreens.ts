/**
 * The screens of a game under way. They are most of the player's code, and none of it is needed
 * to type a code or a name, so it comes after those, while the player is still typing.
 */
export { default as MultipleAnswersResult } from '$lib/feedback/MultipleAnswersResult.svelte';
export { default as PinBoard } from '$lib/game/PinBoard.svelte';
export { default as BrainstormIdeas } from '$lib/question-types/brainstorm/player/Ideas.svelte';
export { default as BrainstormVoting } from '$lib/question-types/brainstorm/player/Voting.svelte';
export { default as FreeTextAnswers } from '$lib/question-types/free-text/player/Answers.svelte';
export { default as InfoSlideContent } from '$lib/question-types/info-slide/player/Content.svelte';
export { default as Answers } from '$lib/question-types/mcq/player/Answers.svelte';
export { default as OrderAnswers } from '$lib/question-types/order/player/Answers.svelte';
export { default as PinAnswers } from '$lib/question-types/pin/player/Answers.svelte';
export { default as PollAnswers } from '$lib/question-types/poll/player/Answers.svelte';
export { default as ScaleAnswers } from '$lib/question-types/scale/player/Answers.svelte';
export { default as SliderAnswers } from '$lib/question-types/slider/player/Answers.svelte';
export { default as TypeAnswerQuestion } from '$lib/question-types/type-answer/player/Question.svelte';
export { default as AnswerTile } from './AnswerTile.svelte';
export { default as AwaitPodium } from './AwaitPodium.svelte';
export { default as ChooseTeammates } from './ChooseTeammates.svelte';
export { default as FindTeam } from './FindTeam.svelte';
export { default as Leaderboard } from './Leaderboard.svelte';
export { default as OrderTiles } from './OrderTiles.svelte';
export { default as OwnAnswer } from './OwnAnswer.svelte';
export { default as Question } from './Question.svelte';
export { default as Recorded } from './Recorded.svelte';
export { default as Result } from './Result.svelte';
export { default as SlideAnnouncement } from './SlideAnnouncement.svelte';
export { default as Summary } from './Summary.svelte';
export { default as WaitingMobile } from './WaitingMobile.svelte';
export { default as WaitingOthers } from './WaitingOthers.svelte';
