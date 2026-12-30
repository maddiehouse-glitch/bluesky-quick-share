import { Agent } from '@atproto/api';
import { BrowserOAuthClient } from '@atproto/oauth-client-browser';
import './style.css';

const $ = (id) => document.getElementById(id);
const show = (id) => { $(id).hidden = false; };
const hide = (id) => { $(id).hidden = true; };
const setError = (message) => { $('error').textContent = message || ''; };

function readSharePayload() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const share = hash.get('share');
  // OAuth uses the URL fragment by default. Never clear its code/state before init().
  if (!share) return '';
  let payload = {};
  try { payload = JSON.parse(share); } catch {}
  history.replaceState(null, '', location.pathname + location.search);
  let text = (payload.text || '').trim();
  const url = (payload.url || '').trim();
  if (url && !text.includes(url)) text = [text, url].filter(Boolean).join('\n');
  if (!text && payload.title) text = payload.title;
  return text;
}

const initialText = readSharePayload();
const savedDraft = sessionStorage.getItem('bskyQuickShareDraft');
$('postText').value = savedDraft ?? initialText;
$('count').textContent = String($('postText').value.length);
$('postText').addEventListener('input', () => {
  const value = $('postText').value;
  $('count').textContent = String(value.length);
  sessionStorage.setItem('bskyQuickShareDraft', value);
});

let oauthClient;
let currentSession;
let agent;

async function initialize() {
  try {
    const metadataUrl = new URL('./client-metadata.json', location.href).href;
    oauthClient = await BrowserOAuthClient.load({
      clientId: metadataUrl,
      handleResolver: 'https://bsky.social/'
    });
    const result = await oauthClient.init();
    currentSession = result?.session;
    if (currentSession) {
      agent = new Agent(currentSession);
      showComposer();
    } else {
      hide('composer');
      show('login');
      $('status').textContent = 'Connect your Bluesky account to publish.';
    }
  } catch (err) {
    $('status').textContent = 'Setup is not complete.';
    setError(`OAuth setup error: ${err?.message || err}\nCheck client-metadata.json and its HTTPS deployment URL.`);
  }
}

function showComposer() {
  hide('login'); hide('success'); show('composer');
  $('status').textContent = 'Ready to publish.';
  $('account').textContent = `Connected as ${currentSession.did}`;
}

$('signin').addEventListener('click', async () => {
  setError('');
  const handle = $('handle').value.trim();
  if (!handle) return setError('Enter your Bluesky handle.');
  $('signin').disabled = true;
  try {
    // signIn persists the OAuth state/PKCE verifier before navigating away.
    // authorize() only creates an authorization URL and must not be used as the browser flow.
    await oauthClient.signIn(handle);
  } catch (err) {
    setError(`Could not start Bluesky login: ${err?.message || err}`);
    $('signin').disabled = false;
  }
});

$('publish').addEventListener('click', async () => {
  setError('');
  const text = $('postText').value.trim();
  if (!text) return setError('Write something before publishing.');
  if (text.length > 300) return setError('The post is over the 300-character limit.');
  $('publish').disabled = true;
  $('publish').textContent = 'Publishing…';
  try {
    const result = await agent.post({ text });
    sessionStorage.removeItem('bskyQuickShareDraft');
    const rkey = result.uri.split('/').pop();
    const postUrl = `https://bsky.app/profile/${encodeURIComponent(currentSession.did)}/post/${encodeURIComponent(rkey)}`;
    $('postUrl').value = postUrl;
    $('openPost').href = postUrl;
    hide('composer'); show('success');
    $('status').textContent = 'Published successfully.';
  } catch (err) {
    setError(`Publishing failed: ${err?.message || err}\nYour post was not confirmed. Check your connection before retrying.`);
  } finally {
    $('publish').disabled = false;
    $('publish').textContent = 'Publish on Bluesky';
  }
});

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('postUrl').value);
    $('copy').textContent = 'Copied!';
    setTimeout(() => $('copy').textContent = 'Copy post link', 1600);
  } catch {
    $('postUrl').select();
    setError('Clipboard access was blocked. The link is selected; press Ctrl+C to copy it.');
  }
});

initialize();
