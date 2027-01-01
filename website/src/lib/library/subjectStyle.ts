import type { Component } from 'svelte';
import * as m from '$lib/paraglide/messages.js';
import { getLocale, type Locale } from '$lib/paraglide/runtime';
import { subjects } from '$lib/types';
import Payments from '~icons/ui/banknote';
import BusinessCenter from '~icons/ui/briefcase';
import Lightbulb from '~icons/ui/bulb';
import Calculate from '~icons/ui/calculator';
import Movie from '~icons/ui/clapperboard';
import Computer from '~icons/ui/computer';
import Public from '~icons/ui/earth';
import Science from '~icons/ui/flask';
import SportsSoccer from '~icons/ui/football';
import SportsEsports from '~icons/ui/gamepad';
import Gavel from '~icons/ui/gavel';
import Celebration from '~icons/ui/gift';
import Diversity3 from '~icons/ui/heart-bubble';
import TheaterComedy from '~icons/ui/masks';
import MusicNote from '~icons/ui/notes';
import MenuBook from '~icons/ui/open-book';
import Palette from '~icons/ui/palette';
import Groups from '~icons/ui/people';
import Quiz from '~icons/ui/question-cards';
import HistoryEdu from '~icons/ui/temple';
import Translate from '~icons/ui/translate';

type Subject = (typeof subjects)[number];

/** An icon per subject, for the library's subject rows */
const ICONS: Record<Subject, Component> = {
	Art: Palette,
	Business: BusinessCenter,
	'Computer Science': Computer,
	'Culture and Traditions': TheaterComedy,
	'English Language Arts': MenuBook,
	'Film and TV': Movie,
	Finance: Payments,
	Games: SportsEsports,
	'General Knowledge': Lightbulb,
	Geography: Public,
	History: HistoryEdu,
	Languages: Translate,
	Law: Gavel,
	Math: Calculate,
	Music: MusicNote,
	Science: Science,
	Seasonal: Celebration,
	'Social Emotional Learning': Diversity3,
	'Social Studies': Groups,
	Sports: SportsSoccer,
	Trivia: Quiz
};

export const subjectIcon = (subject: string | undefined): Component =>
	(subject && ICONS[subject as keyof typeof ICONS]) || Quiz;

const LABELS: Record<Subject, typeof m.subject_art> = {
	Art: m.subject_art,
	Business: m.subject_business,
	'Computer Science': m.subject_computer_science,
	'Culture and Traditions': m.subject_culture,
	'English Language Arts': m.subject_english_arts,
	'Film and TV': m.subject_film_tv,
	Finance: m.subject_finance,
	Games: m.subject_games,
	'General Knowledge': m.subject_general_knowledge,
	Geography: m.subject_geography,
	History: m.subject_history,
	Languages: m.subject_languages,
	Law: m.subject_law,
	Math: m.subject_math,
	Music: m.subject_music,
	Science: m.subject_science,
	Seasonal: m.subject_seasonal,
	'Social Emotional Learning': m.subject_social_emotional,
	'Social Studies': m.subject_social_studies,
	Sports: m.subject_sports,
	Trivia: m.subject_trivia
};

/** A subject's name in the site language; subjects are stored by their English names */
export const subjectLabel = (subject: string): string => LABELS[subject as Subject]?.() ?? subject;

/** The subjects in the site language's alphabetical order, to pick from */
export const subjectsByLabel = (): Subject[] =>
	subjects.toSorted((a, b) => subjectLabel(a).localeCompare(subjectLabel(b), getLocale()));

/** The subject with this name in a site language, whatever its case and accents */
export function subjectNamed(name: string, locale: Locale): Subject | undefined {
	const same = new Intl.Collator(locale, { sensitivity: 'base', ignorePunctuation: true }).compare;
	return subjects.find((subject) => same(LABELS[subject]({}, { locale }), name.trim()) === 0);
}
