/**
 * Extracts a human-readable error message from an Axios error or generic Error.
 * @param {unknown} error
 * @param {string} fallback
 * @returns {string}
 */
export const extractErrorMessage = (
  error,
  fallback = 'Something went wrong. Please try again.'
) => {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (error?.message) {
    return error.message;
  }
  return fallback;
};

/**
 * Formats an ISO timestamp into a concise readable date.
 * @param {string | Date} dateValue
 * @returns {string}
 */
export const formatShortDate = (dateValue) => {
  if (!dateValue) return '—';
  const date = new Date(dateValue);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};
