import type { Component } from 'svelte';
import * as m from '$lib/paraglide/messages.js';
import { getLocale, type Locale } from '$lib/paraglide/runtime';
import BusinessCenter from '~icons/material-symbols/business-center';
import Calculate from '~icons/material-symbols/calculate';
import Celebration from '~icons/material-symbols/celebration';
import Computer from '~icons/material-symbols/computer';
import Diversity3 from '~icons/material-symbols/diversity-3';
import Gavel from '~icons/material-symbols/gavel';
import Groups from '~icons/material-symbols/groups';
import HistoryEdu from '~icons/material-symbols/history-edu';
import Lightbulb from '~icons/material-symbols/lightbulb';
import MenuBook from '~icons/material-symbols/menu-book';
import Movie from '~icons/material-symbols/movie';
import MusicNote from '~icons/material-symbols/music-note';
import Palette from '~icons/material-symbols/palette';
import Payments from '~icons/material-symbols/payments';
import Public from '~icons/material-symbols/public';
import Quiz from '~icons/material-symbols/quiz';
import Science from '~icons/material-symbols/science';
import SportsEsports from '~icons/material-symbols/sports-esports';
import SportsSoccer from '~icons/material-symbols/sports-soccer';
import TheaterComedy from '~icons/material-symbols/theater-comedy';
import Translate from '~icons/material-symbols/translate';
import { subjects } from './types';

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
