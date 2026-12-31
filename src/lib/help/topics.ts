import type { Component } from 'svelte';
import Picture from '~icons/ui/add-picture';
import Bars from '~icons/ui/bars';
import Books from '~icons/ui/books';
import Browser from '~icons/ui/browser';
import Download from '~icons/ui/download';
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
	/** Its page, and the file it is written in */
	slug: string;
	icon: Component;
};

/**
 * What there is to read, by what somebody is doing when they need it. The groups and the articles
 * have their names in `articles/`, in every language.
 */
export const topics: { name: string; topics: Topic[] }[] = [
	{
		name: 'hosting',
		topics: [
			{
				slug: 'library',
				icon: Books
			},
			{
				slug: 'host',
				icon: Screen
			},
			{
				slug: 'settings',
				icon: Gear
			},
			{
				slug: 'teams',
				icon: People
			},
			{
				slug: 'points',
				icon: Podium
			}
		]
	},
	{
		name: 'making',
		topics: [
			{
				slug: 'first-quiz',
				icon: Pencil
			},
			{
				slug: 'editing',
				icon: EditPencil
			},
			{
				slug: 'questions',
				icon: QuestionCards
			},
			{
				slug: 'pictures',
				icon: Picture
			},
			{
				slug: 'spreadsheets',
				icon: Sheet
			}
		]
	},
	{
		name: 'keeping',
		topics: [
			{
				slug: 'saving',
				icon: Browser
			},
			{
				slug: 'sharing',
				icon: Share
			},
			{
				slug: 'publishing',
				icon: PaperPlane
			},
			{
				slug: 'reports',
				icon: Bars
			}
		]
	},
	{
		name: 'devices',
		topics: [
			{
				slug: 'join',
				icon: Phone
			},
			{
				slug: 'practice',
				icon: Dumbbell
			},
			{
				slug: 'player-data',
				icon: Privacy
			},
			{
				slug: 'accessibility',
				icon: OpenArms
			},
			{
				slug: 'app',
				icon: Download
			},
			{
				slug: 'problems',
				icon: Warning
			}
		]
	}
];
