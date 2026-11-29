const $ = id => document.getElementById(id);
const send = m => browser.runtime.sendMessage(m);
const fmt = s => isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00';
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

let S = null, view = 'search', pid = null, results = [], lastQ = '', playlists = [], seeking = false;

function toast(msg, err) {
  const t = $('toast'); t.textContent = msg; t.className = err ? 'err' : ''; t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => t.hidden = true, 3500);
}
const guard = p => p.catch(e => toast(e.message, true));

/* ---------- Lignes de titres ---------- */
function rows(tracks, { cur = -1, onPlay, ops }) {
  if (!tracks.length) return el('div', { className:'empty', textContent:'Rien ici pour le moment.' });
  return el('ul', { className:'rows' }, ...tracks.map((t, i) => {
    const li = el('li', { className:i === cur ? 'cur' : '', onclick:() => onPlay(i) },
      el('span', { className:'n', textContent:i + 1 }),
      t.thumb ? el('img', { src:t.thumb, alt:'', loading:'lazy' }) : el('div', { className:'ph' }),
      el('div', {}, el('div', { className:'t', textContent:t.title }), el('div', { className:'a', textContent:t.artist || '' })),
      el('div', { className:'ops' }, ...ops(t, i).map(([icon, title, fn]) =>
        el('button', { textContent:icon, title, onclick:e => { e.stopPropagation(); fn(e); } }))),
      el('span', { className:'d', textContent:t.duration || '' }));
    return li;
  }));
}

// Menu « ajouter à une playlist »
function addTo(track) {
  if (!playlists.length) return toast('Créez d\'abord une playlist (+ à gauche)');
  const names = playlists.map((p, i) => `${i + 1}. ${p.name}`).join('\n');
  const n = parseInt(prompt(`Ajouter à quelle playlist ?\n${names}`, '1'), 10);
  const p = playlists[n - 1]; if (!p) return;
  guard(send({ type:'addToPlaylist', pid:p.id, track }).then(() => { toast(`Ajouté à « ${p.name} »`); loadPl(); }));
}
const trackOps = t => [['⏭', 'Lire ensuite', () => send({ type:'enqueue', track:t, next:true }).then(() => toast('Lu ensuite'))],
  ['＋', 'Ajouter à la file', () => send({ type:'enqueue', track:t }).then(() => toast('Ajouté à la file'))],
  ['♥', 'Ajouter à une playlist', () => addTo(t)]];

/* ---------- Vues ---------- */
const views = {
  search() {
    const q = el('input', { type:'text', placeholder:'Titres, artistes, albums…', value:lastQ, autocomplete:'off' });
    const go = async () => {
      lastQ = q.value.trim(); if (!lastQ) return;
      list.replaceChildren(el('div', { className:'empty' }, el('span', { className:'spin' }), ' Recherche…'));
      try { results = await send({ type:'search', q:lastQ }); render(); } catch (e) { list.replaceChildren(); toast(e.message, true); }
    };
    q.onkeydown = e => e.key === 'Enter' && go();
    const list = el('div', {}, results.length ? rows(results, { onPlay:i => send({ type:'playNow', track:results[i] }), ops:trackOps })
      : el('div', { className:'empty', textContent:'Cherchez n\'importe quel titre — sans pub.' }));
    setTimeout(() => q.focus());
    return [el('h1', { textContent:'Recherche' }), el('div', { className:'searchbar' }, q, el('button', { className:'btn', textContent:'Chercher', onclick:go })), list];
  },

  queue() {
    const q = S?.queue || [];
    return [el('h1', { textContent:'File d\'attente' }),
      el('div', { className:'actions' }, el('button', { className:'pill danger', textContent:'Vider', onclick:() => send({ type:'clear' }) })),
      rows(q, { cur:S?.index, onPlay:i => send({ type:'playAt', i }), ops:(t, i) => [['♥', 'Ajouter à une playlist', () => addTo(t)], ['✕', 'Retirer', () => send({ type:'remove', i })]] })];
  },

  import() {
    const url = el('input', { type:'text', placeholder:'https://open.spotify.com/playlist/…' });
    const name = el('input', { type:'text', placeholder:'Nom de la playlist' });
    const txt = el('textarea', { placeholder:'Artiste - Titre\nArtiste - Titre\n…\n\nou collez / déposez un CSV Exportify' });
    const file = el('input', { type:'file', accept:'.csv,.txt', hidden:true, onchange:async () => {
      const f = file.files[0]; if (!f) return; txt.value = await f.text(); if (!name.value) name.value = f.name.replace(/\.\w+$/, ''); } });
    const done = p => { toast(`« ${p.name} » importée : ${p.tracks.length} titres`); loadPl().then(() => open(p.id)); };
    const b1 = el('button', { className:'btn', textContent:'Importer', onclick:async () => {
      if (!url.value.trim()) return; b1.disabled = true; b1.textContent = 'Import…';
      try { done(await send({ type:'importSpotify', url:url.value.trim() })); } catch (e) { toast(e.message, true); }
      b1.disabled = false; b1.textContent = 'Importer'; } });
    url.onkeydown = e => e.key === 'Enter' && b1.click();
    return [el('h1', { textContent:'Importer depuis Spotify' }),
      el('div', { className:'card' }, el('h3', { textContent:'Lien de playlist ou d\'album' }),
        el('p', { textContent:'Spotify → ⋯ → Partager → Copier le lien. La playlist doit être publique. Jusqu\'à 100 titres ; ils sont retrouvés sur YouTube Music au moment de la lecture.' }),
        el('div', { className:'row' }, url, b1)),
      el('div', { className:'card' }, el('h3', { textContent:'Grande playlist (> 100 titres) ou playlist privée' }),
        el('p', { textContent:'Exportez-la en CSV sur exportify.app, puis choisissez le fichier — ou collez une liste « Artiste - Titre ».' }),
        name, el('div', { style:'height:10px' }), txt,
        el('div', { className:'row' }, el('button', { className:'pill', textContent:'Choisir un CSV…', onclick:() => file.click() }), file,
          el('button', { className:'btn', textContent:'Créer la playlist', onclick:() => guard(send({ type:'importText', text:txt.value, name:name.value.trim() }).then(done)) })))];
  },

  playlist() {
    const p = playlists.find(p => p.id === pid); if (!p) { view = 'search'; return views.search(); }
    const playing = S?.source === p.id;
    return [el('div', { className:'hero' },
        p.cover || p.tracks[0]?.thumb ? el('img', { className:'cov', src:p.cover || p.tracks[0].thumb, alt:'' }) : el('div', { className:'cov', textContent:'♪' }),
        el('div', {}, el('div', { className:'meta', textContent:p.from === 'spotify' ? 'Playlist · importée de Spotify' : 'Playlist' }),
          el('h1', { textContent:p.name }), el('div', { className:'meta', textContent:`${p.tracks.length} titres` }))),
      el('div', { className:'actions' },
        el('button', { className:'big', textContent:'▶', title:'Lire', onclick:() => p.tracks.length && send({ type:'playList', tracks:p.tracks, i:0, source:p.id }) }),
        el('button', { className:'pill', textContent:'🔀 Aléatoire', onclick:async () => {
          if (!S.shuffle) await send({ type:'shuffle' }); send({ type:'playList', tracks:p.tracks, i:Math.random() * p.tracks.length | 0, source:p.id }); } }),
        el('button', { className:'pill', textContent:'Renommer', onclick:() => { const n = prompt('Nouveau nom', p.name); n && send({ type:'renamePlaylist', pid:p.id, name:n }).then(loadPl); } }),
        el('button', { className:'pill danger', textContent:'Supprimer', onclick:() => confirm(`Supprimer « ${p.name} » ?`) &&
          send({ type:'deletePlaylist', pid:p.id }).then(() => { view = 'search'; loadPl(); }) })),
      rows(p.tracks, { cur:playing ? p.tracks.findIndex(t => t.title === S.queue[S.index]?.title && t.artist === S.queue[S.index]?.artist) : -1,
        onPlay:i => send({ type:'playList', tracks:p.tracks, i, source:p.id }),
        ops:(t, i) => [['＋', 'Ajouter à la file', () => send({ type:'enqueue', track:t }).then(() => toast('Ajouté à la file'))],
          ['✕', 'Retirer de la playlist', () => send({ type:'removeFromPlaylist', pid:p.id, i }).then(loadPl)]] })];
  },
};

