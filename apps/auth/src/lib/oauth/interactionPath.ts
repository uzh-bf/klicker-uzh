// Path of the consent page for one authorization request. Kept free of other
// imports so the request proxy can use it.
export const INTERACTION_PATH = '/oauth/interaction'

const INTERACTION_TARGET = /^\/oauth\/interaction\/[A-Za-z0-9_-]{1,128}$/

/**
 * Whether a login return target is the consent page of an authorization
 * request on this app. Only this exact relative path shape is accepted, so
 * it cannot point anywhere else.
 */
export function isOAuthInteractionTarget(target: string | null): boolean {
  return typeof target === 'string' && INTERACTION_TARGET.test(target)
}
