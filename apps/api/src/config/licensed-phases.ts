/** The raw `LICENSED_PHASES` deployment setting (D-96); parsed in the feature-flag catalogue, validated in env.schema. */
export const licensedPhasesRaw = (): string | undefined => process.env['LICENSED_PHASES'];