function render() {
  const keep = $('main').scrollTop;
  $('main').replaceChildren(...views[view]());
  $('main').scrollTop = keep;
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
  $('pls').replaceChildren(...playlists.map(p => el('li', { className:view === 'playlist' && p.id === pid ? 'on' : '', textContent:p.name, title:p.name, onclick:() => open(p.id) })));
}
const open = id => { pid = id; view = 'playlist'; $('main').scrollTop = 0; render(); };
const loadPl = () => send({ type:'playlists' }).then(p => { playlists = p; render(); });

/* ---------- Barre de lecture ---------- */
let lastErr = '';
function renderState(s) {
  const sig = x => x && JSON.stringify([x.queue.map(q => q.id || q.title), x.index, x.source, x.shuffle]);
  const changed = sig(S) !== sig(s); S = s;
  const t = s.queue[s.index];
  $('art').src = t?.thumb || 'icon.svg';
  $('title').textContent = t ? t.title : 'Rien en lecture';
  $('artist').replaceChildren(...(s.loading ? [el('span', { className:'spin' }), ' chargement…'] : [t?.artist || '']));
  $('pp').textContent = s.paused || s.loading ? '▶' : '⏸';
  $('t0').textContent = fmt(s.time); $('t1').textContent = fmt(s.dur);
  $('seek').max = s.dur || 1; if (!seeking) $('seek').value = s.time;
  $('vol').value = s.volume;
  $('shuf').classList.toggle('on', s.shuffle); $('rep').classList.toggle('on', s.repeat);
  document.title = t && !s.paused ? `▶ ${t.title}` : 'Musique';
  if (s.error && s.error !== lastErr) toast(s.error, true); lastErr = s.error;
  if (changed && (view === 'queue' || view === 'playlist')) render();
}

document.querySelectorAll('nav button').forEach(b => b.onclick = () => { view = b.dataset.v; render(); });
$('newPl').onclick = () => { const n = prompt('Nom de la playlist'); n && send({ type:'createPlaylist', name:n }).then(p => loadPl().then(() => open(p.id))); };
$('pp').onclick = () => send({ type:'toggle' });
$('next').onclick = () => send({ type:'next' });
$('prev').onclick = () => send({ type:'prev' });
$('shuf').onclick = () => send({ type:'shuffle' });
$('rep').onclick = () => send({ type:'repeat' });
$('seek').oninput = () => { seeking = true; $('t0').textContent = fmt(+$('seek').value); };
$('seek').onchange = () => { seeking = false; send({ type:'seek', t:+$('seek').value }); };
$('vol').oninput = () => send({ type:'volume', v:+$('vol').value });
document.addEventListener('keydown', e => {
  if (e.target.matches('input[type=text], textarea')) return;
  if (e.code === 'Space') { e.preventDefault(); send({ type:'toggle' }); }
});

browser.runtime.onMessage.addListener(m => { m.type === 'state' && renderState(m.state); });
Promise.all([send({ type:'get' }), loadPl()]).then(([s]) => { renderState(s); render(); });
