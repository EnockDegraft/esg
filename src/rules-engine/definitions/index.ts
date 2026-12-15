import { createEngine } from '../validate';
import formV1 from './form.v1.json';
import rulesV1 from './rules.v1.json';
import rulesV2 from './rules.v2.json';

/** Rule set v1 with form v1. Validated once at import, so a broken definition fails at startup. */
export const engineV1 = createEngine(rulesV1, formV1);

/** The engine new forms are judged by. Submitted forms keep the version stored with them. */
export const engineV2 = createEngine(rulesV2, formV1);
export const currentEngine = engineV2;
