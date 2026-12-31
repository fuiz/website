// Makes src/lib/paraglide from the translations, for the type check. The build and the tests do
// it themselves.
import { compile } from '@inlang/paraglide-js';
import { paraglideOptions } from '../paraglide.config';

await compile(paraglideOptions);
