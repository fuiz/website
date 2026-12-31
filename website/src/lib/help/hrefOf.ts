import type { Found } from './search';

export const hrefOf = ({ slug, id }: Pick<Found, 'slug' | 'id'>) =>
	`/help/${slug}${id ? `#${id}` : ''}`;
