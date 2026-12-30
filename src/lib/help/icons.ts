import type { Component } from 'svelte';
import Bold from '~icons/ui/bold';
import Bubbles from '~icons/ui/bubbles';
import Code from '~icons/ui/code';
import FullScreen from '~icons/ui/full-screen';
import Hourglass from '~icons/ui/hourglass-top';
import Masks from '~icons/ui/masks';
import NotAllowedText from '~icons/ui/not-allowed-text';
import People from '~icons/ui/people';
import Phone from '~icons/ui/phone';
import Podium from '~icons/ui/podium';
import Root from '~icons/ui/root';
import Shapes from '~icons/ui/shapes';
import Shuffle from '~icons/ui/shuffle';
import Skip from '~icons/ui/skip';
import SoundOn from '~icons/ui/sound-on';
import Stopwatch from '~icons/ui/stopwatch';
import Endless from '~icons/ui/stopwatch-endless';
import AutoPlay from '~icons/ui/stopwatch-play';
import Tiles from '~icons/ui/trading-tiles';
import Unlocked from '~icons/ui/unlocked';
import { slideTemplates } from '../../routes/[[locale]]/create/slideTemplates';

/** Of the buttons and settings in the articles, by the ids they have there: the ones on the screen */
export const icons: Record<string, Component | undefined> = {
	skip: Skip,
	responses: People,
	'lock-join': Unlocked,
	music: SoundOn,
	fullscreen: FullScreen,
	'randomized-names': Masks,
	'censor-names': NotAllowedText,
	'questions-on-players-devices': Phone,
	leaderboard: Podium,
	symbols: Shapes,
	'speed-counts': Stopwatch,
	'unlimited-time': Endless,
	'auto-advance': AutoPlay,
	'shuffle-slides': Shuffle,
	'shuffle-answers': Tiles,
	'time-before-answers': Hourglass,
	'time-limit': Stopwatch,
	bold: Bold,
	code: Code,
	math: Root,
	'download-results': Podium,
	'download-responses': Bubbles,
	...Object.fromEntries(slideTemplates.map(({ key, icon }) => [key, icon]))
};
