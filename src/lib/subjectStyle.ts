import type { Component } from 'svelte';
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
import MusicNote from '~icons/material-symbols/music-note';
import Palette from '~icons/material-symbols/palette';
import Payments from '~icons/material-symbols/payments';
import Public from '~icons/material-symbols/public';
import Quiz from '~icons/material-symbols/quiz';
import Science from '~icons/material-symbols/science';
import TheaterComedy from '~icons/material-symbols/theater-comedy';
import Translate from '~icons/material-symbols/translate';
import type { subjects } from './types';

/** An icon per subject, for the library's subject rows */
const ICONS: Record<(typeof subjects)[number], Component> = {
	Art: Palette,
	Business: BusinessCenter,
	'Computer Science': Computer,
	'Culture and Traditions': TheaterComedy,
	'English Language Arts': MenuBook,
	Finance: Payments,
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
	Trivia: Quiz
};

export const subjectIcon = (subject: string | undefined): Component =>
	(subject && ICONS[subject as keyof typeof ICONS]) || Quiz;
