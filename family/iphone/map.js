/* Google's map, in a frame of its own so Google's code isn't on the page that has the family's key in its address. app.js tells it who's where. */
(function () {
  'use strict'
  var $ = function (i) { return document.getElementById(i) }, map, Pin, pins = {}, pano, done = {}
  var way = window.familyMap = { ready: new Promise(function (ok, no) { done.ok = ok; done.no = no }) }; way.ready.catch(function () { })
  window.gm_authFailure = function () { done.no(Error('key')); if (way.broke) way.broke() }
  function rule(what, part, o) { return { featureType: what, elementType: part, stylers: [o] } }
  var night = [rule('all', 'geometry', { color: '#0d2530' }), rule('all', 'labels.text.fill', { color: '#a9cbd6' }), rule('all', 'labels.text.stroke', { color: '#071c27' }), rule('administrative', 'geometry', { color: '#2b5565' }), rule('landscape.man_made', 'geometry', { color: '#133240' }), rule('poi', 'geometry', { color: '#12333d' }), rule('poi.park', 'geometry', { color: '#12382f' }), rule('poi.business', 'labels', { visibility: 'off' }), rule('road', 'geometry', { color: '#2f5566' }), rule('road', 'labels.text.fill', { color: '#dcecf1' }), rule('road.arterial', 'geometry', { color: '#3b6b7e' }), rule('road.highway', 'geometry', { color: '#5b8699' }), rule('transit', 'geometry', { color: '#25424f' }), rule('water', 'geometry', { color: '#06324a' }), rule('water', 'labels.text.fill', { color: '#6fb4cf' })]

  window.familyMapStart = function () {
    map = new google.maps.Map($('g'), { center: { lat: 52, lng: -1 }, zoom: 5, styles: night, backgroundColor: '#0b1a22', disableDefaultUI: true, clickableIcons: false, gestureHandling: 'greedy' })
    Pin = class extends google.maps.OverlayView {
      constructor(at, html, tap) { super(); this.at = at; this.box = document.createElement('div'); this.box.style.cssText = 'position:absolute;cursor:pointer'; this.box.append(html); this.box.addEventListener('click', function (e) { e.stopPropagation(); tap() }); google.maps.OverlayView.preventMapHitsFrom(this.box); this.setMap(map) }
      onAdd() { this.getPanes().floatPane.append(this.box) }
      draw() { var p = this.getProjection().fromLatLngToDivPixel(this.at); if (p) { this.box.style.left = p.x + 'px'; this.box.style.top = p.y + 'px' } }
      onRemove() { this.box.remove() }
      to(at, html) { this.at = new google.maps.LatLng(at); this.box.replaceChildren(html); if (this.getProjection()) this.draw() }
    }
    map.addListener('click', function () { if (way.let) way.let() })
    google.maps.event.addListenerOnce(map, 'tilesloaded', function () { done.ok() })
  }
  way.put = function (id, at, html, tap) { var h = document.adoptNode(html); if (pins[id]) pins[id].to(at, h); else pins[id] = new Pin(new google.maps.LatLng(at), h, tap) }
  way.drop = function (on) { for (var i in pins) if (!on[i]) { pins[i].setMap(null); delete pins[i] } }
  var rings = []
  way.places = function (l) { rings.forEach(function (r) { r.setMap(null) }); rings = []; l.forEach(function (x) { var at = { lat: x.lat, lng: x.lng }, e = document.createElement('span'); e.className = 'place'; e.textContent = x.name
    rings.push(new google.maps.Circle({ map: map, center: at, radius: x.near, strokeColor: '#b58cff', strokeWeight: 1.5, strokeOpacity: .7, fillColor: '#b58cff', fillOpacity: .15, clickable: false })); var t = new Pin(new google.maps.LatLng(at), e, function () { }); t.box.style.zIndex = -1; rings.push(t) }) }
  way.fit = function (l) { if (l.length === 1) { map.setCenter(l[0]); map.setZoom(16); return } var b = new google.maps.LatLngBounds(); l.forEach(function (p) { b.extend(p) }); map.fitBounds(b, { top: 110, bottom: 30, left: 50, right: 50 }); google.maps.event.addListenerOnce(map, 'idle', function () { if (map.getZoom() > 16) map.setZoom(16) }) }
  way.go = function (at) { map.setCenter(at); if (map.getZoom() < 16) map.setZoom(16) }
  way.street = function (at, shut) {
    $('shut').hidden = false; $('none').hidden = false; $('none').textContent = 'Looking for a street picture'; $('shut').onclick = function () { $('s').hidden = $('none').hidden = $('shut').hidden = true; if (pano) pano.setVisible(false); shut() }
    // Google's own street pictures first, and only then ones people have added
    var find = new google.maps.StreetViewService(), ask = function (from) { return find.getPanorama({ location: at, radius: 100, sources: [from] }) }
    ask('google').catch(function () { return ask('outdoor') }).then(function (r) {
      if ($('shut').hidden) return; $('s').hidden = false; $('none').hidden = true; var from = r.data.location.latLng, a = from.lat() * Math.PI / 180, b = at.lat * Math.PI / 180, d = (at.lng - from.lng()) * Math.PI / 180
      var turn = (Math.atan2(Math.sin(d) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(d)) * 180 / Math.PI + 360) % 360
      if (!pano) pano = new google.maps.StreetViewPanorama($('s'), { addressControl: false, fullscreenControl: false, zoomControl: false, motionTracking: false, motionTrackingControl: false, enableCloseButton: false })
      pano.setPano(r.data.location.pano); pano.setPov({ heading: turn, pitch: 0 }); pano.setVisible(true)
    }).catch(function () { $('none').textContent = "There's no Street View just here" })
  }

  if (!window.mapsKey) { done.no(Error('none')); return }
  var s = document.createElement('script'); s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(window.mapsKey) + '&v=quarterly&loading=async&callback=familyMapStart&language=en-GB&region=GB'; s.onerror = function () { done.no(Error('load')) }; document.head.append(s)
  // To look at it with nobody real on it
  if (location.search === '?try') way.ready.then(function () { var l = [['Ann', 51.5007, -0.1246], ['Ben', 51.5033, -0.1196]].map(function (x) { var e = document.createElement('div'); e.className = 'pin'; e.innerHTML = '<div class="face">' + x[0][0] + '</div><i></i><em>' + x[0] + '</em>'; var at = { lat: x[1], lng: x[2] }; way.put(x[0], at, e, function () { way.street(at, function () { }) }); return at }); way.fit(l); way.places([{ name: 'School', lat: 51.5025, lng: -.1225, near: 120 }]) })
})()
