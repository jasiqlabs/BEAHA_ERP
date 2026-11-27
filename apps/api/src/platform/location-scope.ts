/** Neutral scope capability. BE-02 later supplies an actual resolver at composition. */
export type ScopeRequest = Readonly<{ actorId: string; action: string; locationId: string }>;
export interface LocationScopeResolver {
  permits(request: ScopeRequest): Promise<boolean>;
}
export const denyUndeliveredLocationScope: LocationScopeResolver = Object.freeze({
  async permits(_request: ScopeRequest) { return false; },
});
