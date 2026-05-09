import { google } from 'googleapis';
import { createReadStream, existsSync } from 'fs';
import { basename } from 'path';
import { Readable } from 'stream';

let driveClient = null;

function getDriveClient() {
  if (driveClient) return driveClient;

  const credPath = process.env.GOOGLE_DRIVE_CREDENTIALS;
  if (!credPath || !existsSync(credPath)) {
    throw new Error(`Google Drive credentials not found at: ${credPath}`);
  }

  const auth = new google.auth.GoogleAuth({
    keyFile: credPath,
    scopes: ['https://www.googleapis.com/auth/drive.file'],
  });

  driveClient = google.drive({ version: 'v3', auth });
  return driveClient;
}

async function uploadToDrive(name, mimeType, body) {
  const drive = getDriveClient();
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;

  const res = await drive.files.create({
    requestBody: {
      name,
      parents: folderId ? [folderId] : [],
    },
    media: { mimeType, body },
    fields: 'id',
  });

  const fileId = res.data.id;

  await drive.permissions.create({
    fileId,
    requestBody: { role: 'reader', type: 'anyone' },
  });

  return `https://drive.google.com/uc?export=download&id=${fileId}`;
}

/**
 * Uploads a local file to Google Drive and returns a public URL.
 * @param {string} filePath - Local path to the file
 * @param {string} [mimeType] - MIME type
 * @returns {Promise<string>} Public URL of the uploaded file
 */
export async function uploadFileToDrive(filePath, mimeType = 'image/jpeg') {
  return uploadToDrive(basename(filePath), mimeType, createReadStream(filePath));
}

/**
 * Downloads an image from a URL, uploads it to Google Drive,
 * and returns a public URL. Used for Discord attachment → Drive flow.
 * @param {string} url - Remote URL to download from
 * @param {string} filename - Name to use on Drive
 * @returns {Promise<string>} Public URL of the uploaded file
 */
export async function uploadFromUrlToDrive(url, filename) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to download image: ${response.statusText}`);

  const contentType = response.headers.get('content-type') || 'image/jpeg';
  const buffer = Buffer.from(await response.arrayBuffer());
  const stream = Readable.from(buffer);

  return uploadToDrive(filename, contentType, stream);
}
