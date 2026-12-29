/**
 * @param {{ is_blocked?: boolean | null } | null | undefined} service
 * @returns {boolean}
 */
export function isServiceBlocked(service) {
  return service?.is_blocked === true;
}
