/* ==========================================================================
   VnExpress-Style Interactive Map Scrollytelling Engine
   HSR Hà Tĩnh Design Options Comparison (PA1 vs PA2 vs PA3 & Ga Vũng Áng)
   ========================================================================== */

(function () {
  'use strict';

  const DATA = window.HSR_DATA;
  const VA_ZONING = window.VUNG_ANG_ZONING;

  // --- Helper: Create GeoJSON circle polygon (radiusKm) for 3km/5km/7km station rings ---
  function makeCircleRing(center, radiusKm, steps = 64) {
    const [lng, lat] = center;
    const coords = [];
    const dLat = radiusKm / 110.574;
    const dLng = radiusKm / (111.320 * Math.cos((lat * Math.PI) / 180));
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      coords.push([+(lng + dLng * Math.cos(a)).toFixed(6), +(lat + dLat * Math.sin(a)).toFixed(6)]);
    }
    return coords;
  }

  function buildCatchmentGeoJSON() {
    const features = [];
    const c1 = DATA.keyNodes.gaVungAngPA1;
    const c2 = DATA.keyNodes.gaVungAngPA2;
    [
      { center: c1, r: 3, opt: 'pa1', label: 'Vòng 3 km Ga PA1 (330 ha ĐT mới)' },
      { center: c1, r: 7, opt: 'pa1', label: 'Vòng 7 km Ga PA1 (5 ha ĐT biển)' },
      { center: c2, r: 3, opt: 'pa2', label: 'Vòng 3 km Ga PA2 (672 ha ĐT mới)' },
      { center: c2, r: 7, opt: 'pa2', label: 'Vòng 7 km Ga PA2 (313 ha ĐT biển)' }
    ].forEach((item) => {
      features.push({
        type: 'Feature',
        properties: { opt: item.opt, radiusKm: item.r, label: item.label },
        geometry: { type: 'LineString', coordinates: makeCircleRing(item.center, item.r) }
      });
    });
    return { type: 'FeatureCollection', features };
  }

  const CATCHMENT_GEOJSON = buildCatchmentGeoJSON();

  // Convert point arrays into GeoJSON FeatureCollections
  const KM_POSTS_GEOJSON = {
    type: 'FeatureCollection',
    features: DATA.kmPosts.map((p) => ({
      type: 'Feature',
      properties: { km: p.km, kmNum: p.kmNum },
      geometry: { type: 'Point', coordinates: p.coord }
    }))
  };

  const STATIONS_GEOJSON = {
    type: 'FeatureCollection',
    features: DATA.stations.map((s) => ({
      type: 'Feature',
      properties: s,
      geometry: { type: 'Point', coordinates: s.coord }
    }))
  };

  const TDC_POINTS_GEOJSON = {
    type: 'FeatureCollection',
    features: DATA.tdcSites.map((t) => ({
      type: 'Feature',
      properties: { id: t.id, code: t.code, name: t.name },
      geometry: { type: 'Point', coordinates: t.center }
    }))
  };

  const TDC_POLYS_GEOJSON = {
    type: 'FeatureCollection',
    features: DATA.tdcSites.flatMap((t) =>
      (t.rings || []).map((ring) => ({
        type: 'Feature',
        properties: { id: t.id, code: t.code, name: t.name },
        geometry: { type: 'Polygon', coordinates: [ring] }
      }))
    )
  };

  const ADJ_POINTS_GEOJSON = {
    type: 'FeatureCollection',
    features: DATA.localAdjustments.map((a) => ({
      type: 'Feature',
      properties: a,
      geometry: { type: 'Point', coordinates: a.coord }
    }))
  };

  const POWER_SUBS_GEOJSON = {
    type: 'FeatureCollection',
    features: DATA.powerGrid.substations.map((s) => ({
      type: 'Feature',
      properties: s,
      geometry: { type: 'Point', coordinates: s.coord }
    }))
  };

  // Single shared Popup lifecycle so old popups never linger across steps
  let activePopup = null;
  function showMapPopup(targetMap, lngLat, html, offset = 12) {
    if (activePopup) {
      activePopup.remove();
      activePopup = null;
    }
    activePopup = new maplibregl.Popup({ offset })
      .setLngLat(lngLat)
      .setHTML(html)
      .addTo(targetMap);
    return activePopup;
  }

  // --- Base MapLibre Style Factory (Watermark-Free Esri Dark Gray, OSM Light & Esri Satellite) ---
  function createBaseStyle(initialTheme = 'dark') {
    return {
      version: 8,
      glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
      sources: {
        'esri-dark': {
          type: 'raster',
          tiles: ['https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          attribution: '© Esri · HERE · Garmin · OpenStreetMap'
        },
        'esri-dark-ref': {
          type: 'raster',
          tiles: ['https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256
        },
        'osm-light': {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: '© OpenStreetMap contributors'
        },
        'esri-sat': {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          attribution: '© Esri World Imagery'
        }
      },
      layers: [
        {
          id: 'bg-solid',
          type: 'background',
          paint: { 'background-color': '#1c222d' }
        },
        {
          id: 'base-dark',
          type: 'raster',
          source: 'esri-dark',
          paint: { 'raster-opacity': initialTheme === 'dark' ? 1 : 0, 'raster-fade-duration': 250 }
        },
        {
          id: 'base-dark-labels',
          type: 'raster',
          source: 'esri-dark-ref',
          paint: { 'raster-opacity': initialTheme === 'dark' ? 0.85 : 0, 'raster-fade-duration': 250 }
        },
        {
          id: 'base-light',
          type: 'raster',
          source: 'osm-light',
          paint: {
            'raster-opacity': initialTheme === 'light' ? 1 : 0,
            'raster-saturation': -0.68,
            'raster-contrast': -0.08,
            'raster-brightness-min': 0.12,
            'raster-fade-duration': 250
          }
        },
        {
          id: 'base-sat',
          type: 'raster',
          source: 'esri-sat',
          paint: {
            'raster-opacity': initialTheme === 'sat' || initialTheme === 'sat_dim' ? 1 : 0,
            'raster-brightness-max': initialTheme === 'sat_dim' ? 0.52 : 1.0,
            'raster-fade-duration': 250
          }
        }
      ]
    };
  }

  function setBasemapTheme(map, theme) {
    if (!map || !map.isStyleLoaded()) return;
    if (activePopup) { activePopup.remove(); activePopup = null; }
    const isDark = theme === 'dark' ? 1 : 0;
    const isLight = theme === 'light' ? 1 : 0;
    const isSat = theme === 'sat' || theme === 'sat_dim' ? 1 : 0;
    map.setPaintProperty('base-dark', 'raster-opacity', isDark);
    if (map.getLayer('base-dark-labels')) map.setPaintProperty('base-dark-labels', 'raster-opacity', isDark ? 0.85 : 0);
    map.setPaintProperty('base-light', 'raster-opacity', isLight);
    map.setPaintProperty('base-sat', 'raster-opacity', isSat);
    map.setPaintProperty('base-sat', 'raster-brightness-max', theme === 'sat_dim' ? 0.52 : 1.0);
  }

  // --- Add All HSR Vector Sources & Layers to a Map Instance ---
  function mountHsrLayers(map, prefix = 'main') {
    // 1. Vung Ang Zoning Polygons
    map.addSource('va-zoning', { type: 'geojson', data: VA_ZONING.geojson });
    map.addLayer({
      id: 'va-zoning-fill',
      type: 'fill',
      source: 'va-zoning',
      layout: { visibility: 'none' },
      paint: {
        'fill-color': ['get', 'color'],
        'fill-opacity': 0.72
      }
    });
    map.addLayer({
      id: 'va-zoning-line',
      type: 'line',
      source: 'va-zoning',
      layout: { visibility: 'none' },
      paint: {
        'line-color': 'rgba(255,255,255,0.28)',
        'line-width': 0.6
      }
    });

    // 2. TOD Zones & Resettlement Polygons
    map.addSource('tod-zones', { type: 'geojson', data: DATA.todZones });
    map.addLayer({
      id: 'tod-fill',
      type: 'fill',
      source: 'tod-zones',
      paint: {
        'fill-color': [
          'match', ['get', 'todType'],
          'plaza', '#38bdf8',
          'residential', '#f97316',
          'mixed', '#ec4899',
          'park', '#10b981',
          'freight', '#a855f7',
          '#f59e0b'
        ],
        'fill-opacity': 0.65
      }
    });
    map.addLayer({
      id: 'tod-outline',
      type: 'line',
      source: 'tod-zones',
      paint: { 'line-color': '#ffffff', 'line-width': 1.4 }
    });

    map.addSource('tdc-polys', { type: 'geojson', data: TDC_POLYS_GEOJSON });
    map.addLayer({
      id: 'tdc-poly-fill',
      type: 'fill',
      source: 'tdc-polys',
      layout: { visibility: 'none' },
      paint: { 'fill-color': '#facc15', 'fill-opacity': 0.45 }
    });
    map.addLayer({
      id: 'tdc-poly-line',
      type: 'line',
      source: 'tdc-polys',
      layout: { visibility: 'none' },
      paint: { 'line-color': '#fde047', 'line-width': 2 }
    });

    // 3. Catchment Rings (3km & 7km around Ga Vung Ang PA1 & PA2)
    map.addSource('va-catchment', { type: 'geojson', data: CATCHMENT_GEOJSON });
    map.addLayer({
      id: 'va-catchment-line',
      type: 'line',
      source: 'va-catchment',
      layout: { visibility: 'none' },
      paint: {
        'line-color': ['match', ['get', 'opt'], 'pa2', '#22d3ee', '#f87171'],
        'line-width': 2.2,
        'line-dasharray': [3, 2]
      }
    });

    // 4. Power Grid 500kV / 220kV / 110kV
    map.addSource('power-lines', { type: 'geojson', data: DATA.powerGrid.lines });
    map.addLayer({
      id: 'power-lines-layer',
      type: 'line',
      source: 'power-lines',
      layout: { visibility: 'none' },
      paint: {
        'line-color': [
          'match', ['get', 'voltage'],
          '500kV', '#facc15',
          '220kV', '#c084fc',
          '#38bdf8'
        ],
        'line-width': ['match', ['get', 'voltage'], '500kV', 2.6, 1.7],
        'line-dasharray': [4, 2],
        'line-opacity': 0.9
      }
    });

    map.addSource('power-subs', { type: 'geojson', data: POWER_SUBS_GEOJSON });
    map.addLayer({
      id: 'power-subs-circle',
      type: 'circle',
      source: 'power-subs',
      layout: { visibility: 'none' },
      paint: {
        'circle-radius': 5.5,
        'circle-color': '#facc15',
        'circle-stroke-color': '#0f172a',
        'circle-stroke-width': 1.5
      }
    });

    // 5. Common North & South HSR Sections + Pre-FS Baseline
    map.addSource('route-common-north', { type: 'geojson', data: DATA.routes.commonNorth });
    map.addSource('route-common-south', { type: 'geojson', data: DATA.routes.commonSouth });
    map.addSource('route-prefs', { type: 'geojson', data: DATA.routes.prefsMultiLine });

    map.addLayer({
      id: 'route-prefs-line',
      type: 'line',
      source: 'route-prefs',
      layout: { visibility: 'none' },
      paint: {
        'line-color': '#f59e0b',
        'line-width': 2.5,
        'line-dasharray': [3, 2],
        'line-opacity': 0.9
      }
    });

    ['north', 'south'].forEach((dir) => {
      map.addLayer({
        id: `route-common-${dir}-casing`,
        type: 'line',
        source: `route-common-${dir}`,
        paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.25 }
      });
      map.addLayer({
        id: `route-common-${dir}-line`,
        type: 'line',
        source: `route-common-${dir}`,
        paint: {
          'line-color': dir === 'north' ? '#f43f5e' : '#94a3b8',
          'line-width': dir === 'north' ? 3.8 : 2.6,
          'line-dasharray': dir === 'south' ? [2, 2] : [1, 0],
          'line-opacity': 0.92
        }
      });
    });

    // 6. Three Comparison Alignments: PA3, PA2, PA1 (with soft glow casing)
    const optSpecs = [
      { id: 'pa3', src: DATA.routes.pa3, color: '#d946ef', width: 3.8 },
      { id: 'pa2', src: DATA.routes.pa2, color: '#06b6d4', width: 3.8 },
      { id: 'pa1', src: DATA.routes.pa1, color: '#ef4444', width: 4.5 }
    ];
    optSpecs.forEach((o) => {
      map.addSource(`route-${o.id}`, { type: 'geojson', data: o.src });
      map.addLayer({
        id: `route-${o.id}-glow`,
        type: 'line',
        source: `route-${o.id}`,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': o.color, 'line-width': o.width + 5, 'line-opacity': 0.24, 'line-blur': 3 }
      });
      map.addLayer({
        id: `route-${o.id}-line`,
        type: 'line',
        source: `route-${o.id}`,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': o.color, 'line-width': o.width, 'line-opacity': 0.96 }
      });
    });

    // 7. Segmented Structures Layer (Cầu cạn / Hầm xuyên núi / Nền đào đắp)
    map.addSource('route-structures', { type: 'geojson', data: DATA.routes.segmentedStructures });
    map.addLayer({
      id: 'route-structures-line',
      type: 'line',
      source: 'route-structures',
      layout: { visibility: 'none', 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': [
          'match', ['get', 'structType'],
          'bridge', '#38bdf8',
          'tunnel', '#f97316',
          '#22c55e'
        ],
        'line-width': ['match', ['get', 'structType'], 'tunnel', 6.5, 'bridge', 4.6, 3.4],
        'line-opacity': 0.96
      }
    });

    // 8. Station Footprints (CAD GA Layer)
    map.addSource('station-footprints', { type: 'geojson', data: DATA.routes.stationFootprints });
    map.addLayer({
      id: 'station-footprints-line',
      type: 'line',
      source: 'station-footprints',
      paint: { 'line-color': '#fde047', 'line-width': 2.2 }
    });

    // 9. Km Posts
    map.addSource('km-posts', { type: 'geojson', data: KM_POSTS_GEOJSON });
    map.addLayer({
      id: 'km-posts-dot',
      type: 'circle',
      source: 'km-posts',
      minzoom: 9.2,
      paint: {
        'circle-radius': 3,
        'circle-color': '#ffffff',
        'circle-stroke-color': '#0f172a',
        'circle-stroke-width': 1.2
      }
    });
    map.addLayer({
      id: 'km-posts-label',
      type: 'symbol',
      source: 'km-posts',
      minzoom: 9.5,
      layout: {
        'text-field': ['get', 'km'],
        'text-font': ['Noto Sans Bold'],
        'text-size': 10.5,
        'text-offset': [0, -1.1],
        'text-allow-overlap': false
      },
      paint: {
        'text-color': '#f8fafc',
        'text-halo-color': '#0f172a',
        'text-halo-width': 1.5
      }
    });

    // 10. 34 Resettlement Sites (Khu TDC) Points
    map.addSource('tdc-points', { type: 'geojson', data: TDC_POINTS_GEOJSON });
    map.addLayer({
      id: 'tdc-points-circle',
      type: 'circle',
      source: 'tdc-points',
      layout: { visibility: 'none' },
      paint: {
        'circle-radius': 6.5,
        'circle-color': '#facc15',
        'circle-stroke-color': '#1e293b',
        'circle-stroke-width': 1.8
      }
    });
    map.addLayer({
      id: 'tdc-points-label',
      type: 'symbol',
      source: 'tdc-points',
      minzoom: 10.2,
      layout: {
        visibility: 'none',
        'text-field': ['concat', ['get', 'code'], ' ', ['get', 'name']],
        'text-font': ['Noto Sans Bold'],
        'text-size': 10.5,
        'text-offset': [0, 1.3]
      },
      paint: {
        'text-color': '#fef08a',
        'text-halo-color': '#0f172a',
        'text-halo-width': 1.6
      }
    });

    // 11. 9 Local Adjustment Pins (VB 4092/UBND-GT)
    map.addSource('adj-points', { type: 'geojson', data: ADJ_POINTS_GEOJSON });
    map.addLayer({
      id: 'adj-points-circle',
      type: 'circle',
      source: 'adj-points',
      layout: { visibility: 'none' },
      paint: {
        'circle-radius': 9,
        'circle-color': '#e11d48',
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2.2
      }
    });
    map.addLayer({
      id: 'adj-points-num',
      type: 'symbol',
      source: 'adj-points',
      layout: {
        visibility: 'none',
        'text-field': ['to-string', ['get', 'id']],
        'text-font': ['Noto Sans Bold'],
        'text-size': 10.5,
        'text-allow-overlap': true
      },
      paint: { 'text-color': '#ffffff' }
    });

    // 12. Stations & Maintenance Depots
    map.addSource('stations-src', { type: 'geojson', data: STATIONS_GEOJSON });
    map.addLayer({
      id: 'stations-circle',
      type: 'circle',
      source: 'stations-src',
      paint: {
        'circle-radius': ['match', ['get', 'type'], 'passenger', 8.5, 'passenger_alt', 7, 5.5],
        'circle-color': [
          'match', ['get', 'option'],
          'pa1', '#ef4444',
          'pa2', '#06b6d4',
          'pa3', '#d946ef',
          '#10b981'
        ],
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2.4
      }
    });
    map.addLayer({
      id: 'stations-label',
      type: 'symbol',
      source: 'stations-src',
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Bold'],
        'text-size': 11.5,
        'text-offset': [0, 1.35],
        'text-anchor': 'top',
        'text-optional': true
      },
      paint: {
        'text-color': '#ffffff',
        'text-halo-color': '#0f172a',
        'text-halo-width': 1.8
      }
    });

    // 13. Live Profile Hover Marker (main map only)
    if (prefix === 'main') {
      map.addSource('profile-hover', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });
      map.addLayer({
        id: 'profile-hover-pulse',
        type: 'circle',
        source: 'profile-hover',
        paint: {
          'circle-radius': 10,
          'circle-color': '#38bdf8',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 3
        }
      });
    }

    // Interactive Click Popups
    map.on('click', 'stations-circle', (e) => {
      const p = e.features[0].properties;
      showMapPopup(map, e.lngLat, `
        <div class="vne-popup-title">${p.name}</div>
        <div class="vne-popup-pill">${p.badge} · ${p.km}</div>
        <div class="vne-popup-desc">${p.desc}</div>
      `, 12);
    });

    map.on('click', 'tdc-points-circle', (e) => {
      const p = e.features[0].properties;
      showMapPopup(map, e.lngLat, `
        <div class="vne-popup-title">${p.code}: ${p.name}</div>
        <div class="vne-popup-pill">Khu tái định cư quy hoạch</div>
        <div class="vne-popup-desc">Thuộc hệ thống 34 khu tái định cư phục vụ GPMB tuyến ĐSTĐC Bắc – Nam qua tỉnh Hà Tĩnh.</div>
      `, 10);
    });

    map.on('click', 'adj-points-circle', (e) => {
      const p = e.features[0].properties;
      selectAdjustmentChip(Number(p.id), false);
      showMapPopup(map, e.lngLat, `
        <div class="vne-popup-title">#${p.id}. ${p.name}</div>
        <div class="vne-popup-pill">${p.km} · VB 4092/UBND-GT</div>
        <div class="vne-popup-desc">${p.summary}</div>
      `, 10);
    });

    map.on('click', 'route-structures-line', (e) => {
      const p = e.features[0].properties;
      showMapPopup(map, e.lngLat, `
        <div class="vne-popup-title">${p.label}</div>
        <div class="vne-popup-pill">${String(p.option).toUpperCase()} · ${p.kmRange || 'Đoạn nền đường'}</div>
        <div class="vne-popup-desc">Địa phận: ${p.commune || 'Hành lang so sánh'}</div>
      `, 8);
    });

    ['stations-circle', 'tdc-points-circle', 'adj-points-circle', 'route-structures-line'].forEach((lid) => {
      map.on('mouseenter', lid, () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', lid, () => { map.getCanvas().style.cursor = ''; });
    });
  }

  // --- Initialize Main Map & Split-Screen Dual Maps ---
  const mapMain = new maplibregl.Map({
    container: 'vne-map-main',
    style: createBaseStyle('dark'),
    center: [106.05, 18.28],
    zoom: 8.85,
    pitch: 22,
    bearing: -12,
    attributionControl: false
  });

  const mapLeft = new maplibregl.Map({
    container: 'vne-map-left',
    style: createBaseStyle('sat_dim'),
    center: [106.27, 18.08],
    zoom: 10.6,
    pitch: 0,
    bearing: 0,
    attributionControl: false
  });

  const mapRight = new maplibregl.Map({
    container: 'vne-map-right',
    style: createBaseStyle('sat'),
    center: [106.27, 18.08],
    zoom: 10.6,
    pitch: 0,
    bearing: 0,
    attributionControl: false
  });

  let mainReady = false;
  let leftReady = false;
  let rightReady = false;

  mapMain.on('load', () => {
    mountHsrLayers(mapMain, 'main');
    mainReady = true;
    applyMainStepState(1);
    updateStep4Leaders();
  });

  mapLeft.on('load', () => {
    mountHsrLayers(mapLeft, 'left');
    leftReady = true;
    applySplitPanePreset(mapLeft, 'pa1', 'left');
    mountSplitHotspots(mapLeft);
  });

  mapRight.on('load', () => {
    mountHsrLayers(mapRight, 'right');
    rightReady = true;
    applySplitPanePreset(mapRight, 'pa2', 'right');
    mountSplitHotspots(mapRight);
  });

  // 1:1 Synchronized Dual-Map Camera Lock
  let isSyncingSplit = false;
  function syncCamera(src, dst) {
    if (isSyncingSplit) return;
    isSyncingSplit = true;
    dst.jumpTo({
      center: src.getCenter(),
      zoom: src.getZoom(),
      bearing: src.getBearing(),
      pitch: src.getPitch()
    });
    isSyncingSplit = false;
  }
  mapLeft.on('move', () => syncCamera(mapLeft, mapRight));
  mapRight.on('move', () => syncCamera(mapRight, mapLeft));

  // Synchronized Orange Hollow Hotspot Circles on Split Maps (VnExpress Step 9-10 Pattern)
  const SPLIT_HOTSPOTS = [
    { km: 'Km366', title: 'Điểm tách hướng PA2 về phía biển (Xã Kỳ Xuân)', coord: DATA.keyNodes.km366SplitPA2,
      desc: 'PA2 rẽ sang hướng Đông qua đồng bằng Kỳ Anh – Kỳ Khang; PA1 đi giữa; PA3 đã tách sớm vào vùng đồi phía Tây.' },
    { km: 'Km377', title: 'Cụm hầm Kỳ Văn (PA1: 2,18 km vs PA3: 6,43 km)', coord: [106.208, 18.084],
      desc: 'PA3 phải đào hầm dài 6,43 km xuyên núi Kỳ Văn – Kỳ Lạc – Kỳ Hoa; PA1 chỉ qua 2 hầm ngắn; PA2 đi cầu cạn đồng bằng.' },
    { km: 'Km391', title: 'Đối chiếu 2 vị trí Ga Vũng Áng (P. Sông Trí)', coord: DATA.keyNodes.gaVungAngPA1,
      desc: 'Ga PA1/PA3 sát tuyến tránh QL1 (+22 m, 0 nhà GPMB, 75 điểm) vs Ga mới PA2 cách 4,2 km về Đông Bắc giữa vùng đô thị mới hướng biển (80 điểm).' },
    { km: 'Km393', title: 'Khu Tái định cư Trường Sơn (Đông 158 ha & Tây 101 ha)', coord: DATA.specialZones[0].coord,
      desc: 'PA1 & PA3 cắt 1,40 km qua khu TĐC (chiếm 2,25 ha đất ở); PA2 chỉ cắt 0,40 km mép Đông (0 ha đất ở).' },
    { km: 'Km403', title: 'Cụm hầm đôi xuyên dãy Hoành Sơn / Đèo Ngang', coord: DATA.specialZones[2].coord,
      desc: 'Vượt dãy Hoành Sơn cao 722 m sát biển bằng 2 hầm liên tiếp (tổng ~8,2 – 8,5 km).' }
  ];

  function mountSplitHotspots(targetMap) {
    SPLIT_HOTSPOTS.forEach((h, i) => {
      const el = document.createElement('div');
      el.className = 'vne-hotspot-marker';
      el.title = h.title;
      el.textContent = i + 1;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        mapLeft.flyTo({ center: h.coord, zoom: 12.6, duration: 1100 });
        showMapPopup(targetMap, h.coord, `
          <div class="vne-popup-title">${h.title}</div>
          <div class="vne-popup-pill">Điểm đối chiếu #${i + 1} · ${h.km}</div>
          <div class="vne-popup-desc">${h.desc}</div>
        `, 14);
      });
      new maplibregl.Marker({ element: el }).setLngLat(h.coord).addTo(targetMap);
    });
  }

  // Helper to show/hide layers cleanly
  function setLayerVis(map, layerIds, visible) {
    const v = visible ? 'visible' : 'none';
    layerIds.forEach((id) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v);
    });
  }

  // Configure Left or Right Split Pane Preset
  const SPLIT_PRESET_META = {
    pa1: { title: 'PA1 · Vi chỉnh Pre-FS (72,73 km)', color: '#ef4444' },
    pa2: { title: 'PA2 · Hướng Đông ven biển (73,97 km)', color: '#06b6d4' },
    pa3: { title: 'PA3 · Hướng Tây ĐBCT (69,99 km)', color: '#d946ef' },
    struct_pa1: { title: 'PA1 · Kết cấu Cầu 58,2 km / Hầm 10,3 km', color: '#38bdf8' },
    struct_pa3: { title: 'PA3 · Chuỗi 13 Hầm xuyên núi (23,3 km)', color: '#f97316' },
    va_pa1: { title: 'Ga Vũng Áng PA1 + Quy hoạch 3.622 lô', color: '#ef4444' },
    va_pa2: { title: 'Ga Vũng Áng PA2 + Thực địa Vệ tinh', color: '#06b6d4' },
    sat_clean: { title: 'Hiện trạng Vệ tinh Thực địa Esri', color: '#eab308' }
  };

  function applySplitPanePreset(map, preset, side) {
    if (!map || !map.isStyleLoaded()) return;
    const meta = SPLIT_PRESET_META[preset] || SPLIT_PRESET_META.pa1;
    const dotEl = document.getElementById(`split-${side}-dot`);
    const titleEl = document.getElementById(`split-${side}-title`);
    const selEl = document.getElementById(`split-${side}-select`);
    if (dotEl) dotEl.style.background = meta.color;
    if (titleEl) titleEl.textContent = meta.title;
    if (selEl && selEl.value !== preset) selEl.value = preset;

    // Reset all optional layers first
    setLayerVis(map, ['route-pa1-line', 'route-pa1-glow', 'route-pa2-line', 'route-pa2-glow', 'route-pa3-line', 'route-pa3-glow'], false);
    setLayerVis(map, ['route-structures-line', 'va-zoning-fill', 'va-zoning-line', 'va-catchment-line'], false);

    if (preset === 'pa1') {
      setBasemapTheme(map, 'sat_dim');
      setLayerVis(map, ['route-pa1-line', 'route-pa1-glow'], true);
    } else if (preset === 'pa2') {
      setBasemapTheme(map, 'sat_dim');
      setLayerVis(map, ['route-pa2-line', 'route-pa2-glow'], true);
    } else if (preset === 'pa3') {
      setBasemapTheme(map, 'sat_dim');
      setLayerVis(map, ['route-pa3-line', 'route-pa3-glow'], true);
    } else if (preset === 'struct_pa1') {
      setBasemapTheme(map, 'dark');
      map.setFilter('route-structures-line', ['==', ['get', 'option'], 'pa1']);
      setLayerVis(map, ['route-structures-line'], true);
    } else if (preset === 'struct_pa3') {
      setBasemapTheme(map, 'dark');
      map.setFilter('route-structures-line', ['==', ['get', 'option'], 'pa3']);
      setLayerVis(map, ['route-structures-line'], true);
    } else if (preset === 'va_pa1') {
      setBasemapTheme(map, 'light');
      setLayerVis(map, ['va-zoning-fill', 'va-zoning-line', 'route-pa1-line', 'route-pa1-glow', 'va-catchment-line'], true);
    } else if (preset === 'va_pa2') {
      setBasemapTheme(map, 'sat');
      setLayerVis(map, ['route-pa2-line', 'route-pa2-glow', 'va-catchment-line'], true);
    } else if (preset === 'sat_clean') {
      setBasemapTheme(map, 'sat');
      setLayerVis(map, ['route-pa1-line'], true);
    }
  }

  document.getElementById('split-left-select').addEventListener('change', (e) => {
    applySplitPanePreset(mapLeft, e.target.value, 'left');
  });
  document.getElementById('split-right-select').addEventListener('change', (e) => {
    applySplitPanePreset(mapRight, e.target.value, 'right');
  });

  // --- Dynamic Floating Legend Builder ---
  const legendEl = document.getElementById('vne-floating-legend');
  function setLegend(items) {
    if (!items || !items.length) {
      legendEl.classList.add('hidden');
      return;
    }
    legendEl.innerHTML = items.map((it) => {
      if (it.type === 'dashed') {
        return `<span class="vne-leg-item"><i class="vne-leg-line dashed"></i>${it.label}</span>`;
      }
      if (it.type === 'dot') {
        return `<span class="vne-leg-item"><i class="vne-leg-dot" style="background:${it.color}"></i>${it.label}</span>`;
      }
      return `<span class="vne-leg-item"><i class="vne-leg-line" style="background:${it.color}"></i>${it.label}</span>`;
    }).join('');
    legendEl.classList.remove('hidden');
  }

  // --- Step 4 Dynamic SVG Elbow-Leader Lines ---
  function updateStep4Leaders() {
    const overlay = document.getElementById('vne-step4-overlay');
    if (!overlay.classList.contains('active') || !mainReady) return;
    const svg = document.getElementById('vne-step4-svg');
    const vpRect = document.getElementById('vne-sticky-viewport').getBoundingClientRect();
    const cards = overlay.querySelectorAll('.vne-arch-card');
    let paths = '';

    cards.forEach((card) => {
      if (getComputedStyle(card).display === 'none') return;
      const lng = parseFloat(card.dataset.lng);
      const lat = parseFloat(card.dataset.lat);
      const pt = mapMain.project([lng, lat]);
      const r = card.getBoundingClientRect();
      const cx = r.right - vpRect.left;
      const cy = r.top - vpRect.top + r.height * 0.5;
      const elbowX = cx + Math.max(24, (pt.x - cx) * 0.45);

      paths += `
        <polyline points="${cx},${cy} ${elbowX},${cy} ${pt.x},${pt.y}"
          fill="none" stroke="rgba(255,255,255,0.88)" stroke-width="1.6" stroke-dasharray="4,3" />
        <circle cx="${pt.x}" cy="${pt.y}" r="5.5" fill="#ef4444" stroke="#ffffff" stroke-width="2" />
      `;
    });
    svg.innerHTML = paths;
  }
  mapMain.on('move', updateStep4Leaders);
  window.addEventListener('resize', updateStep4Leaders);

  // Click Step 4 cards -> open lightbox
  document.querySelectorAll('.vne-arch-card').forEach((card) => {
    card.addEventListener('click', () => {
      openLightbox(card.dataset.img, card.dataset.cap);
    });
  });

  // --- Step 3: 9 Local Adjustment Chips (VB 4092/UBND-GT) ---
  const adjChipsHost = document.getElementById('vne-adj-chips');
  const adjImgEl = document.getElementById('vne-adj-img');
  const adjDescEl = document.getElementById('vne-adj-desc');

  DATA.localAdjustments.forEach((adj, idx) => {
    const btn = document.createElement('button');
    btn.className = 'vne-adj-chip' + (idx === 0 ? ' active' : '');
    btn.dataset.id = adj.id;
    btn.textContent = `#${adj.id} ${adj.name.split('–')[0].split('(')[0].trim()}`;
    btn.addEventListener('click', () => selectAdjustmentChip(adj.id, true));
    adjChipsHost.appendChild(btn);
  });

  function selectAdjustmentChip(id, fly = true) {
    const adj = DATA.localAdjustments.find((a) => a.id === id);
    if (!adj) return;
    adjChipsHost.querySelectorAll('.vne-adj-chip').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.id) === id);
    });
    adjImgEl.src = adj.image;
    adjImgEl.onclick = () => openLightbox(adj.image, `#${adj.id} (${adj.km}) – ${adj.name}: ${adj.summary}`);
    adjDescEl.innerHTML = `<strong>#${adj.id}. ${adj.name} (${adj.km}):</strong> ${adj.summary} <em>(Click ảnh để phóng to)</em>`;
    if (fly && mainReady) {
      mapMain.flyTo({ center: adj.coord, zoom: 12.8, pitch: 25, duration: 1100 });
    }
  }
  selectAdjustmentChip(1, false);

  // --- Interactive Longitudinal Profile Canvas (Trắc dọc PA1 / PA2 / PA3) ---
  let activeProfileOpt = 'pa1';
  const profDrawer = document.getElementById('vne-profile-drawer');
  const profCanvas = document.getElementById('vne-profile-canvas');
  const profLbl = document.getElementById('vne-prof-hover-lbl');
  let manualProfileToggle = false;

  document.getElementById('btn-toggle-profile').addEventListener('click', (e) => {
    manualProfileToggle = !profDrawer.classList.contains('active');
    profDrawer.classList.toggle('active', manualProfileToggle);
    profDrawer.classList.toggle('manual-open', manualProfileToggle);
    e.currentTarget.classList.toggle('active', manualProfileToggle);
    if (manualProfileToggle) drawProfileCanvas();
  });

  document.querySelectorAll('.vne-prof-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeProfileOpt = btn.dataset.opt;
      document.querySelectorAll('.vne-prof-tab').forEach((b) => b.classList.toggle('active', b === btn));
      drawProfileCanvas();
    });
  });

  function drawProfileCanvas(hoverKm = null) {
    const ctx = profCanvas.getContext('2d');
    const W = profCanvas.width;
    const H = profCanvas.height;
    ctx.clearRect(0, 0, W, H);

    const prof = DATA.profiles[activeProfileOpt];
    if (!prof || !prof.ground.length) return;

    const padL = 38, padR = 12, padT = 14, padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const kmMin = 350, kmMax = 424;
    const zMin = -15, zMax = 760;

    const xOf = (km) => padL + ((km - kmMin) / (kmMax - kmMin)) * plotW;
    const yOf = (z) => padT + plotH - ((z - zMin) / (zMax - zMin)) * plotH;

    // Grid lines
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px Inter, sans-serif';
    [0, 200, 400, 600].forEach((z) => {
      const y = yOf(z);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.fillText(`${z}m`, 4, y + 3);
    });
    for (let km = 350; km <= 420; km += 10) {
      const x = xOf(km);
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, H - padB); ctx.stroke();
      ctx.fillText(`Km${km}`, x - 14, H - 6);
    }

    // Natural Ground Area
    ctx.beginPath();
    prof.ground.forEach(([km, z], i) => {
      const x = xOf(km), y = yOf(z);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    const lastKm = prof.ground[prof.ground.length - 1][0];
    ctx.lineTo(xOf(lastKm), yOf(0));
    ctx.lineTo(xOf(prof.ground[0][0]), yOf(0));
    ctx.closePath();
    ctx.fillStyle = 'rgba(34, 197, 94, 0.22)';
    ctx.fill();

    ctx.beginPath();
    prof.ground.forEach(([km, z], i) => {
      const x = xOf(km), y = yOf(z);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Bridge & Tunnel Structure Bars along bottom strip
    const structs = DATA.bridgeTunnelTable.filter((r) => r.option === activeProfileOpt);
    structs.forEach((s) => {
      const x0 = xOf(s.s0 / 1000), x1 = xOf(s.s1 / 1000);
      ctx.fillStyle = s.type === 'tunnel' ? '#f97316' : '#38bdf8';
      ctx.fillRect(x0, H - padB - 6, Math.max(1.5, x1 - x0), 5);
    });

    // Design Rail Red Line
    if (prof.rail.length) {
      ctx.beginPath();
      prof.rail.forEach(([km, z], i) => {
        const x = xOf(km), y = yOf(z);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = activeProfileOpt === 'pa2' ? '#06b6d4' : (activeProfileOpt === 'pa3' ? '#d946ef' : '#ef4444');
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // Landmark annotations
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 10px Inter, sans-serif';
    ctx.fillText('Ga Vũng Áng', xOf(391) - 24, yOf(240));
    ctx.fillText('Đỉnh Hoành Sơn (722m)', xOf(403) - 42, yOf(725) - 3);

    // Hover crosshair
    if (hoverKm !== null && hoverKm >= kmMin && hoverKm <= kmMax) {
      const hx = xOf(hoverKm);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(hx, padT); ctx.lineTo(hx, H - padB); ctx.stroke();
    }
  }

  profCanvas.addEventListener('mousemove', (ev) => {
    const rect = profCanvas.getBoundingClientRect();
    const scaleX = profCanvas.width / rect.width;
    const mx = (ev.clientX - rect.left) * scaleX;
    const padL = 38, padR = 12;
    const km = 350 + ((mx - padL) / (profCanvas.width - padL - padR)) * (424 - 350);
    if (km < 350 || km > 423) return;
    drawProfileCanvas(km);

    const prof = DATA.profiles[activeProfileOpt];
    const gNear = prof.ground.reduce((a, b) => (Math.abs(b[0] - km) < Math.abs(a[0] - km) ? b : a), prof.ground[0]);
    const rNear = prof.rail.length
      ? prof.rail.reduce((a, b) => (Math.abs(b[0] - km) < Math.abs(a[0] - km) ? b : a), prof.rail[0])
      : [km, 0];
    profLbl.textContent = `Km${km.toFixed(2)} · Tự nhiên: +${gNear[1]}m · Đỉnh ray: +${rNear[1]}m`;

    // Interpolate along GeoJSON polyline to move live marker on mapMain
    const routeCoords = DATA.routes[activeProfileOpt].geometry.coordinates;
    const ratio = Math.max(0, Math.min(1, (km - 350) / 72.73));
    const idx = Math.min(routeCoords.length - 1, Math.floor(ratio * routeCoords.length));
    if (mainReady && mapMain.getSource('profile-hover')) {
      mapMain.getSource('profile-hover').setData({
        type: 'FeatureCollection',
        features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: routeCoords[idx] } }]
      });
    }
  });

  profCanvas.addEventListener('mouseleave', () => {
    drawProfileCanvas(null);
    if (mainReady && mapMain.getSource('profile-hover')) {
      mapMain.getSource('profile-hover').setData({ type: 'FeatureCollection', features: [] });
    }
  });

  // --- Step 12: Interactive Vung Ang Station Multi-Criteria Scoring Slider ---
  const vaSlider = document.getElementById('va-weight-slider');
  if (vaSlider) {
    vaSlider.addEventListener('input', () => {
      const urbanPct = Number(vaSlider.value); // default 64% -> PA2 = 80, PA1 = 75
      const engPct = 100 - urbanPct;
      document.getElementById('va-weight-lbl').textContent =
        urbanPct === 64 ? '64% (Theo báo cáo)' : `${urbanPct}% Đô thị / ${engPct}% Đấu nối & GPMB`;

      // Calibrated directly to Slide 50 sub-scores:
      // Urban/Passenger criteria (64% in report): PA2 averages 90.6/100, PA1 averages 64.1/100
      // Engineering/GPMB/QL1 criteria (36% in report): PA2 averages 61.1/100, PA1 averages 94.4/100
      // Check at 64%: PA2 = 0.64*90.6 + 0.36*61.1 = 58.0 + 22.0 = 80.0! PA1 = 0.64*64.1 + 0.36*94.4 = 41.0 + 34.0 = 75.0!
      const s2 = Math.round((urbanPct * 90.6 + engPct * 61.1) / 100);
      const s1 = Math.round((urbanPct * 64.1 + engPct * 94.4) / 100);

      document.getElementById('va-score-pa2').textContent = `${s2} điểm`;
      document.getElementById('va-score-pa1').textContent = `${s1} điểm`;
      document.getElementById('va-bar-pa2').style.width = `${s2}%`;
      document.getElementById('va-bar-pa1').style.width = `${s1}%`;

      const verdict = document.getElementById('va-verdict-text');
      if (s2 > s1) {
        verdict.innerHTML = `👉 <strong>Ưu tiên Ga Mới PA2 (${s2} vs ${s1} điểm):</strong> Lợi thế vượt trội về quỹ đất đô thị biển (313 ha vs 5 ha trong 7 km; 672 ha trong 3 km), kèm điều kiện đầu tư 1,05 km đường nối ĐT.547 và xử lý nền trũng.`;
      } else if (s1 > s2) {
        verdict.innerHTML = `👉 <strong>Ưu tiên Ga Vũng Áng PA1 (${s1} vs ${s2} điểm):</strong> Thuận lợi tức thì về đấu nối tuyến tránh QL1 (cách 70 m), nền đồi cao +22 m không ngập và 0 nhà dân phải giải tỏa trong khung ga.`;
      } else {
        verdict.innerHTML = `👉 <strong>Hai phương án cân bằng (${s1} = ${s2} điểm):</strong> Quyết định phụ thuộc vào cam kết hạ tầng đường nối đô thị biển Kỳ Anh.`;
      }
    });
  }

  // --- Step 15: Multi-Tab Comparison & Searchable 64-Bridge/Tunnel Table ---
  let activeTableTab = 'main3';
  let corridorScope = 'km350'; // 'km350' (72.73km) or 'full' (127.73km)
  let gpmbUnitCost = 0; // tỷ VNĐ/ha (Cell C28 in Excel Suat Dau Tu NQ172!)
  let structSearch = '';
  let structOptFilter = 'all';
  let structTypeFilter = 'all';
  let structPage = 1;
  const PAGE_SIZE = 9;

  const tableHost = document.getElementById('vne-table-pane-content');

  document.querySelectorAll('.vne-table-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTableTab = btn.dataset.ttab;
      document.querySelectorAll('.vne-table-tab').forEach((b) => b.classList.toggle('active', b === btn));
      renderTableTab();
    });
  });

  function renderTableTab() {
    if (activeTableTab === 'main3') {
      const is350 = corridorScope === 'km350';
      const rows = is350
        ? [
            ['Chiều dài đoạn so sánh', 'km', '72,73', '73,97 (+1,24)', '69,99 (−2,74)', 2],
            ['Số đường cong / Rmin', 'Đc / m', '05 / 7.000', '03 / 7.000', '04 / 7.000', 1],
            ['Tổng chiều dài Cầu (số CT)', 'km', '58,19 (17 cầu)', '63,08 (07 cầu)', '36,84 (20 cầu)', 1],
            ['Tổng chiều dài Hầm (số hầm)', 'km', '10,34 (04 hầm)', '8,71 (03 hầm)', '23,27 (13 hầm)', 1],
            ['Tỷ lệ Cầu + Hầm', '%', '94,23% (68,53 km)', '97,05% (71,79 km)', '85,88% (60,11 km)', 0],
            ['Chiều dài nền đào đắp', 'km', '4,20 (5,77%)', '2,18 (2,95%)', '9,88 (14,12%)', 0],
            ['GPMB sơ bộ (Cầu ±26m; Nền ±30m)', 'ha', '327,79', '341,10', '250,85', 2],
            ['Đất ở / Số nhà thu hồi sơ bộ', 'ha / nhà', '12,59 ha / 839 nhà', '20,84 ha / 1.389 nhà', '8,98 ha / 599 nhà', 2],
            ['Khu TĐC Trường Sơn (ranh 52m)', 'ha đất ở', 'Cắt 1,4 km (2,25 ha)', 'Mép Đông 0,4 km (0 ha)', 'Cắt 1,4 km (2,25 ha)', 1],
            ['Giao cắt Cao tốc CT.01 / Điện cao thế', 'lần', '0 CT.01 / 12 điện', '0 CT.01 / 10 điện', '2 CT.01 / 11 điện', 0],
            [
              'Chi phí xây dựng + GPMB bổ sung',
              'Tỷ VNĐ',
              (36357.8 + 327.788 * gpmbUnitCost).toLocaleString('vi-VN', { maximumFractionDigits: 1 }),
              (36872.1 + 341.096 * gpmbUnitCost).toLocaleString('vi-VN', { maximumFractionDigits: 1 }),
              (38764.3 + 250.848 * gpmbUnitCost).toLocaleString('vi-VN', { maximumFractionDigits: 1 }),
              (36357.8 + 327.788 * gpmbUnitCost) <= (36872.1 + 341.096 * gpmbUnitCost) ? 0 : 1
            ],
            ['Kiến nghị báo cáo', 'Kết luận', '★ KIẾN NGHỊ CHỌN', '➜ XEM XÉT CHỌN (Đô thị)', 'Chi phí hầm quá lớn', 0]
          ]
        : [
            ['Chiều dài toàn hành lang (Km295–Km422,7)', 'km', '127,73 (HT: 105,78)', '126,52 (HT: 104,67)', '125,66 (HT: 102,45)', 2],
            ['Số đường cong / Rmin = 7.000m', 'Đc', '12 cong', '14 cong', '14 cong', 0],
            ['Tổng chiều dài Cầu', 'km', '112,17 (22 cầu)', '104,70 (16 cầu)', '84,42 (30 cầu)', 0],
            ['Tổng chiều dài Hầm', 'km', '10,34 (04 hầm)', '8,86 (05 hầm)', '23,91 (28 hầm)', 1],
            ['Tỷ lệ Cầu + Hầm', '%', '95,91%', '89,76%', '86,21%', 0],
            ['GPMB sơ bộ toàn hành lang', 'ha', '614,60', '622,20', '542,96', 2],
            ['Đất ở / Số nhà thu hồi sơ bộ', 'ha / nhà', '22,66 ha / 1.510 nhà', '37,51 ha / 2.485 nhà', '16,02 ha / 1.080 nhà', 2],
            ['Hệ thống Ga & Trạm bảo dưỡng', 'Công trình', '2 ga khách, 1 ga hàng, 3 TBD', '2 ga khách, 1 ga hàng, 3 TBD', '2 ga khách, 1 ga hàng, 3 TBD', -1],
            ['Ước tính sơ bộ chi phí công trình', 'Tỷ VNĐ', '61.209,1', '57.512,6', '62.051,6', 1]
          ];

      tableHost.innerHTML = `
        <div class="vne-table-toolbar">
          <select class="vne-table-select" id="sel-corridor-scope">
            <option value="km350" ${is350 ? 'selected' : ''}>Phạm vi: Đoạn phân nhánh Km350 – Km422,7 (Excel Báo cáo 3PA)</option>
            <option value="full" ${!is350 ? 'selected' : ''}>Phạm vi: Toàn hành lang Km295 – Km422,7 (Slide 24)</option>
          </select>
          ${is350 ? `
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#334155;font-weight:600;">
            Đơn giá GPMB cộng thêm (tỷ/ha):
            <input type="number" id="inp-gpmb-rate" min="0" max="50" step="1" value="${gpmbUnitCost}"
              style="width:62px;padding:5px 7px;border:1px solid #cbd5e1;border-radius:6px;font-weight:700;" />
          </label>` : ''}
        </div>
        <div class="vne-table-wrap">
          <table class="vne-data-table">
            <thead>
              <tr>
                <th>Chỉ tiêu so sánh</th>
                <th>Đơn vị</th>
                <th style="color:#dc2626">PA1 · Vi chỉnh Pre-FS</th>
                <th style="color:#0891b2">PA2 · Phía Đông</th>
                <th style="color:#a21caf">PA3 · Phía Tây ĐBCT</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((r) => `
                <tr>
                  <td><strong>${r[0]}</strong></td>
                  <td>${r[1]}</td>
                  <td class="${r[5] === 0 ? 'best-cell' : ''}">${r[2]}</td>
                  <td class="${r[5] === 1 ? 'best-cell' : ''}">${r[3]}</td>
                  <td class="${r[5] === 2 ? 'best-cell' : ''}">${r[4]}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;

      document.getElementById('sel-corridor-scope').addEventListener('change', (e) => {
        corridorScope = e.target.value;
        renderTableTab();
      });
      const inpRate = document.getElementById('inp-gpmb-rate');
      if (inpRate) {
        inpRate.addEventListener('input', (e) => {
          gpmbUnitCost = Math.max(0, Number(e.target.value) || 0);
          renderTableTab();
        });
      }
      return;
    }

    if (activeTableTab === 'subopts') {
      tableHost.innerHTML = `
        <div class="vne-table-wrap">
          <table class="vne-data-table">
            <thead>
              <tr>
                <th>Tiêu chí (Km350 – Điểm cuối)</th>
                <th style="color:#dc2626">PA1 (Kiến nghị)</th>
                <th>PA1-A (Tránh TĐC, cắt mỏ)</th>
                <th>PA1-B (Vòng Đông TĐC)</th>
                <th style="color:#a21caf">PA3 (Tây ĐBCT)</th>
                <th>PA3-A (Thẳng Tây)</th>
              </tr>
            </thead>
            <tbody>
              <tr><td><strong>Chiều dài tuyến</strong></td><td class="best-cell">72,73 km</td><td>71,34 km</td><td>75,30 km</td><td>69,99 km</td><td>64,04 km</td></tr>
              <tr><td><strong>Chiều dài Cầu</strong></td><td>58,19 km (17 CT)</td><td>55,46 km (24 CT)</td><td>59,11 km (11 CT)</td><td>36,84 km (20 CT)</td><td>35,29 km (24 CT)</td></tr>
              <tr><td><strong>Chiều dài Hầm</strong></td><td class="best-cell">10,34 km (4 hầm)</td><td>11,20 km (6 hầm)</td><td>11,6 km (1 hầm liền 8,65 km)</td><td>23,27 km (13 hầm)</td><td>23,52 km (18 hầm)</td></tr>
              <tr><td><strong>TĐC Trường Sơn (đất ở)</strong></td><td>Cắt 1,40 km (2,25 ha)</td><td>Mép Tây (0,29 ha)</td><td class="best-cell">Phía Đông (0,21 ha)</td><td>Cắt 1,40 km (2,25 ha)</td><td class="best-cell">Không cắt</td></tr>
              <tr><td><strong>Số nhà trong ranh 52 m</strong></td><td class="best-cell">839 – 939 nhà</td><td>1.203 nhà</td><td>1.161 nhà</td><td>599 nhà</td><td>416 nhà</td></tr>
              <tr><td><strong>Mỏ Cà Cưỡng &amp; Đất QP/AN</strong></td><td class="best-cell">Không cắt</td><td>Cắt mỏ GĐ2 (0,34 km)</td><td class="best-cell">Không cắt</td><td class="best-cell">Không cắt</td><td>Cắt 63 m đất QP/AN</td></tr>
              <tr><td><strong>Chi phí công trình sơ bộ</strong></td><td class="best-cell">36.357,8 tỷ</td><td>35.924,9 tỷ</td><td>36.884,8 tỷ</td><td>38.764,3 tỷ</td><td>37.471,4 tỷ</td></tr>
            </tbody>
          </table>
        </div>
      `;
      return;
    }

    // Tab 3: Searchable & Paginated 64 Bridge & Tunnel Inventory (Stable input DOM + Click to fly!)
    if (!document.getElementById('inp-struct-search')) {
      tableHost.innerHTML = `
        <div class="vne-table-toolbar">
          <input type="text" class="vne-table-search" id="inp-struct-search" placeholder="🔍 Tìm theo xã/phường, lý trình Km (vd: Phú Trạch, Kỳ Văn, Km399)..." value="${structSearch}" />
          <select class="vne-table-select" id="sel-struct-opt">
            <option value="all">Tất cả phương án (64)</option>
            <option value="pa1">PA1 · Vi chỉnh Pre-FS (21)</option>
            <option value="pa2">PA2 · Phía Đông (10)</option>
            <option value="pa3">PA3 · Phía Tây ĐBCT (33)</option>
          </select>
          <select class="vne-table-select" id="sel-struct-type">
            <option value="all">Cầu &amp; Hầm</option>
            <option value="bridge">Chỉ Cầu cạn (44)</option>
            <option value="tunnel">Chỉ Hầm xuyên núi (20)</option>
          </select>
        </div>
        <div id="vne-struct-results-host"></div>
      `;
      document.getElementById('sel-struct-opt').value = structOptFilter;
      document.getElementById('sel-struct-type').value = structTypeFilter;
      document.getElementById('inp-struct-search').addEventListener('input', (e) => {
        structSearch = e.target.value;
        structPage = 1;
        renderStructResultsOnly();
      });
      document.getElementById('sel-struct-opt').addEventListener('change', (e) => {
        structOptFilter = e.target.value; structPage = 1; renderStructResultsOnly();
      });
      document.getElementById('sel-struct-type').addEventListener('change', (e) => {
        structTypeFilter = e.target.value; structPage = 1; renderStructResultsOnly();
      });
    }
    renderStructResultsOnly();
  }

  function renderStructResultsOnly() {
    const resHost = document.getElementById('vne-struct-results-host');
    if (!resHost) return;
    const kw = structSearch.trim().toLowerCase();
    const filtered = DATA.bridgeTunnelTable.filter((r) => {
      if (structOptFilter !== 'all' && r.option !== structOptFilter) return false;
      if (structTypeFilter !== 'all' && r.type !== structTypeFilter) return false;
      if (kw) {
        const hay = `${r.optionLabel} ${r.typeLabel} ${r.fromKm} ${r.toKm} ${r.commune}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (structPage > totalPages) structPage = totalPages;
    const slice = filtered.slice((structPage - 1) * PAGE_SIZE, structPage * PAGE_SIZE);

    resHost.innerHTML = `
      <div class="vne-table-wrap">
        <table class="vne-data-table">
          <thead>
            <tr>
              <th>TT</th>
              <th>Phương án</th>
              <th>Hạng mục</th>
              <th>Từ Km → Đến Km</th>
              <th>Chiều dài</th>
              <th>Địa phận xã / phường</th>
            </tr>
          </thead>
          <tbody>
            ${slice.map((r) => `
              <tr class="clickable-row" data-id="${r.id}">
                <td>${r.id}</td>
                <td><strong style="color:${r.option === 'pa1' ? '#dc2626' : (r.option === 'pa2' ? '#0891b2' : '#a21caf')}">${r.option.toUpperCase()}</strong></td>
                <td><span style="color:${r.type === 'tunnel' ? '#ea580c' : '#0284c7'};font-weight:700;">${r.type === 'tunnel' ? '⛰️ Hầm' : '🌉 Cầu'}</span></td>
                <td><code>${r.fromKm} → ${r.toKm}</code></td>
                <td><strong>${r.lengthKm.toFixed(2)} km</strong> <small style="color:#64748b">(${Math.round(r.lengthM)}m)</small></td>
                <td>${r.commune}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="vne-pagination">
        <span>Hiển thị ${slice.length} / ${filtered.length} công trình (Click vào dòng bất kỳ để bay tới vị trí trên bản đồ)</span>
        <div class="vne-page-btns">
          <button class="vne-page-btn" id="btn-pg-prev" ${structPage <= 1 ? 'disabled' : ''}>‹</button>
          <span><strong>${structPage}</strong> / ${totalPages}</span>
          <button class="vne-page-btn" id="btn-pg-next" ${structPage >= totalPages ? 'disabled' : ''}>›</button>
        </div>
      </div>
    `;

    document.getElementById('btn-pg-prev').addEventListener('click', () => {
      if (structPage > 1) { structPage--; renderStructResultsOnly(); }
    });
    document.getElementById('btn-pg-next').addEventListener('click', () => {
      if (structPage < totalPages) { structPage++; renderStructResultsOnly(); }
    });

    resHost.querySelectorAll('.clickable-row').forEach((tr) => {
      tr.addEventListener('click', () => {
        const rec = DATA.bridgeTunnelTable.find((x) => x.id === Number(tr.dataset.id));
        if (rec && rec.coord && mainReady) {
          mapMain.setFilter('route-structures-line', null);
          setLayerVis(mapMain, ['route-structures-line'], true);
          mapMain.flyTo({ center: rec.coord, zoom: 12.8, pitch: 35, duration: 1200 });
          showMapPopup(mapMain, rec.coord, `
            <div class="vne-popup-title">${rec.typeLabel} · ${rec.lengthKm} km (${rec.optionLabel})</div>
            <div class="vne-popup-pill">${rec.fromKm} → ${rec.toKm}</div>
            <div class="vne-popup-desc">Địa phận: ${rec.commune}</div>
          `, 12);
        }
      });
    });
  }
  renderTableTab();

  // --- Step 16 Self-Service Explorer Controls & Search ---
  const zoningTogglesHost = document.getElementById('vne-zoning-toggles');
  const activeZoningCats = new Set(VA_ZONING.categories.map((c) => c.id));

  VA_ZONING.categories.forEach((cat) => {
    const lbl = document.createElement('label');
    lbl.className = 'vne-chk-label';
    lbl.innerHTML = `
      <input type="checkbox" data-zcat="${cat.id}" checked />
      <span class="vne-chk-box" style="background:${cat.color}">✓</span>
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${cat.name}">${cat.name}</span>
    `;
    lbl.querySelector('input').addEventListener('change', (e) => {
      if (e.target.checked) activeZoningCats.add(cat.id);
      else activeZoningCats.delete(cat.id);
      if (mainReady) {
        mapMain.setFilter('va-zoning-fill', ['in', ['get', 'cat'], ['literal', Array.from(activeZoningCats)]]);
      }
    });
    zoningTogglesHost.appendChild(lbl);
  });

  // Top-center Explorer Mode Switcher Pills
  document.querySelectorAll('.vne-mode-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.vne-mode-pill').forEach((p) => p.classList.toggle('active', p === pill));
      const mode = pill.dataset.exmode;
      if (!mainReady) return;
      if (mode === 'routes') {
        setBasemapTheme(mapMain, 'dark');
        setLayerVis(mapMain, ['route-pa1-line', 'route-pa1-glow', 'route-pa2-line', 'route-pa2-glow', 'route-pa3-line', 'route-pa3-glow'], true);
        setLayerVis(mapMain, ['route-structures-line', 'va-zoning-fill', 'va-zoning-line'], false);
      } else if (mode === 'structures') {
        setBasemapTheme(mapMain, 'dark');
        mapMain.setFilter('route-structures-line', null);
        setLayerVis(mapMain, ['route-structures-line'], true);
        setLayerVis(mapMain, ['route-pa1-line', 'route-pa2-line', 'route-pa3-line', 'va-zoning-fill'], false);
      } else if (mode === 'vungang') {
        setBasemapTheme(mapMain, 'light');
        setLayerVis(mapMain, ['va-zoning-fill', 'va-zoning-line', 'va-catchment-line', 'route-pa1-line', 'route-pa2-line'], true);
        mapMain.flyTo({ center: [106.318, 18.055], zoom: 12.1, pitch: 15, duration: 1200 });
      } else if (mode === 'satellite') {
        setBasemapTheme(mapMain, 'sat');
        setLayerVis(mapMain, ['route-pa1-line', 'route-pa2-line', 'route-pa3-line'], true);
      }
    });
  });

  // Opacity Slider
  document.getElementById('vne-opacity-slider').addEventListener('input', (e) => {
    const pct = Number(e.target.value);
    document.getElementById('vne-opacity-val').textContent = `${pct}%`;
    if (!mainReady) return;
    const op = pct / 100;
    if (mapMain.getLayer('va-zoning-fill')) mapMain.setPaintProperty('va-zoning-fill', 'fill-opacity', op * 0.85);
    ['pa1', 'pa2', 'pa3'].forEach((k) => {
      if (mapMain.getLayer(`route-${k}-line`)) mapMain.setPaintProperty(`route-${k}-line`, 'line-opacity', op);
    });
  });

  // Layer Checkboxes
  document.querySelectorAll('#vne-layer-toggles input[type="checkbox"]').forEach((chk) => {
    chk.addEventListener('change', () => {
      if (!mainReady) return;
      const ly = chk.dataset.layer;
      const on = chk.checked;
      if (ly === 'pa1') setLayerVis(mapMain, ['route-pa1-line', 'route-pa1-glow'], on);
      if (ly === 'pa2') setLayerVis(mapMain, ['route-pa2-line', 'route-pa2-glow'], on);
      if (ly === 'pa3') setLayerVis(mapMain, ['route-pa3-line', 'route-pa3-glow'], on);
      if (ly === 'prefs') setLayerVis(mapMain, ['route-prefs-line'], on);
      if (ly === 'stations') setLayerVis(mapMain, ['stations-circle', 'stations-label', 'tod-fill', 'tod-outline'], on);
      if (ly === 'tdc') setLayerVis(mapMain, ['tdc-points-circle', 'tdc-points-label', 'tdc-poly-fill', 'tdc-poly-line'], on);
      if (ly === 'adjustments') setLayerVis(mapMain, ['adj-points-circle', 'adj-points-num'], on);
      if (ly === 'power') setLayerVis(mapMain, ['power-lines-layer', 'power-subs-circle'], on);
    });
  });

  // Autocomplete Search Index (27 Communes + 9 Stations/Depots + 34 TDC + 9 Local Adjustments)
  const SEARCH_INDEX = [
    ...DATA.communes.map((c) => ({
      title: c.name, tag: `${c.type} · ${c.kmCenter}`, desc: c.desc, coord: c.coord, zoom: 12.6
    })),
    ...DATA.stations.map((s) => ({
      title: s.name, tag: `Nhà ga / TBD · ${s.km}`, desc: s.desc, coord: s.coord, zoom: 13.6
    })),
    ...DATA.tdcSites.map((t) => ({
      title: `${t.code}: Khu TĐC ${t.name}`, tag: 'Khu tái định cư', desc: 'Khu tái định cư phục vụ GPMB tuyến ĐSTĐC qua tỉnh Hà Tĩnh.', coord: t.center, zoom: 14.0
    })),
    ...DATA.localAdjustments.map((a) => ({
      title: `Vi chỉnh #${a.id}: ${a.name}`, tag: a.km, desc: a.summary, coord: a.coord, zoom: 13.4
    }))
  ];

  const searchInp = document.getElementById('vne-explorer-search');
  const searchDrop = document.getElementById('vne-search-dropdown');
  const searchClear = document.getElementById('vne-search-clear');

  function renderSearchDropdown(q) {
    const clean = q.trim().toLowerCase();
    searchClear.style.display = clean ? 'block' : 'none';
    const matches = clean
      ? SEARCH_INDEX.filter((it) => `${it.title} ${it.tag}`.toLowerCase().includes(clean)).slice(0, 14)
      : SEARCH_INDEX.slice(0, 10);

    if (!matches.length) {
      searchDrop.innerHTML = `<div class="vne-search-opt"><span>Không tìm thấy kết quả phù hợp</span></div>`;
      searchDrop.classList.add('open');
      return;
    }

    searchDrop.innerHTML = matches.map((m, idx) => `
      <div class="vne-search-opt" data-idx="${idx}">
        <span>${m.title}</span>
        <small>${m.tag}</small>
      </div>
    `).join('');
    searchDrop.classList.add('open');

    searchDrop.querySelectorAll('.vne-search-opt').forEach((el, idx) => {
      el.addEventListener('click', () => {
        const item = matches[idx];
        searchInp.value = item.title;
        searchDrop.classList.remove('open');
        searchClear.style.display = 'block';
        if (mainReady) {
          mapMain.flyTo({ center: item.coord, zoom: item.zoom, pitch: 25, duration: 1200 });
          showMapPopup(mapMain, item.coord, `
            <div class="vne-popup-title">${item.title}</div>
            <div class="vne-popup-pill">${item.tag}</div>
            <div class="vne-popup-desc">${item.desc}</div>
          `, 12);
        }
      });
    });
  }

  searchInp.addEventListener('focus', () => renderSearchDropdown(searchInp.value));
  searchInp.addEventListener('input', () => renderSearchDropdown(searchInp.value));
  searchClear.addEventListener('click', () => {
    searchInp.value = '';
    searchClear.style.display = 'none';
    searchDrop.classList.remove('open');
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.vne-search-wrap')) searchDrop.classList.remove('open');
  });

  // --- Bottom-Right Map Navigation Buttons ---
  function activeControlledMap() {
    return document.getElementById('vne-map-split-view').classList.contains('active') ? mapLeft : mapMain;
  }
  document.getElementById('nav-zoom-in').addEventListener('click', () => activeControlledMap().zoomIn());
  document.getElementById('nav-zoom-out').addEventListener('click', () => activeControlledMap().zoomOut());
  document.getElementById('nav-pitch').addEventListener('click', () => {
    const m = activeControlledMap();
    m.easeTo({ pitch: m.getPitch() > 15 ? 0 : 48, duration: 600 });
  });
  document.getElementById('nav-north').addEventListener('click', () => {
    activeControlledMap().easeTo({ bearing: 0, pitch: 0, duration: 600 });
  });
  document.getElementById('nav-reset').addEventListener('click', () => {
    activeControlledMap().flyTo({ center: [106.05, 18.28], zoom: 8.85, pitch: 20, bearing: -10, duration: 1100 });
  });

  // --- 16-Step Scrollytelling State Machine ---
  const splitViewEl = document.getElementById('vne-map-split-view');
  const heroIntroEl = document.getElementById('vne-hero-intro');
  const heroGradEl = document.getElementById('vne-hero-gradient');
  const step4OverlayEl = document.getElementById('vne-step4-overlay');
  const explorerHudEl = document.getElementById('vne-explorer-hud');

  let currentStep = 1;

  function applyMainStepState(step) {
    currentStep = step;

    // Update top chapter highlight
    document.querySelectorAll('.vne-chap-btn').forEach((btn) => {
      const j = Number(btn.dataset.jump.replace('step-', ''));
      let isAct = false;
      if (j === 1 && step <= 2) isAct = true;
      else if (j === 3 && step >= 3 && step <= 5) isAct = true;
      else if (j === 6 && step >= 6 && step <= 10) isAct = true;
      else if (j === 11 && step >= 11 && step <= 14) isAct = true;
      else if (j === 15 && step === 15) isAct = true;
      else if (j === 16 && step === 16) isAct = true;
      btn.classList.toggle('active', isAct);
    });

    // Overlays visibility
    heroIntroEl.classList.toggle('hidden', step !== 1);
    heroGradEl.classList.toggle('hidden', step !== 1);
    step4OverlayEl.classList.toggle('active', step === 4);
    explorerHudEl.classList.toggle('active', step === 16);

    const isSplitStep = step === 7 || step === 8 || step === 9 || step === 11;
    splitViewEl.classList.toggle('active', isSplitStep);
    if (isSplitStep) {
      setTimeout(() => {
        mapLeft.resize();
        mapRight.resize();
      }, 40);
    }

    // Auto-open profile drawer on Step 10 (unless manually toggled)
    if (!manualProfileToggle) {
      const showProf = step === 10;
      profDrawer.classList.toggle('active', showProf);
      document.getElementById('btn-toggle-profile').classList.toggle('active', showProf);
      if (showProf) drawProfileCanvas();
    }

    if (!mainReady) return;

    // Reset default main map layer visibilities before applying step-specific emphasis
    setLayerVis(mapMain, ['route-pa1-line', 'route-pa1-glow'], true);
    setLayerVis(mapMain, ['route-pa2-line', 'route-pa2-glow', 'route-pa3-line', 'route-pa3-glow'], step >= 6 || step === 1);
    setLayerVis(mapMain, ['route-prefs-line', 'route-structures-line', 'va-zoning-fill', 'va-zoning-line', 'va-catchment-line', 'power-lines-layer', 'power-subs-circle', 'tdc-points-circle', 'tdc-points-label', 'tdc-poly-fill', 'tdc-poly-line', 'adj-points-circle', 'adj-points-num'], false);

    if (step !== 4) {
      mapMain.setPadding({ left: 0, right: 0, top: 0, bottom: 0 });
    }

    switch (step) {
      case 1:
        setBasemapTheme(mapMain, 'dark');
        setLegend([
          { color: '#ef4444', label: 'PA1 · Vi chỉnh Pre-FS' },
          { color: '#06b6d4', label: 'PA2 · Phía Đông' },
          { color: '#d946ef', label: 'PA3 · Phía Tây ĐBCT' }
        ]);
        mapMain.flyTo({ center: [106.05, 18.28], zoom: 8.85, pitch: 22, bearing: -12, duration: 1300 });
        break;

      case 2:
        setBasemapTheme(mapMain, 'dark');
        setLayerVis(mapMain, ['route-prefs-line'], true);
        setLegend([
          { type: 'dashed', label: 'Tim tuyến gốc Pre-FS (Rmin 6.500 m)' },
          { color: '#ef4444', label: 'Tim tuyến nâng chuẩn Rmin = 7.000 m (350 km/h)' }
        ]);
        mapMain.flyTo({ center: [105.92, 18.38], zoom: 9.5, pitch: 18, bearing: -8, duration: 1300 });
        break;

      case 3:
        setBasemapTheme(mapMain, 'sat_dim');
        setLayerVis(mapMain, ['route-prefs-line', 'adj-points-circle', 'adj-points-num'], true);
        setLegend([
          { type: 'dot', color: '#e11d48', label: '9 Vị trí vi chỉnh theo VB 4092/UBND-GT' },
          { type: 'dashed', label: 'Tim gốc Pre-FS' },
          { color: '#ef4444', label: 'Tim vi chỉnh PA1' }
        ]);
        mapMain.flyTo({ center: [105.88, 18.42], zoom: 9.8, pitch: 15, bearing: 0, duration: 1300 });
        break;

      case 4:
        setBasemapTheme(mapMain, 'dark');
        setLegend([
          { color: '#ef4444', label: 'Hành lang chính tuyến ĐSTĐC 350 km/h' },
          { type: 'dot', color: '#ffffff', label: 'Tổ hợp kiến trúc 3D Ga · Cầu cạn · Hầm' }
        ]);
        mapMain.flyTo({
          center: [106.13, 18.18],
          zoom: 8.95,
          pitch: 0,
          bearing: 0,
          padding: { left: 490, right: 440, top: 60, bottom: 30 },
          duration: 1100
        });
        setTimeout(updateStep4Leaders, 150);
        break;

      case 5:
        setBasemapTheme(mapMain, 'sat_dim');
        setLegend([
          { type: 'dot', color: '#ef4444', label: 'Ga Hà Tĩnh PA1 (★ Kiến nghị · Km332+232)' },
          { type: 'dot', color: '#06b6d4', label: 'Ga PA2 (Nội thị)' },
          { type: 'dot', color: '#d946ef', label: 'Ga PA3 (Tây Nam)' }
        ]);
        mapMain.flyTo({ center: DATA.keyNodes.gaHaTinhPA1, zoom: 12.6, pitch: 32, bearing: -15, duration: 1300 });
        break;

      case 6:
        setBasemapTheme(mapMain, 'dark');
        setLegend([
          { color: '#ef4444', label: 'PA1 · Vi chỉnh Pre-FS (72,73 km · 36.358 tỷ)' },
          { color: '#06b6d4', label: 'PA2 · Phía Đông (73,97 km · 36.872 tỷ)' },
          { color: '#d946ef', label: 'PA3 · Phía Tây ĐBCT (69,99 km · 38.764 tỷ)' }
        ]);
        mapMain.flyTo({ center: [106.26, 18.04], zoom: 9.95, pitch: 24, bearing: -18, duration: 1300 });
        break;

      case 7:
        setLegend([]);
        if (leftReady && rightReady) {
          applySplitPanePreset(mapLeft, 'pa1', 'left');
          applySplitPanePreset(mapRight, 'pa2', 'right');
          mapLeft.flyTo({ center: [106.28, 18.08], zoom: 10.85, pitch: 0, bearing: 0, duration: 1200 });
        }
        break;

      case 8:
        setLegend([]);
        if (leftReady && rightReady) {
          applySplitPanePreset(mapLeft, 'struct_pa1', 'left');
          applySplitPanePreset(mapRight, 'struct_pa3', 'right');
          mapLeft.flyTo({ center: [106.21, 18.09], zoom: 10.95, pitch: 0, bearing: 0, duration: 1200 });
        }
        break;

      case 9:
        setLegend([]);
        if (leftReady && rightReady) {
          applySplitPanePreset(mapLeft, 'pa1', 'left');
          applySplitPanePreset(mapRight, 'sat_clean', 'right');
          mapLeft.flyTo({ center: DATA.specialZones[0].coord, zoom: 12.6, pitch: 0, bearing: 0, duration: 1200 });
        }
        break;

      case 10:
        setBasemapTheme(mapMain, 'sat_dim');
        mapMain.setFilter('route-structures-line', null);
        setLayerVis(mapMain, ['route-structures-line'], true);
        setLegend([
          { color: '#38bdf8', label: 'Cầu cạn vượt thung lũng' },
          { color: '#f97316', label: 'Cụm hầm xuyên dãy Hoành Sơn (đỉnh 722 m)' },
          { color: '#22c55e', label: 'Nền đào đắp' }
        ]);
        mapMain.flyTo({ center: [106.38, 17.95], zoom: 11.4, pitch: 48, bearing: -28, duration: 1400 });
        break;

      case 11:
        setLegend([]);
        if (leftReady && rightReady) {
          applySplitPanePreset(mapLeft, 'va_pa1', 'left');
          applySplitPanePreset(mapRight, 'va_pa2', 'right');
          mapLeft.flyTo({ center: [106.322, 18.052], zoom: 12.35, pitch: 0, bearing: 0, duration: 1200 });
        }
        break;

      case 12:
        setBasemapTheme(mapMain, 'light');
        setLayerVis(mapMain, ['va-zoning-fill', 'va-zoning-line', 'va-catchment-line'], true);
        setLegend([
          { color: '#f97316', label: 'Dân cư đô thị' },
          { color: '#ec4899', label: 'Du lịch biển' },
          { color: '#38bdf8', label: 'Dự trữ phát triển' },
          { color: '#8b5cf6', label: 'Công nghiệp & Cảng' },
          { color: '#22d3ee', label: 'Bán kính 3 km & 7 km quanh Ga PA1 / PA2' }
        ]);
        mapMain.flyTo({ center: [106.33, 18.058], zoom: 11.85, pitch: 18, bearing: 0, duration: 1300 });
        break;

      case 13:
        setBasemapTheme(mapMain, 'dark');
        setLayerVis(mapMain, ['power-lines-layer', 'power-subs-circle'], true);
        setLegend([
          { color: '#facc15', label: 'Đường dây & TBA 500kV' },
          { color: '#c084fc', label: 'Đường dây 220kV / 110kV' },
          { color: '#ef4444', label: 'PA1 (12 giao cắt)' },
          { color: '#06b6d4', label: 'PA2 (10 giao cắt)' },
          { color: '#d946ef', label: 'PA3 (11 giao cắt)' }
        ]);
        mapMain.flyTo({ center: [106.22, 18.08], zoom: 10.1, pitch: 20, bearing: -10, duration: 1200 });
        break;

      case 14:
        setBasemapTheme(mapMain, 'sat_dim');
        setLayerVis(mapMain, ['tdc-points-circle', 'tdc-points-label', 'tdc-poly-fill', 'tdc-poly-line'], true);
        setLegend([
          { type: 'dot', color: '#facc15', label: '34 Khu tái định cư quy hoạch dọc Hà Tĩnh (Click xem chi tiết)' },
          { color: '#ef4444', label: 'PA1 (327,8 ha)' },
          { color: '#06b6d4', label: 'PA2 (341,1 ha)' },
          { color: '#d946ef', label: 'PA3 (250,8 ha)' }
        ]);
        mapMain.flyTo({ center: [106.02, 18.31], zoom: 9.45, pitch: 15, bearing: -10, duration: 1300 });
        break;

      case 15:
        setBasemapTheme(mapMain, 'dark');
        mapMain.setFilter('route-structures-line', null);
        setLayerVis(mapMain, ['route-structures-line'], true);
        setLegend([
          { color: '#38bdf8', label: 'Cầu cạn (44 công trình)' },
          { color: '#f97316', label: 'Hầm xuyên núi (20 công trình)' },
          { color: '#22c55e', label: 'Nền đào đắp' }
        ]);
        mapMain.flyTo({ center: [106.16, 18.05], zoom: 9.7, pitch: 20, bearing: -15, duration: 1200 });
        break;

      case 16:
        setLegend([]);
        setBasemapTheme(mapMain, 'dark');
        setLayerVis(mapMain, ['tdc-points-circle', 'adj-points-circle', 'adj-points-num'], true);
        mapMain.flyTo({ center: [106.12, 18.2], zoom: 9.35, pitch: 16, bearing: 0, duration: 1200 });
        break;
    }
  }

  // IntersectionObserver for the 16 Scrollytelling Steps
  const stepEls = document.querySelectorAll('.vne-step-item');
  const stepObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const st = Number(entry.target.dataset.step);
          if (st && st !== currentStep) {
            applyMainStepState(st);
          }
        }
      });
    },
    { rootMargin: '-32% 0px -38% 0px', threshold: 0.05 }
  );
  stepEls.forEach((el) => stepObserver.observe(el));

  // Top chapter jump buttons & reading progress bar
  document.querySelectorAll('.vne-chap-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.jump);
      if (target) target.scrollIntoView({ behavior: 'smooth' });
    });
  });

  window.addEventListener('scroll', () => {
    const docH = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0;
    document.getElementById('vne-progress-bar').style.width = `${pct}%`;
  }, { passive: true });

  // --- Lightbox & 3D BIM Viewer Modal ---
  const lbModal = document.getElementById('vne-lightbox');
  const lbImg = document.getElementById('vne-lightbox-img');
  const lbCap = document.getElementById('vne-lightbox-cap');

  function openLightbox(src, caption) {
    lbImg.src = src;
    lbCap.textContent = caption || '';
    lbModal.classList.add('open');
  }
  window.openLightbox = openLightbox;

  document.querySelectorAll('[data-lightbox]').forEach((el) => {
    el.addEventListener('click', () => {
      openLightbox(el.dataset.lightbox, el.dataset.caption);
    });
  });

  document.getElementById('vne-lightbox-close').addEventListener('click', () => lbModal.classList.remove('open'));
  lbModal.addEventListener('click', (e) => {
    if (e.target === lbModal) lbModal.classList.remove('open');
  });

  const modal3D = document.getElementById('vne-3d-modal');
  const iframe3D = document.getElementById('vne-3d-iframe');

  function open3DModal() {
    if (!iframe3D.getAttribute('src')) {
      iframe3D.setAttribute('src', 'mo_hinh_3d.html');
    }
    modal3D.classList.add('open');
  }
  window.open3DModal = open3DModal;

  document.getElementById('btn-open-3d').addEventListener('click', open3DModal);
  document.getElementById('vne-3d-close').addEventListener('click', () => modal3D.classList.remove('open'));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      lbModal.classList.remove('open');
      modal3D.classList.remove('open');
    }
  });
})();
