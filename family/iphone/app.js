/* The family map for an iPhone. OwnTracks sends where it is; this shows everyone, the same as the Android app. The key is in the link, after the #, and never leaves this phone. */
(function () {
  'use strict'
  var $ = function (i) { return document.getElementById(i) }, enc = new TextEncoder(), dec = new TextDecoder(), test = location.hostname === 'localhost'
  function keep(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v) } catch (e) { return null } }
  function warn(t) { $('warn').textContent = t || ''; $('warn').hidden = !t }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e }
  var b64 = function (b) { var s = ''; b.forEach(function (x) { s += String.fromCharCode(x) }); return btoa(s) }, un64 = function (s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0) }) }
  var hex = function (b) { return Array.from(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0') }).join('') }
  function join(a, b) { var o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o }

  var re = /FAM1\.([\w-]{43})\.([\w-]{20,})~([^~&#\s]{1,200})~([0-9a-f]{16})/, m = re.exec(location.hash) || re.exec(keep('family') || '')
  if (!m) { warn('Part of this link is missing. Ask for it again, then tap the whole thing.'); return }
  keep('family', m[0])
  var raw = un64(m[1].replace(/-/g, '+').replace(/_/g, '/') + '='), script = m[2], name = decodeURIComponent(m[3]), me = m[4], exec = test ? '/relay' : 'https://script.google.com/macros/s/' + script + '/exec'
  var key, family, secret, faces = {}, names = {}, places = [], placesAt = '', rings = [], BOX = '00000000000000aa', people = [], paused = false, chosen = null, pins = {}, map, goog, placed = false, ready = false, heard = false
  // Saved to the Home Screen it starts with nothing remembered, so it goes straight to the map
  var saved = !!navigator.standalone || matchMedia('(display-mode: standalone)').matches

  async function ask() {
    var r = await fetch(exec, { method: 'POST', body: [family].concat([].slice.call(arguments)).join('\n'), headers: { 'Content-Type': 'text/plain' }, referrerPolicy: 'no-referrer' })
    var l = (await r.text()).trim().split('\n'); if (l[0] === 'none') return []; if (l[0] !== 'ok') throw Error(l[0] === 'no' ? "You're not in this family any more. Ask for a new link." : "Can't get through at the moment."); return l.slice(1)
  }
  async function open(who, s) { try { var b = un64(s); return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: enc.encode(who) }, key, b.slice(12))) } catch (e) { return null } }
  async function seal(who, s) { var iv = crypto.getRandomValues(new Uint8Array(12)); return b64(join(iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv, additionalData: enc.encode(who) }, key, enc.encode(s))))) }
  function own(s) { try { var b = un64(s), k = new Uint8Array(32); k.set(enc.encode(secret)); var o = nacl.secretbox.open(b.slice(24), b.slice(0, 24), k); return o && JSON.parse(dec.decode(o)) } catch (e) { return null } }
  async function extra(kind, id, at, into) { if (into[id] && into[id].at === at) return; var g = (await ask('get', id, kind))[0]; if (!g) return; var v = await open(kind + ':' + id, g.split(' ')[1]); if (v) into[id] = { at: at, v: v } }

  async function look() {
    var rows = (await ask('all')).map(function (l) { return l.split(' ') }).filter(function (w) { return w.length === 3 }), got = [], holds = {}
    for (var w of rows) { if (w[0] === 'q') holds[w[1]] = Number(w[2]); if (w[0] === 'n') await extra('n', w[1], w[2], names) }
    for (w of rows) if (w[0] === 'l' && w[1] === BOX && w[2] !== placesAt) try { var g = (await ask('get', BOX, 'l'))[0], v = g && await open('l:' + BOX, g.split(' ')[1]); if (v !== null && g) { places = v.split('\n').map(function (x) { var l = x.split('\t'); return { name: l[0], lat: +l[1], lng: +l[2], near: +l[3] } }).filter(function (p) { return p.name && p.near > 0 }); placesAt = w[2]; ringed = false } } catch (e) { }
    for (w of rows) {
      if (w[0] === 'p') { var t = (await open(w[1], w[2]) || '').split('\t'); if (t.length > 7) got.push({ id: w[1], name: t[1], at: +t[2], paused: t[3] === '1', lat: +t[4], lon: +t[5], give: +t[6], battery: +t[7] }) }
      if (w[0] === 'o' && names[w[1]]) { var f = w[2].split(',').map(own).filter(function (o) { return o && o._type === 'location' }).sort(function (a, b) { return b.tst - a.tst })[0]; if (f) got.push({ id: w[1], name: names[w[1]].v, at: f.tst * 1000, paused: false, lat: f.lat, lon: f.lon, give: f.acc || 0, battery: Math.max(0, f.batt || 0) }) }
    }
    for (var id in holds) if (names[id]) got.push({ id: id, name: names[id].v, at: holds[id], paused: true })
    if (!rows.some(function (w) { return w[0] === 'n' && w[1] === me })) throw Error("You're not in this family any more. Ask for a new link.")
    heard = true; people = got.sort(function (a, b) { return a.name.localeCompare(b.name) }); paused = !!holds[me]
    for (w of rows) if (w[0] === 'f') try { await extra('f', w[1], w[2], faces) } catch (e) { }
    if (ready === false && people.some(function (p) { return p.id === me })) { keep('set', '1'); show(true) }
  }

  function ago(t) { var n = Math.floor((Date.now() - t) / 60000); return n < 1 ? 'just now' : n < 60 ? n + ' min ago' : n < 120 ? '1 hour ago' : n < 2880 ? Math.floor(n / 60) + ' hours ago' : Math.floor(n / 1440) + ' days ago' }
  function far(p) { var a = people.find(function (x) { return x.id === me }); if (!a || a.paused || p.paused || p.id === me) return null; var d = L.latLng(a.lat, a.lon).distanceTo([p.lat, p.lon]) / 1609.344; return d < .1 ? 'right by you' : d < 10 ? d.toFixed(1) + ' miles from you' : Math.round(d) + ' miles from you' }
  function face(p) { var e = el('div', 'face', faces[p.id] ? '' : p.name.slice(0, 1).toUpperCase()); if (faces[p.id]) e.style.backgroundImage = 'url(data:image/jpeg;base64,' + faces[p.id].v.replace(/[^A-Za-z0-9+/=]/g, '') + ')'; return e }
  function about(p) { return p.paused ? 'Paused ' + ago(p.at) : [far(p), ago(p.at), 'battery ' + p.battery + '%'].filter(Boolean).join(', ') }
  var ringed = false
  /** The place someone's at, if it's one of ours. */
  function here(p) { if (p.paused) return ''; var n = places.map(function (x) { return [L.latLng(p.lat, p.lon).distanceTo([x.lat, x.lng]), x] }).filter(function (x) { return x[0] - Math.min(p.give || 0, 100) <= x[1].near + 50 }).sort(function (a, b) { return a[0] - b[0] })[0]; return n ? n[1].name : '' }
  function rounds() { if (ringed || !(goog || map)) return; ringed = true; if (goog) { goog.places(places); return } rings.forEach(function (r) { r.remove() }); rings = []; places.forEach(function (x) { rings.push(L.circle([x.lat, x.lng], { radius: x.near, color: '#b58cff', weight: 1.5, fillOpacity: .15, interactive: false }).addTo(map), L.marker([x.lat, x.lng], { interactive: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: el('span', 'place', x.name) }) }).addTo(map)) }) }
  function spot(p) { return { lat: p.lat, lng: p.lon } }
  function everyone() { var l = people.filter(function (p) { return !p.paused }); if (l.length && (goog || map)) { placed = true; if (goog) goog.fit(l.map(spot)); else map.fitBounds(l.map(function (p) { return [p.lat, p.lon] }), { paddingTopLeft: [50, 110], paddingBottomRight: [50, 30], maxZoom: 16 }) } }
  function choose(id) { chosen = id; draw(); var p = people.find(function (x) { return x.id === id }); if (p && !p.paused && goog) goog.go(spot(p)); else if (p && !p.paused && map) map.setView([p.lat, p.lon], Math.max(map.getZoom(), 16)) }

  function draw() {
    if (!ready) return
    rounds(); var on = {}
    people.forEach(function (p) {
      if (p.paused || !(goog || map)) return; on[p.id] = 1
      var e = el('div', 'pin' + (p.id === me ? ' me' : '') + (Date.now() - p.at > 18e5 ? ' old' : '')); e.append(face(p), el('i'), el('em', '', p.name)); if (goog) { goog.put(p.id, spot(p), e, function () { choose(p.id) }); return } var icon = L.divIcon({ html: e, className: '', iconSize: [0, 0] })
      if (pins[p.id]) pins[p.id].setLatLng([p.lat, p.lon]).setIcon(icon); else pins[p.id] = L.marker([p.lat, p.lon], { icon: icon, title: p.name }).addTo(map).on('click', function () { choose(p.id) })
    })
    if (goog) goog.drop(on)
    for (var id in pins) if (!on[id]) { pins[id].remove(); delete pins[id] }
    if (!placed) everyone()
    var mine = people.find(function (p) { return p.id === me }); $('me').textContent = paused ? "You're paused. Nobody can see where you are." : !heard ? 'Looking for everyone' : !mine ? "Nothing has come from OwnTracks on this iPhone yet, so nobody can see you. Tap Show the setup steps below." : Date.now() - mine.at > 432e5 ? 'Nothing sent since ' + ago(mine.at) + '. Open OwnTracks once to start it again.' : "You're sharing. Last sent " + ago(mine.at) + '.'; $('me').className = heard && !paused && (!mine || Date.now() - mine.at > 432e5) ? 'warm' : ''
    $('pause').textContent = paused ? 'Share again' : 'Pause sharing'; $('pic').textContent = faces[me] ? 'Change my picture' : 'Choose my picture'
    var bad = $('me').className === 'warm' || paused; $('note').hidden = !bad; $('note').textContent = paused ? "You're paused" : mine ? 'Open OwnTracks once' : "You're not sharing yet"
    var rest = people.filter(function (p) { return p.id !== me }); $('people').replaceChildren.apply($('people'), rest.length ? rest.map(function (p) { var b = el('button', 'who'), d = far(p); b.append(face(p), el('b', '', p.name), el('span', p.paused ? 'warm' : '', p.paused ? 'Paused' : here(p) ? here(p) : !d ? ago(p.at) : d === 'right by you' ? 'With you' : d.replace(/ miles from you/, ' mi'))); b.onclick = function () { if (p.paused) alert(p.name + ' paused ' + ago(p.at) + '.'); else choose(p.id) }; return b }) : [el('p', '', heard ? 'Nobody else has joined yet.' : 'Looking for everyone')])
    var c = people.find(function (p) { return p.id === chosen && !p.paused }); $('card').hidden = !c; $('people').hidden = !!c
    if (c) { var at = c.lat.toFixed(6) + ',' + c.lon.toFixed(6), q = el('div'); [['Apple Maps', 'https://maps.apple.com/?ll=' + at + '&q=' + encodeURIComponent(c.name)], ['Google Maps', 'https://www.google.com/maps/search/?api=1&query=' + at], ['Directions', 'https://maps.apple.com/?daddr=' + at], ['Street View', 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=' + at]].forEach(function (x) { if (x[0] === 'Directions' && c.id === me) return; var a = el('a', 'b go', x[0]); a.href = x[1]; a.rel = 'noreferrer'; if (x[0] === 'Street View' && goog) a.onclick = function (e) { e.preventDefault(); $('all').hidden = $('notes').hidden = true; goog.street(spot(c), function () { $('all').hidden = $('notes').hidden = false }) }; q.append(a) }); $('card').replaceChildren(el('b', '', c.id === me ? 'You' : c.name), el('p', '', about(c)), q); if (here(c)) $('card').children[0].after(el('p', 'at', /^home$/i.test(here(c)) ? 'At home' : 'At ' + here(c))); if (c.give > 100) q.before(el('p', '', 'Only a rough position, to about ' + Math.round(c.give) + ' metres')) }
  }

  function show(on) { ready = on; $('setup').hidden = on; $('app').hidden = !on; $('home').hidden = saved
    if (on && !map && !goog && !trying) google()
    if (on) { if (map) map.invalidateSize(); draw() } }
  // Google's map if it'll come, or else the plain one
  var trying = false
  function google() { trying = true; var f = el('iframe'), over = false; f.title = 'Map'; f.src = 'map.html'
    function plain() { if (over && !goog) return; over = true; goog = null; ringed = false; f.remove(); $('all').hidden = $('notes').hidden = false; $('map').className = ''; streets(); placed = false; draw() }
    f.onload = function () { var w = f.contentWindow.familyMap; if (!w) return plain(); w.broke = plain; w.ready.then(function () { if (over) return; over = true; goog = w; ringed = false; w.let = function () { chosen = null; draw() }; draw() }, function () { if (!over) plain() }) }
    $('map').className = 'goog'; $('map').append(f); setTimeout(function () { if (!over) plain() }, 15000) }
  function streets() { if (!map) { map = L.map('map', { zoomControl: true, attributionControl: true }).setView([52, -1], 6); map.attributionControl.setPrefix(false); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors', referrerPolicy: 'origin' }).addTo(map); map.on('click', function () { chosen = null; draw() }) }
  }
  var busy = false
  async function go() { if (busy || document.hidden) return; busy = true; try { await look(); warn(''); draw() } catch (e) { warn(e.message === 'Failed to fetch' || e.message === 'Load failed' ? "Can't get through. Check the internet." : e.message) } busy = false }
  async function act(f) { try { await f(); await look(); warn(''); draw() } catch (e) { warn(e.message) } }

  $('opt').onclick = $('note').onclick = function () { $('list').hidden = false }; $('back').onclick = function () { $('list').hidden = true }
  // The map changes size when the card comes up, so put them back in the middle
  var size = ''; new ResizeObserver(function () { var s = $('map').clientHeight + ''; if (s === size) return; size = s; if (map) map.invalidateSize(); var p = people.find(function (x) { return x.id === chosen && !x.paused }); if (p) setTimeout(function () { if (goog) goog.go(spot(p)); else if (map) map.setView([p.lat, p.lon]) }, 60) }).observe($('map'))
  $('hi').textContent = name + ', join us on Family'
  $('skip').onclick = function () { keep('set', '1'); show(true) }; $('again').onclick = function () { keep('set', ''); ready = null; $('list').hidden = true; $('app').hidden = true; $('setup').hidden = false; window.scrollTo(0, 0) }; $('all').onclick = function () { chosen = null; draw(); everyone() }
  $('pause').onclick = function () { if (!paused && !confirm("Pause sharing? Nobody will see where you are until you turn it back on.")) return; act(function () { return ask(paused ? 'free' : 'hold', me) }) }
  $('pic').onclick = function () { $('file').click() }
  $('file').onchange = function () { var f = this.files[0]; this.value = ''; if (f) act(async function () {
    var i = new Image(), u = URL.createObjectURL(f); i.src = u; await i.decode(); var s = Math.min(i.width, i.height), c = el('canvas'); c.width = c.height = 160; c.getContext('2d').drawImage(i, (i.width - s) / 2, (i.height - s) / 2, s, s, 0, 0, 160, 160); URL.revokeObjectURL(u)
    for (var q of [.85, .7, .55, .4, .25]) { var d = c.toDataURL('image/jpeg', q).split(',')[1]; if (d.length <= 6400) { await ask('save', me, 'f', await seal('f:' + me, d)); return } }
    throw Error("That picture wouldn't go small enough.") }) }

  ;(async function () {
    key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); family = hex(await crypto.subtle.digest('SHA-256', join(enc.encode('family'), raw))); secret = hex(await crypto.subtle.digest('SHA-256', join(enc.encode('owntracks'), raw))).slice(0, 32)
    var cfg = { _type: 'configuration', mode: 3, url: 'https://script.google.com/macros/s/' + script + '/exec?f=' + family + '&i=' + me, auth: false, username: 'family', deviceId: me.slice(0, 6), tid: (name.normalize('NFD').replace(/[^A-Za-z]/g, '') + 'XX').slice(0, 2).toUpperCase(), encryptionKey: secret, monitoring: 1, extendedData: true, locatorInterval: 120, locatorDisplacement: 100, cmd: false, allowRemoteLocation: false, ranging: false,
      // An area that moves with the phone. Leaving it wakes OwnTracks, sometimes even after it's been swiped away
      waypoints: [{ _type: 'waypoint', desc: '+60follow', lat: 51, lon: 0.7, rad: 100, tst: 1700000000 }] }
    $('cfg').href = 'owntracks:///config?inline=' + encodeURIComponent(b64(enc.encode(JSON.stringify(cfg))))
    show(saved || keep('set') === '1'); go(); setInterval(go, 30000); document.addEventListener('visibilitychange', go)
  })()
})()
