import { uploadFromUrlToDrive } from './googleDrive.js';

const IMAGE_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

/**
 * Extracts image info from a slash command interaction without uploading.
 * Returns an object describing the image source so the upload can be deferred
 * until after the modal is submitted (avoiding Discord's 3s interaction timeout).
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 * @returns {{ attachment: { url: string, name: string, contentType: string } } | { url: string } | null}
 */
export function extractImageSource(interaction) {
  const attachment = interaction.options.getAttachment('image');
  const urlString = interaction.options.getString('image_url');

  if (attachment) {
    if (!IMAGE_CONTENT_TYPES.includes(attachment.contentType)) {
      throw new Error(`Unsupported image type: ${attachment.contentType}. Use JPEG, PNG, GIF, or WebP.`);
    }
    return { attachment: { url: attachment.url, name: attachment.name, contentType: attachment.contentType } };
  }

  if (urlString) return { url: urlString };
  return null;
}

/**
 * Resolves an image source to a public URL.
 * If it's a Discord attachment, uploads to Google Drive first.
 * @param {{ attachment?: object, url?: string } | null} source
 * @returns {Promise<string|null>}
 */
export async function resolveImageUrl(source) {
  if (!source) return null;
  if (source.attachment) {
    return uploadFromUrlToDrive(source.attachment.url, source.attachment.name);
  }
  return source.url ?? null;
}
