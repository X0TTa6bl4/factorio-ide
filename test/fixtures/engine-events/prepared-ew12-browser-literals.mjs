export const isolatedWorker = {
  appIdb: true, appCache: true, guestIdb: false, guestCache: false,
  connectBlocked: true, scriptBlocked: true, externalRequests: 0,
  controlFetch: true, controlImport: true, live: true, revoked: true,
};
export const loaded = { creates: 1, imports: 1, revokes: 1, loaded: true, blocked: false, byteChanged: false };
export const rejected = { creates: 0, imports: 0, revokes: 0, loaded: false, blocked: false, byteChanged: false };
export const blocked = { creates: 1, imports: 1, revokes: 1, loaded: false, blocked: true, byteChanged: false };
