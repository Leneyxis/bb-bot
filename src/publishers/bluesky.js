import { AtpAgent, RichText } from '@atproto/api';

const CHAR_LIMIT = 300;
let agent = null;

async function getAgent() {
  if (agent) return agent;
  agent = new AtpAgent({ service: 'https://bsky.social' });
  await agent.login({
    identifier: process.env.BLUESKY_IDENTIFIER,
    password: process.env.BLUESKY_PASSWORD,
  });
  return agent;
}

/**
 * Posts a text (+ optional image) to Bluesky.
 * @param {{ caption: string, imageUrl?: string }} options
 */
export async function postToBluesky({ caption, imageUrl }) {
  const bsky = await getAgent();

  const text = caption.length > CHAR_LIMIT ? caption.slice(0, CHAR_LIMIT - 1) + '…' : caption;

  const rt = new RichText({ text });
  await rt.detectFacets(bsky);

  const postRecord = {
    $type: 'app.bsky.feed.post',
    text: rt.text,
    facets: rt.facets,
    createdAt: new Date().toISOString(),
  };

  if (imageUrl) {
    const imageBlob = await uploadImageFromUrl(bsky, imageUrl);
    postRecord.embed = {
      $type: 'app.bsky.embed.images',
      images: [{ image: imageBlob, alt: '' }],
    };
  }

  await bsky.post(postRecord);
}

async function uploadImageFromUrl(bsky, url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch image: ${response.statusText}`);

  const buffer = Buffer.from(await response.arrayBuffer());
  const contentType = response.headers.get('content-type') || 'image/jpeg';

  const { data } = await bsky.uploadBlob(buffer, { encoding: contentType });
  return data.blob;
}
