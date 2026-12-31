/**
 * Links for the license names used in library attribution
 * ("CC BY-SA 4.0", "CC0 1.0", "Public domain", ...)
 */

/** What everything published from Fuiz is under, as the terms and the publish form say */
export const PUBLISHED_LICENSE = 'CC BY 4.0';

/** "CC BY-SA 3.0", optionally ported to a jurisdiction: "CC BY-SA 3.0 de" */
const CREATIVE_COMMONS = /^CC (BY(?:-SA|-NC|-ND|-NC-SA|-NC-ND)?) (\d\.\d)(?: ([a-z]{2,3}))?$/i;

/** Where the license text is, for the licenses Commons and the library sources use */
export function licenseUrl(license: string | undefined | null): string | undefined {
	if (!license) return undefined;
	const name = license.trim();
	const cc = name.match(CREATIVE_COMMONS);
	if (cc) {
		const port = cc[3] ? `${cc[3].toLowerCase()}/` : '';
		return `https://creativecommons.org/licenses/${cc[1].toLowerCase()}/${cc[2]}/${port}`;
	}
	if (/^CC0( 1\.0)?$/i.test(name)) return 'https://creativecommons.org/publicdomain/zero/1.0/';
	const gfdl = name.match(/^GFDL (1\.[123])$/i);
	if (gfdl) return `https://www.gnu.org/licenses/old-licenses/fdl-${gfdl[1]}.html`;
	if (/^OGL 3\.0$/i.test(name)) {
		return 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/';
	}
	if (/^FAL$/i.test(name)) return 'https://artlibre.org/licence/lal/en/';
	return undefined;
}
