// Which build this is. `npm run dev` and `npm run build:debug` carry the debug options; `npm run build` (the public web build) does not.

/** True when debug options exist at all: query-string cheats, the tuning menu, Settings > Debug and the console handles. */
export const kDebugBuild: boolean = import.meta.env.DEV || import.meta.env.MODE === 'debug';

/** localStorage key prefix. The debug web build keeps its own saves, so it can never damage the public build's. */
export const kStorePrefix: string = import.meta.env.MODE === 'debug' ? 'blessed-company-debug' : 'blessed-company';
