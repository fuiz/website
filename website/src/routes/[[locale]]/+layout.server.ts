import { env } from '$env/dynamic/public';
import { getOffers } from '$lib/server/library';
import type { LayoutServerLoad } from './$types';

export const load = (async ({ fetch }) => {
	const offers = await getOffers(fetch);
	return {
		selfHosted: env.PUBLIC_SELF_HOSTED === 'true',
		showLibrary: offers.library,
		showPublish: offers.publishing,
		showPictureSearch: offers.pictures
	};
}) satisfies LayoutServerLoad;
