export const ARENAS = {
  plaza: {
    id: 'plaza',
    name: 'Dusk Plaza',
    badge: '🌇 Dusk Plaza',
    skyStops: ['#8d5d47', '#bd8460', '#dfaa78', '#f3ca95'],
    fogColor: '#c48b66',
    feverFogColor: '#d6633e',
    groundColor: '#9c6e4c',
    hemiSky: 0xf8dcc0,
    hemiGround: 0x6f4b37,
    sunColor: 0xffe1b8,
    rimColor: 0xffb578
  },
  izakaya: {
    id: 'izakaya',
    name: 'Night Izakaya',
    badge: '🏮 Night Izakaya',
    skyStops: ['#1c223d', '#31375e', '#58486e', '#945d63'],
    fogColor: '#3a3456',
    feverFogColor: '#8c2f45',
    groundColor: '#5c4b52',
    hemiSky: 0xaab7f0,
    hemiGround: 0x3b2a38,
    sunColor: 0xffc68a,
    rimColor: 0xff7052
  },
  harbour: {
    id: 'harbour',
    name: 'Harbour Pier',
    badge: '⚓ Harbour Pier',
    skyStops: ['#284b6b', '#4b7b9e', '#8bb5c4', '#f2cfa0'],
    fogColor: '#6f97ad',
    feverFogColor: '#cf6b4b',
    groundColor: '#8f7254',
    hemiSky: 0xd8f0ff,
    hemiGround: 0x455c6e,
    sunColor: 0xffe8c2,
    rimColor: 0x6ed4ff
  }
};

export const ARENA_LIST = Object.values(ARENAS);
