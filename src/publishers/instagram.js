import axios from 'axios';

const BASE_URL = 'https://graph.facebook.com/v21.0';

/**
 * Posts to Instagram via Meta Graph API.
 * Requires imageUrl — Instagram does not support text-only posts via API.
 * @param {{ caption: string, imageUrl?: string }} options
 */
export async function postToInstagram({ caption, imageUrl }) {
  const accountId = process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID;
  const token = process.env.INSTAGRAM_ACCESS_TOKEN;

  if (!imageUrl) {
    throw new Error('Instagram requires an image URL — text-only posts are not supported via the API.');
  }

  // Step 1: Create a media container
  const containerRes = await axios.post(
    `${BASE_URL}/${accountId}/media`,
    {
      image_url: imageUrl,
      caption,
      access_token: token,
    }
  );

  const containerId = containerRes.data.id;

  // Step 2: Publish the container
  await axios.post(
    `${BASE_URL}/${accountId}/media_publish`,
    {
      creation_id: containerId,
      access_token: token,
    }
  );
}
