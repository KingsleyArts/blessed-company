// There is one build. `npm run dev` carries the debug options; `npm run build` (the web build) does not.

/** True when debug options exist at all: query-string cheats, the tuning menu, Settings > Debug and the console handles. */
export const kDebugBuild: boolean = import.meta.env.DEV;

/** localStorage key prefix. */
export const kStorePrefix: string = 'blessed-company';
