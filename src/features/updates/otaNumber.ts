/**
 * Which over-the-air update of its version this code ships in: 1 for the first, shown as "1.1.0.1".
 * Nobody edits it: the "OTA update" workflow works out the next one and writes it here on its own
 * machine just before it publishes (scripts/ota-number.js), so in the repository it is always 0.
 */
export const OTA_COUNT: number = 0;
