/**
 * @param {unknown} value
 * @param {Record<string, string>} actionLabels
 * @returns {{ actionKey: import('../types').ActivityLogDisplayActionKey; unknownActionKey?: string }}
 */
export function normalizeActivityLogAction(value, actionLabels) {
  if (
    typeof value === 'string' &&
    value !== 'unknown' &&
    Object.prototype.hasOwnProperty.call(actionLabels, value)
  ) {
    return { actionKey: /** @type {import('../types').ActivityLogActionKey} */ (value) };
  }

  return {
    actionKey: 'unknown',
    ...(typeof value === 'string' && value.length > 0 ? { unknownActionKey: value } : {}),
  };
}
