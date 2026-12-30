import type { Component } from 'svelte';
import Picture from '~icons/ui/add-picture';
import Bars from '~icons/ui/bars';
import Books from '~icons/ui/books';
import Browser from '~icons/ui/browser';
import Pencil from '~icons/ui/drawing-pencil';
import Dumbbell from '~icons/ui/dumbbell';
import Gear from '~icons/ui/gear';
import OpenArms from '~icons/ui/open-arms';
import PaperPlane from '~icons/ui/paper-plane';
import EditPencil from '~icons/ui/pencil';
import People from '~icons/ui/people';
import Phone from '~icons/ui/phone';
import Podium from '~icons/ui/podium';
import Privacy from '~icons/ui/privacy';
import QuestionCards from '~icons/ui/question-cards';
import Screen from '~icons/ui/screen-play';
import Share from '~icons/ui/share';
import Sheet from '~icons/ui/sheet';
import Warning from '~icons/ui/warning';

export type Topic = {
	title: string;
	icon: Component;
	/** Its page */
	slug: string;
	/** What else people call it, only to be found by */
	words: string;
};

/** What there is to read, by what somebody is doing when they need it. */
export const topics: { name: string; topics: Topic[] }[] = [
	{
		name: 'Hosting',
		topics: [
			{
				title: 'Use a quiz from the library',
				icon: Books,
				slug: 'library',
				words: 'find search browse ready made import copy download free examples templates'
			},
			{
				title: 'Host a game',
				icon: Screen,
				slug: 'host',
				words:
					'start play run launch present lobby join code pin number qr players name kick ban remote clicker zoom online class music'
			},
			{
				title: 'Game settings',
				icon: Gear,
				slug: 'settings',
				words: 'options configure turn on off symbols shuffle random leaderboard timer anonymous'
			},
			{
				title: 'Play in teams',
				icon: People,
				slug: 'teams',
				words: 'group groups pair pairs together teammate mode'
			},
			{
				title: 'How points work',
				icon: Podium,
				slug: 'points',
				words: 'score scores scoring marks grade leaderboard rank speed fast tie winner'
			}
		]
	},
	{
		name: 'Making a quiz',
		topics: [
			{
				title: 'Write your first quiz',
				icon: Pencil,
				slug: 'first-quiz',
				words: 'create make new edit editor timer seconds beginner start'
			},
			{
				title: 'Change a quiz',
				icon: EditPencil,
				slug: 'editing',
				words:
					'edit editor move order reorder rearrange duplicate remove restore undo redo mistake format formatting latex formula equation'
			},
			{
				title: 'Kinds of questions',
				icon: QuestionCards,
				slug: 'questions',
				words: 'types type kinds survey vote feedback true false open text sort puzzle match'
			},
			{
				title: 'Add pictures',
				icon: Picture,
				slug: 'pictures',
				words: 'image images photo photos upload media gif copyright credit'
			},
			{
				title: 'Import questions from Excel',
				icon: Sheet,
				slug: 'spreadsheets',
				words: 'spreadsheet sheets csv xlsx bring upload file convert'
			}
		]
	},
	{
		name: 'Keeping and sharing',
		topics: [
			{
				title: 'Where your quizzes are saved',
				icon: Browser,
				slug: 'saving',
				words:
					'save saved account login sign lost missing disappeared gone recover restore sync cloud device computer phone storage delete'
			},
			{
				title: 'Share a quiz',
				icon: Share,
				slug: 'sharing',
				words: 'send copy invite colleague teacher friend email export collaborate'
			},
			{
				title: 'Publish to the library',
				icon: PaperPlane,
				slug: 'publishing',
				words: 'public community gitlab login account submit review approve'
			},
			{
				title: 'Reports',
				icon: Bars,
				slug: 'reports',
				words: 'results statistics stats history export download csv marks grades analytics'
			}
		]
	},
	{
		name: 'Players and devices',
		topics: [
			{
				title: 'Join a game',
				icon: Phone,
				slug: 'join',
				words:
					'enter code pin number qr student name taken nickname locked reconnect rejoin disconnected kicked'
			},
			{
				title: 'Practice alone',
				icon: Dumbbell,
				slug: 'practice',
				words: 'solo self study learn revise homework assignment alone single player'
			},
			{
				title: 'What Fuiz keeps about players',
				icon: Privacy,
				slug: 'player-data',
				words:
					'privacy private data personal student students children school gdpr safe safety delete ads tracking'
			},
			{
				title: 'Accessibility',
				icon: OpenArms,
				slug: 'accessibility',
				words:
					'accessible blind deaf colorblind disability dyslexia special needs contrast a11y wcag'
			},
			{
				title: 'If Fuiz doesn’t work',
				icon: Warning,
				slug: 'problems',
				words:
					'problem error bug broken down offline status slow loading blocked firewall network wifi school allowlist whitelist unblock domains proxy browser requirements chromebook ipad tablet laptop support contact self-host'
			}
		]
	}
];
