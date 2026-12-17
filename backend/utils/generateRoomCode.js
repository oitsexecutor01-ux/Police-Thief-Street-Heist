const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a 6-character uppercase alphanumeric room code,
 * excluding ambiguous characters (0, O, 1, I).
 * @param {number} length
 * @returns {string}
 */
const generateRoomCode = (length = 6) => {
  const bytes = crypto.randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return code;
};

module.exports = generateRoomCode;
