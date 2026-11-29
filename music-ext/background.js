// Venator Musique — InnerTube (API interne de YouTube / YouTube Music), sans pub.
const audio = document.getElementById('a');

/* ---------- InnerTube ---------- */
const CLIENTS = {
  WEB_REMIX: { host:'https://music.youtube.com', origin:'https://music.youtube.com',
    ctx:{ clientName:'WEB_REMIX', clientVersion:'1.20241127.01.00', hl:'fr', gl:'FR' },
    ua:'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0' },
  ANDROID_VR: { host:'https://www.youtube.com', origin:'https://www.youtube.com',
    ctx:{ clientName:'ANDROID_VR', clientVersion:'1.65.10', deviceMake:'Oculus', deviceModel:'Quest 3',
          androidSdkVersion:32, osName:'Android', osVersion:'12L', hl:'fr', gl:'FR' },
    ua:'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip' },
  IOS: { host:'https://www.youtube.com', origin:'https://www.youtube.com',
    ctx:{ clientName:'IOS', clientVersion:'20.10.4', deviceMake:'Apple', deviceModel:'iPhone16,2',
          osName:'iPhone', osVersion:'18.3.2.22D82', hl:'fr', gl:'FR' },
    ua:'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)' },
  ANDROID: { host:'https://www.youtube.com', origin:'https://www.youtube.com',
    ctx:{ clientName:'ANDROID', clientVersion:'20.10.38', androidSdkVersion:30, osName:'Android', osVersion:'11', hl:'fr', gl:'FR' },
    ua:'com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip' },
};

// fetch() ne peut pas fixer User-Agent/Origin : on les réécrit ici.
const pending = new Map();
browser.webRequest.onBeforeSendHeaders.addListener(d => {
  const c = CLIENTS[(d.requestHeaders.find(h => h.name === 'X-Venator-Client') || {}).value];
  if (!c) return {};
  const h = d.requestHeaders.filter(h => !/^(x-venator-client|user-agent|origin|referer|cookie)$/i.test(h.name));
  h.push({ name:'User-Agent', value:c.ua }, { name:'Origin', value:c.origin }, { name:'Referer', value:c.origin + '/' });
  return { requestHeaders:h };
}, { urls:['https://music.youtube.com/youtubei/*', 'https://www.youtube.com/youtubei/*'] }, ['blocking', 'requestHeaders']);

async function it(client, endpoint, body) {
  const c = CLIENTS[client];
  const r = await fetch(`${c.host}/youtubei/v1/${endpoint}?prettyPrint=false`, {
    method:'POST', credentials:'omit',
    headers:{ 'content-type':'application/json', 'X-Venator-Client':client },
    body:JSON.stringify({ context:{ client:c.ctx }, ...body }) });
  if (!r.ok) throw new Error(`InnerTube ${endpoint} : HTTP ${r.status}`);
  return r.json();
}

const walk = (o, key, out = []) => {
  if (o && typeof o === 'object') {
    if (key in o) out.push(o[key]);
    for (const v of Object.values(o)) walk(v, key, out);
  }
  return out;
};
const txt = t => (t?.runs || []).map(r => r.text).join('') || t?.simpleText || '';
const thumb = o => { const t = walk(o, 'thumbnails')[0] || []; return (t[t.length - 1]?.url || '').replace(/=w\d+-h\d+/, '=w226-h226'); };

function parseItem(r) {
  const id = r.playlistItemData?.videoId || walk(r, 'videoId')[0];
  if (!id) return null;
  const cols = (r.flexColumns || []).map(c => txt(c.musicResponsiveListItemFlexColumnRenderer?.text));
  const sub = (cols[1] || '').split(' • ');
  return { id, title:cols[0] || '?', artist:sub[0] === 'Titre' || sub[0] === 'Song' ? sub[1] : sub[0],
           duration:sub[sub.length - 1], thumb:thumb(r.thumbnail) };
}

async function search(q) {
  // params = filtre « Titres » de YouTube Music
  const j = await it('WEB_REMIX', 'search', { query:q, params:'EgWKAQIIAWoKEAkQBRAKEAMQBA==' });
  return walk(j, 'musicResponsiveListItemRenderer').map(parseItem).filter(Boolean);
}

async function radio(id) {
  const j = await it('WEB_REMIX', 'next', { videoId:id, playlistId:'RDAMVM' + id, isAudioOnly:true });
  return walk(j, 'playlistPanelVideoRenderer').map(v => ({
    id:v.videoId, title:txt(v.title), artist:txt(v.shortBylineText), duration:txt(v.lengthText), thumb:thumb(v.thumbnail),
  })).filter(t => t.id);
}

const urlCache = new Map();
async function streamUrl(id) {
  const c = urlCache.get(id);
  if (c && c.exp > Date.now()) return c.url;
  let err;
  for (const client of ['IOS', 'ANDROID', 'ANDROID_VR']) {
    try {
      const j = await it(client, 'player', { videoId:id, contentCheckOk:true, racyCheckOk:true });
      if (j.playabilityStatus?.status !== 'OK') { err = new Error(j.playabilityStatus?.reason || 'Indisponible'); continue; }
      const fmts = (j.streamingData?.adaptiveFormats || []).filter(f => f.url && f.mimeType.startsWith('audio/'));
      const ok = fmts.filter(f => audio.canPlayType(f.mimeType));
      const best = (ok.length ? ok : fmts).sort((a, b) => b.bitrate - a.bitrate)[0];
      if (!best) { err = new Error('Aucun flux audio'); continue; }
      urlCache.set(id, { url:best.url, exp:Date.now() + 5 * 3600e3 });
      return best.url;
    } catch (e) { err = e; }
  }
  throw err;
}

/* ---------- Import Spotify (sans clé API : page « embed » publique, ≤ 100 titres) ---------- */
async function spotify(link) {
  const m = link.match(/(playlist|album|track)[/:]([A-Za-z0-9]{22})/);
  if (!m) throw new Error('Lien Spotify invalide');
  const r = await fetch(`https://open.spotify.com/embed/${m[1]}/${m[2]}`, { credentials:'omit' });
  if (!r.ok) throw new Error(`Spotify : HTTP ${r.status}`);
  const html = await r.text();
  const j = JSON.parse(html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  const e = j.props.pageProps.state.data.entity;
  const list = e.trackList || [{ title:e.title || e.name, subtitle:(e.artists || []).map(a => a.name).join(', ') }];
  const cover = (e.coverArt?.sources || e.visualIdentity?.image || []).sort((a, b) => (b.width || 0) - (a.width || 0))[0]?.url || '';
  return { name:e.name || e.title, cover, tracks:list.map(t => ({ title:t.title, artist:t.subtitle || '',
    duration:t.duration ? fmt(t.duration / 1000) : '' })) };
}
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Texte collé ou CSV Exportify : « Artiste - Titre » par ligne, ou colonnes Track Name / Artist Name(s)
function parseText(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  const csv = l => { const out = []; let cur = '', q = false;
    for (const c of l) { if (c === '"') q = !q; else if (c === ',' && !q) { out.push(cur); cur = ''; } else cur += c; }
    return out.concat(cur); };
  const head = csv(lines[0] || '').map(h => h.toLowerCase());
  const ti = head.indexOf('track name'), ai = head.findIndex(h => h.startsWith('artist name'));
  if (ti >= 0) return lines.slice(1).map(csv).map(c => ({ title:c[ti], artist:(c[ai] || '').replace(/;/g, ', ') })).filter(t => t.title);
  return lines.map(l => { const [a, ...t] = l.split(' - '); return t.length ? { artist:a.trim(), title:t.join(' - ').trim() } : { title:l.trim(), artist:'' }; });
}

/* ---------- Playlists ---------- */
let playlists = [];
const savePl = () => browser.storage.local.set({ playlists });
const newId = () => Math.random().toString(36).slice(2, 10);

// Les titres importés n'ont pas encore d'id YouTube : on les trouve au moment de la lecture.
async function resolve(t) {
  if (t.id) return t;
  const r = (await search(`${t.title} ${t.artist}`))[0];
  if (!r) throw new Error('introuvable sur YouTube Music');
  Object.assign(t, { id:r.id, thumb:t.thumb || r.thumb, duration:t.duration || r.duration });
  for (const p of playlists) for (const x of p.tracks) if (!x.id && x.title === t.title && x.artist === t.artist) Object.assign(x, { id:t.id, thumb:t.thumb });
  savePl();
  return t;
}

/* ---------- Lecteur ---------- */
const S = { queue:[], index:-1, error:'', loading:false, shuffle:false, repeat:false, source:'' };
const cur = () => S.queue[S.index];
const state = () => ({ ...S, paused:audio.paused, time:audio.currentTime, dur:audio.duration || 0, volume:audio.volume });
const push = () => browser.runtime.sendMessage({ type:'state', state:state() }).catch(() => {});
const persist = () => browser.storage.local.set({ queue:S.queue, index:S.index, volume:audio.volume, shuffle:S.shuffle, repeat:S.repeat });

let token = 0;
async function play(i, skips = 0) {
  if (i < 0 || i >= S.queue.length) return;
  const my = ++token;
  S.index = i; S.error = ''; S.loading = true; push(); persist();
  const t = cur();
  try {
    await resolve(t);
    const url = await streamUrl(t.id);
    if (my !== token) return;
    audio.src = url;
    await audio.play();
    if ('mediaSession' in navigator) navigator.mediaSession.metadata =
      new MediaMetadata({ title:t.title, artist:t.artist, artwork:t.thumb ? [{ src:t.thumb, sizes:'226x226' }] : [] });
    // radio automatique quand la file se termine
    if (S.index >= S.queue.length - 2 && !S.repeat) radio(t.id).then(r => {
      const have = new Set(S.queue.map(q => q.id));
      S.queue.push(...r.filter(x => !have.has(x.id))); persist(); push();
    }).catch(() => {});
  } catch (e) {
    if (my !== token) return;
    if (t.id) urlCache.delete(t.id);
    S.error = `${t.title} : ${e.message}`;
    if (skips < 3 && i + 1 < S.queue.length) { S.loading = false; return play(i + 1, skips + 1); }
  }
  if (my === token) { S.loading = false; push(); }
}
const next = () => S.index + 1 < S.queue.length ? play(S.index + 1) : S.repeat && play(0);
const prev = () => audio.currentTime > 4 ? (audio.currentTime = 0) : play(Math.max(0, S.index - 1));
const toggle = () => cur() && (audio.src ? (audio.paused ? audio.play() : audio.pause()) : play(S.index));
const shuffled = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

function playList(tracks, i = 0, source = '') {
  const list = tracks.map(t => ({ ...t }));
  if (S.shuffle) { const first = list.splice(i, 1)[0]; S.queue = [first, ...shuffled(list)]; i = 0; }
  else S.queue = list;
  S.source = source;
  return play(i);
}

audio.addEventListener('ended', next);
audio.addEventListener('error', () => { if (cur() && audio.src) { urlCache.delete(cur().id); S.error = 'Erreur de lecture'; push(); } });
for (const ev of ['play', 'pause', 'timeupdate', 'volumechange', 'durationchange']) audio.addEventListener(ev, push);
if ('mediaSession' in navigator) for (const [a, f] of [['play', toggle], ['pause', toggle], ['nexttrack', next], ['previoustrack', prev]])
  navigator.mediaSession.setActionHandler(a, f);
browser.commands.onCommand.addListener(c => c === 'toggle' ? toggle() : c === 'next' && next());

browser.storage.local.get(['queue', 'index', 'volume', 'playlists', 'shuffle', 'repeat']).then(d => {
  S.queue = d.queue || []; S.index = d.index ?? -1; audio.volume = d.volume ?? 1;
  S.shuffle = !!d.shuffle; S.repeat = !!d.repeat; playlists = d.playlists || [];
});

// Icône → ouvre (ou ramène) l'onglet du lecteur
browser.browserAction.onClicked.addListener(async () => {
  const url = browser.runtime.getURL('player.html');
  const [tab] = await browser.tabs.query({ url });
  if (tab) { browser.tabs.update(tab.id, { active:true }); browser.windows.update(tab.windowId, { focused:true }); }
  else browser.tabs.create({ url });
});

browser.runtime.onMessage.addListener(async m => {
  switch (m.type) {
    case 'get':      return state();
    case 'search':   return search(m.q);
    case 'playNow':  S.queue = [{ ...m.track }]; S.source = ''; await play(0); return;
    case 'playList': await playList(m.tracks, m.i, m.source); return;
    case 'enqueue':  S.queue.splice(m.next ? S.index + 1 : S.queue.length, 0, { ...m.track }); persist(); push(); return;
    case 'playAt':   await play(m.i); return;
    case 'remove':
      S.queue.splice(m.i, 1);
      if (m.i < S.index) S.index--;
      else if (m.i === S.index) { audio.pause(); audio.removeAttribute('src'); S.index = Math.min(S.index, S.queue.length - 1); }
      persist(); push(); return;
    case 'toggle':  toggle(); return;
    case 'next':    next(); return;
    case 'prev':    prev(); return;
    case 'seek':    audio.currentTime = m.t; return;
    case 'volume':  audio.volume = m.v; persist(); return;
    case 'shuffle': S.shuffle = !S.shuffle; persist(); push(); return;
    case 'repeat':  S.repeat = !S.repeat; persist(); push(); return;
    case 'clear':   audio.pause(); audio.removeAttribute('src'); S.queue = []; S.index = -1; persist(); push(); return;

    case 'playlists': return playlists;
    case 'importSpotify': { const p = { id:newId(), ...(await spotify(m.url)), from:'spotify' }; playlists.push(p); savePl(); return p; }
    case 'importText': {
      const tracks = parseText(m.text); if (!tracks.length) throw new Error('Aucun titre reconnu');
      const p = { id:newId(), name:m.name || 'Playlist importée', cover:'', tracks }; playlists.push(p); savePl(); return p;
    }
    case 'createPlaylist': { const p = { id:newId(), name:m.name, cover:'', tracks:[] }; playlists.push(p); savePl(); return p; }
    case 'addToPlaylist': playlists.find(p => p.id === m.pid)?.tracks.push({ ...m.track }); savePl(); return;
    case 'removeFromPlaylist': playlists.find(p => p.id === m.pid)?.tracks.splice(m.i, 1); savePl(); return;
    case 'renamePlaylist': { const p = playlists.find(p => p.id === m.pid); if (p) p.name = m.name; savePl(); return; }
    case 'deletePlaylist': playlists = playlists.filter(p => p.id !== m.pid); savePl(); return;
  }
});
