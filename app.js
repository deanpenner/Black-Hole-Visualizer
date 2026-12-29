{
const $ = id => document.getElementById(id), cv = $('cv'), msg = $('lmsg');
const fail = t => { $('load').hidden = false; $('load').style.display = ''; msg.textContent = t; };
const gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
if (!gl) fail('This page needs WebGL 2, which this browser does not offer. A current Chrome, Safari, Edge or Firefox will run it.');
else main().catch(e => { console.error(e); fail('The view could not start on this device. ' + String(e.message || e).slice(0, 160)); });

async function main() {
const small = Math.min(screen.width, screen.height) < 600;
const hdr = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
gl.getExtension('OES_texture_float_linear');
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics driver stopped. Reload the page to start again.'); });

/* ---------- small WebGL helpers ---------- */
function program(vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh); p['s' + t] = sh;
  }
  gl.bindAttribLocation(p, 0, vs.includes('in vec2 aP') ? 'aP' : 'p'); gl.bindAttribLocation(p, 1, 'aM');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(p) + gl.getShaderInfoLog(p['s' + gl.VERTEX_SHADER]) + gl.getShaderInfoLog(p['s' + gl.FRAGMENT_SHADER]));
  const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}
const tex = (target, params) => { const t = gl.createTexture(); gl.bindTexture(target, t); for (const k in params) gl.texParameteri(target, gl[k], gl[params[k]]); return t; };
const near = { TEXTURE_MIN_FILTER: 'NEAREST', TEXTURE_MAG_FILTER: 'NEAREST', TEXTURE_WRAP_S: 'CLAMP_TO_EDGE', TEXTURE_WRAP_T: 'CLAMP_TO_EDGE' };
const dataTex = (w, h, f) => { const t = tex(gl.TEXTURE_2D, near); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); return t; };
const bind = (unit, target, t, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); gl.uniform1i(loc, unit); };
const quad = gl.createVertexArray(); gl.bindVertexArray(quad);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const tri = () => { gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLES, 0, 3); };
const frame = () => new Promise(r => { let d = 0; const f = () => d++ || r(); requestAnimationFrame(f); setTimeout(f, 60); });

/* ---------- build the sky ---------- */
const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
await frame();
const img = new Image(); img.src = SKY.milky; await img.decode();
const fb = gl.createFramebuffer();
msg.textContent = 'Building the Milky Way…'; await frame();
const mapT = tex(gl.TEXTURE_2D, { TEXTURE_MIN_FILTER: 'LINEAR', TEXTURE_MAG_FILTER: 'LINEAR', TEXTURE_WRAP_S: 'REPEAT', TEXTURE_WRAP_T: 'CLAMP_TO_EDGE' });
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
const F = small ? 1024 : 2048, milky = tex(gl.TEXTURE_CUBE_MAP, { TEXTURE_MIN_FILTER: 'LINEAR_MIPMAP_LINEAR', TEXTURE_MAG_FILTER: 'LINEAR', TEXTURE_WRAP_S: 'CLAMP_TO_EDGE', TEXTURE_WRAP_T: 'CLAMP_TO_EDGE' });
gl.texStorage2D(gl.TEXTURE_CUBE_MAP, Math.log2(F) + 1, gl.RGBA8, F, F);
{ const P = program(GLSL.quadVS, GLSL.milkyFS); gl.useProgram(P.p); bind(0, gl.TEXTURE_2D, mapT, P.u.uMap); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, F, F);
  for (let f = 0; f < 6; f++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, milky, 0); gl.uniform1i(P.u.uFace, f); tri(); await frame(); }
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, milky); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); gl.deleteTexture(mapT); gl.deleteProgram(P.p); }
const GS = 512, gal = tex(gl.TEXTURE_2D_ARRAY, { TEXTURE_MIN_FILTER: 'LINEAR_MIPMAP_LINEAR', TEXTURE_MAG_FILTER: 'LINEAR', TEXTURE_WRAP_S: 'CLAMP_TO_EDGE', TEXTURE_WRAP_T: 'CLAMP_TO_EDGE' });
gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, gl.RGBA8, GS, GS, 32);
{ const P = program(GLSL.quadVS, GLSL.galaxyFS); gl.useProgram(P.p); gl.viewport(0, 0, GS, GS); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  for (let i = 0; i < 32; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gal, 0, i); gl.uniform1i(P.u.uId, i); tri();
    if (i % 4 === 3) { msg.textContent = `Painting galaxies, ${i + 1} of 32`; await frame(); gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, GS, GS); } }
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, gal); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.deleteProgram(P.p); }

// Small nebula, painted once
const nebT = tex(gl.TEXTURE_2D, { TEXTURE_MIN_FILTER: 'LINEAR_MIPMAP_LINEAR', TEXTURE_MAG_FILTER: 'LINEAR', TEXTURE_WRAP_S: 'CLAMP_TO_EDGE', TEXTURE_WRAP_T: 'CLAMP_TO_EDGE' });
gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RGBA8, 1024, 1024);
{ const P = program(GLSL.quadVS, GLSL.nebulaFS); gl.useProgram(P.p); gl.viewport(0, 0, 1024, 1024); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, nebT, 0); tri();
  gl.bindTexture(gl.TEXTURE_2D, nebT); gl.generateMipmap(gl.TEXTURE_2D); gl.deleteProgram(P.p); }
const stars = bytes(SKY.stars), NC = stars.length / 6; SKY.stars = SKY.milky = null;
const starVAO = gl.createVertexArray(); gl.bindVertexArray(starVAO); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, stars, gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.UNSIGNED_SHORT, true, 6, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, true, 6, 4);

msg.textContent = 'Bending light…'; await frame();
const scene = program(GLSL.quadVS, GLSL.sceneFS), star = program(GLSL.starVS, GLSL.starFS), down = program(GLSL.quadVS, GLSL.downFS), shrink = program(GLSL.quadVS, GLSL.shrinkFS), grow = program(GLSL.quadVS, GLSL.growFS), fin = program(GLSL.quadVS, GLSL.finalFS);
const lutT = dataTex(Phys.N, Phys.M, gl.R32F), escT = dataTex(Phys.N, 1, gl.R32F), invT = dataTex(Phys.INV, 1, gl.RG32F), trailT = dataTex(128, 10, gl.R32F), trail = new Float32Array(1280);

/* ---------- settings ---------- */
// Four scenes, all at true scale: every length is counted in the hole's own horizon radii.
// m: mass in Suns, home: opening camera distance, T: disk heat in 1000 K, d: description
// things: what can orbit here. n: name, k: how it is painted, km: real radius, c: path colour, T: star heat in 1000 K,
//         at: [distance in radii, tilt, node, place on the orbit] if it is there when the scene opens
// wild: ranges for random orbiters. w: weight, km: [smallest, largest] real radius
const SUN = 695700, AU = 1.495979e8;
const HOLES = [
  { n: 'Gaia BH27', s: '8.9 Suns', m: 8.9, home: 34, T: 11, w: '53 km across', what: 'The nearest known black hole, about 420 light years away in the constellation Hercules, reported in December 2026. Its partner, a dead star called a white dwarf, goes round it once every 16 years.', d: 'It is about as wide as a city, so its company is comets, asteroids and small moons.',
    things: [
      { n: 'Halley’s Comet', k: 8, km: 5.5, c: [.6, .82, 1] }, { n: 'Deimos', k: 7, km: 6.2, c: [.80, .68, .56] }, { n: 'Asteroid Eros', k: 7, km: 8.4, c: [.88, .64, .44] },
      { n: 'Phobos', k: 7, km: 11.1, c: [.78, .62, .52] }, { n: 'Neutron star', k: 4, km: 12, T: 30, c: [.65, .78, 1], at: [7, .2, .4, 4.7] },
      { n: 'Asteroid Ida', k: 7, km: 15.7, c: [.80, .74, .62], at: [14, .06, 1.8, 5.6] }, { n: 'Saturn’s moon Phoebe', k: 7, km: 106.5, c: [.62, .60, .60] }],
    wild: [{ n: 'Asteroid', k: 7, w: 42, km: [3, 45] }, { n: 'Comet', k: 8, w: 24, km: [2, 20] }, { n: 'Small moon', k: 7, w: 18, km: [50, 130] }, { n: 'Neutron star', k: 4, w: 16, km: [11, 13], T: [18, 40], c: [.65, .78, 1] }] },
  { n: 'Omega Centauri', short: 'Omega Cen', s: '45,000 Suns', m: 4.5e4, home: 30, T: 7.5, w: '266,000 km across', what: 'A likely black hole at the heart of Omega Centauri, the biggest star cluster in our galaxy, about 17,700 light years away. Fast-moving stars point to it, but it is not confirmed yet. Holes of this middle size are rare finds.', d: 'It is about 21 Earths wide, so its company is planets and the smallest stars.',
    things: [
      { n: 'Mars', k: 9, km: 3390, c: [1, .55, .36] }, { n: 'White dwarf Sirius B', k: 4, km: 5840, T: 25, c: [.72, .84, 1] },
      { n: 'Earth', k: 0, km: 6371, c: [.35, .62, 1] }, { n: 'Neptune', k: 6, km: 24622, c: [.28, .48, 1] }, { n: 'Uranus', k: 6, km: 25362, c: [.55, .88, .92] },
      { n: 'Saturn', k: 1, km: 58232, c: [.95, .80, .55], at: [6.8, .15, .4, 4.6] }, { n: 'Jupiter', k: 10, km: 69911, c: [.92, .72, .52], at: [13, .1, 1.8, 5.6] }, { n: 'Red dwarf Proxima', k: 4, km: 107280, T: 3, c: [1, .5, .3] }, { n: 'Barnard’s Star', k: 4, km: 130100, T: 3.2, c: [1, .52, .32] }],
    wild: [{ n: 'Rocky world', k: 2, w: 5, km: [4000, 9000] }, { n: 'Ocean world', k: 0, w: 9, km: [7000, 15000] }, { n: 'Lava world', k: 3, w: 9, km: [6000, 13000] }, { n: 'Ice giant', k: 6, w: 15, km: [16000, 30000] },
      { n: 'Ringed giant', k: 1, w: 20, km: [40000, 75000] }, { n: 'Gas giant', k: 10, w: 18, km: [45000, 1e5] }, { n: 'White dwarf', k: 4, w: 6, km: [5000, 12000], T: [9, 25], c: [.8, .88, 1] }, { n: 'Red dwarf', k: 4, w: 22, km: [7e4, 2.2e5], T: [2.6, 3.4], c: [1, .5, .3] }] },
  { n: 'Sagittarius A*', s: '4.3 million Suns', m: 4.3e6, home: 34, T: 5, w: '25 million km across', what: 'The black hole at the centre of our own galaxy, about 27,000 light years away. Astronomers have watched stars race around it.', d: 'It sits at the centre of our galaxy and is 18 Suns wide, so its company is stars.',
    things: [
      { n: 'Sun', k: 4, km: SUN, T: 5.8, c: [1, .95, .8], at: [6.5, .15, .4, 4.6] }, { n: 'Sirius', k: 4, km: 1.713 * SUN, T: 9.9, c: [.8, .88, 1] }, { n: 'Spica', k: 4, km: 7.47 * SUN, T: 25, c: [.62, .75, 1] },
      { n: 'Pollux', k: 4, km: 9.06 * SUN, T: 4.6, c: [1, .78, .52] }, { n: 'Arcturus', k: 4, km: 25.4 * SUN, T: 4.3, c: [1, .72, .45], at: [15, .06, 1.8, 5.6] }, { n: 'Aldebaran', k: 4, km: 45.1 * SUN, T: 3.9, c: [1, .62, .36] },
      { n: 'Rigel', k: 4, km: 74.1 * SUN, T: 12.1, c: [.7, .82, 1] }],
    wild: [{ n: 'Red dwarf', k: 4, w: 12, km: [2e5, 4e5], T: [2.7, 3.6], c: [1, .5, .3] }, { n: 'Yellow star', k: 4, w: 20, km: [6e5, 1.1e6], T: [5, 6.2], c: [1, .93, .75] }, { n: 'Blue star', k: 4, w: 24, km: [2e6, 9e6], T: [12, 28], c: [.62, .76, 1] },
      { n: 'Orange giant', k: 4, w: 28, km: [7e6, 3.6e7], T: [3.7, 4.7], c: [1, .68, .4] }, { n: 'Blue supergiant', k: 4, w: 16, km: [3e7, 5.5e7], T: [10, 22], c: [.68, .8, 1] }] },
  { n: 'M87*', s: '6.5 billion Suns', m: 6.5e9, home: 22, T: 3.4, w: '257 AU across', what: 'The giant at the centre of the galaxy M87, about 55 million light years away. In 2019 it became the first black hole ever pictured.', d: 'It is four times as wide as Neptune’s orbit, so even the largest stars are specks beside it and whole planetary systems can go round it.',
    things: [
      { n: 'Betelgeuse', k: 4, km: 764 * SUN, T: 3.6, c: [1, .55, .32] }, { n: 'VY Canis Majoris', k: 4, km: 1420 * SUN, T: 3.4, c: [1, .45, .26] },
      { n: 'Whole solar system', k: 11, km: 30.07 * AU, c: [.62, .80, 1], at: [6.6, .1, .4, 4.5] }, { n: 'HL Tauri’s disk', k: 12, km: 100 * AU, c: [1, .66, .40], at: [11, .06, 1.8, 5.7] },
      { n: 'Fomalhaut’s dust ring', k: 13, km: 143 * AU, c: [.78, .86, 1] }],
    wild: [{ n: 'Red supergiant', k: 4, w: 30, km: [4e8, 1.05e9], T: [3.2, 3.9], c: [1, .5, .3] }, { n: 'Planetary system', k: 11, w: 22, km: [3e9, 9e9], c: [.62, .80, 1] }, { n: 'Planet-forming disk', k: 12, w: 26, km: [8e9, 2.4e10], c: [1, .66, .4] }, { n: 'Dust ring', k: 13, w: 22, km: [9e9, 2.6e10], c: [.78, .86, 1] }] }];
// Short notes shown when someone points at a thing. Named things first, then the invented ones "Add a random orbiter" makes.
const INFO = {
  'Halley’s Comet': 'A lump of ice, dust and rock that swings past the Sun about every 76 years. It was last here in 1986.',
  'Deimos': 'The smaller of the two moons of Mars. It goes round Mars about every 30 hours.',
  'Asteroid Eros': 'A long, peanut-shaped asteroid that passes near Earth’s orbit. In 2001 it was the first asteroid a spacecraft landed on.',
  'Phobos': 'The larger of the two moons of Mars. It flies so low that it circles Mars about three times a day.',
  'Neutron star': 'The crushed core left when a giant star explodes. It packs more mass than the Sun into a ball the size of a city.',
  'Asteroid Ida': 'A rock from the belt between Mars and Jupiter. It was the first asteroid found to have a moon of its own.',
  'Saturn’s moon Phoebe': 'A dark outer moon of Saturn that orbits backwards. It was probably captured long ago.',
  'Mars': 'The fourth planet from the Sun. Rusty dust makes it red, and its white caps are ice.',
  'White dwarf Sirius B': 'The faint partner of Sirius: the leftover core of a dead star, with about the Sun’s mass in a ball smaller than Earth.',
  'Earth': 'Our home planet. This hole is about 21 times as wide.',
  'Neptune': 'The farthest planet from the Sun, an icy giant nearly four times as wide as Earth.',
  'Uranus': 'An icy giant four times as wide as Earth. It goes round the Sun tipped on its side.',
  'Saturn': 'A gas giant nine times as wide as Earth. Its rings are mostly chunks of water ice.',
  'Jupiter': 'The largest planet in the solar system, eleven times as wide as Earth. Its red spot is a storm bigger than our planet.',
  'Barnard’s Star': 'A small, cool red star six light years away. It drifts across our sky faster than any other star.',
  'Red dwarf Proxima': 'The nearest star to the Sun, 4.2 light years away. It is small, cool and dim.',
  'Sun': 'Our own star. More than a hundred Earths would fit side by side across it.',
  'Sirius': 'The brightest star in the night sky, 8.6 light years away and about twice as heavy as the Sun.',
  'Spica': 'The brightest star in Virgo. It is really two hot blue stars circling each other closely, and this is the larger one.',
  'Pollux': 'The brightest star in Gemini, and the nearest giant star to the Sun, about 34 light years away.',
  'Arcturus': 'An orange giant 37 light years away. It is an ageing star that has swollen to 25 times the Sun’s width.',
  'Aldebaran': 'The orange giant that marks the eye of Taurus, the bull, about 65 light years away.',
  'Rigel': 'The blue supergiant that marks Orion’s foot, more than 800 light years away.',
  'Betelgeuse': 'The red supergiant on Orion’s shoulder. It is near the end of its life and will one day explode.',
  'VY Canis Majoris': 'One of the largest stars known. In the Sun’s place, it would reach past the orbit of Jupiter.',
  'Whole solar system': 'The Sun and all its planets, out to Neptune. The four rings are the orbits of Jupiter, Saturn, Uranus and Neptune.',
  'HL Tauri’s disk': 'Dust and gas around a very young star about 450 light years away. New planets may be clearing the dark gaps.',
  'Fomalhaut’s dust ring': 'A wide belt of icy dust around the star Fomalhaut, 25 light years away. It is like a larger version of our Kuiper belt.',
  'Asteroid': 'An invented asteroid: a lump of rock left over from when planets formed.',
  'Comet': 'An invented comet: a ball of ice and dust. As it warms, gas streams off and glows around it.',
  'Small moon': 'An invented moon, too small for its gravity to pull it into a ball.',
  'Rocky world': 'An invented planet of bare rock and craters, like Mercury or our Moon.',
  'Ocean world': 'An invented planet with seas, land and clouds, a little like Earth.',
  'Lava world': 'An invented planet so hot that its rock is partly molten.',
  'Ice giant': 'An invented planet like Uranus or Neptune, with a deep, cold atmosphere.',
  'Ringed giant': 'An invented gas giant with bright rings, like Saturn.',
  'Gas giant': 'An invented planet made mostly of hydrogen and helium, like Jupiter.',
  'White dwarf': 'An invented white dwarf: the hot core left when a star like the Sun dies. It is about as wide as Earth.',
  'Red dwarf': 'An invented red dwarf. These small, cool stars are the most common kind.',
  'Yellow star': 'An invented star much like the Sun.',
  'Blue star': 'An invented star that is hotter, heavier and far brighter than the Sun, so it will burn out sooner.',
  'Orange giant': 'An invented ageing star that has swollen and cooled as its fuel ran low.',
  'Blue supergiant': 'An invented supergiant: a huge, very hot star that will not live long.',
  'Red supergiant': 'An invented supergiant: a bloated, cool star near the end of its life, among the widest there are.',
  'Planetary system': 'An invented star with planets. The rings are their orbits.',
  'Planet-forming disk': 'An invented young star. New planets may be sweeping the dark gaps clear.',
  'Dust ring': 'An invented star with a belt of dust, made as icy bodies crash together.' };
// The solar system overlay, its size key, and the scene itself
const SKYINFO = {
  'Manhattan’s length': 'Manhattan is about 21.6 km (13.4 miles) from end to end. This circle is that wide.',
  'New York to Boston': 'About 306 km (190 miles) in a straight line. This circle is that wide.',
  'Dwarf planet Ceres': 'The largest thing in the asteroid belt, 940 km wide.',
  'The Moon': 'Our Moon, 3,470 km wide.', 'Earth': 'Our home planet, 12,700 km wide.', 'Jupiter': 'The largest planet in the solar system, eleven times as wide as Earth.', 'The Sun': 'Our own star, 1.39 million km wide.',
  'Moon’s orbit round Earth': 'How far the Moon is from Earth, as if Earth were at the centre of the hole.',
  'Mercury': 'The smallest planet and the closest to the Sun.', 'Venus': 'The hottest planet, wrapped in thick clouds.', 'Mars': 'The red planet, about half as wide as Earth.', 'Saturn': 'The gas giant with the bright rings.', 'Uranus': 'An icy giant that goes round the Sun tipped on its side.', 'Neptune': 'The farthest planet from the Sun.',
  'Kuiper belt’s edge': 'The outer edge of the main belt of icy worlds beyond Neptune, which includes Pluto.',
  'Voyager 1’s distance, 173 AU': 'How far the most distant spacecraft has travelled from the Sun since its launch in 1977.',
  disk: 'Gas spiralling towards the hole, heated until it glows. The arch over the top is the far side, seen because the hole bends its light. The brighter side is moving towards you.',
  neb: 'A cloud of gas and dust, invented for this sky. The hole bends its light, so you can often see it twice.' };
const hole = () => HOLES[set.mass], rs = () => 2.95325 * hole().m, homeR = () => hole().home * Math.min(1.5, Math.max(1, 2.5 - innerWidth / innerHeight)); // rs: horizon radius in km
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEF = { fov: 55, speed: .4, lens: true, objs: true, paths: false, dop: true, drift: !calm, star: 1, milky: 1, gal: 1, neb: 1, void: 1, sol: false, names: true, fast: false, exp: 0, disk: false, dout: 12, dtemp: 5, dbri: 1, mass: 2, q: 'auto' };
const set = { ...DEF }; try { const v4 = localStorage.getItem('bhv4'), v3 = v4 || localStorage.getItem('bhv3'), v2 = v3 || localStorage.getItem('bhv2'), old = JSON.parse(v2 || localStorage.getItem('bhv1') || '{}');
  if (!v3) for (const k of ['paths', 'speed']) delete old[k]; // calmer starting values
  if (!v4 && old.void >= 0 && old.void !== 1) old.void = Math.min(2, old.void / 2); // empty space at 100% is now twice as bright; a level someone picked keeps its look
  if (!v2) for (const k of ['fov', 'star', 'milky', 'gal', 'mass', 'dtemp']) delete old[k]; // these scales changed
  for (const k in DEF) if (typeof old[k] === typeof DEF[k] && old[k] === old[k]) set[k] = old[k]; if (!HOLES[set.mass]) set.mass = 2; } catch {}
const save = () => { try { localStorage.setItem('bhv4', JSON.stringify(set)); } catch {} };
let playing = true, dirty = 3;

/* ---------- vectors and camera ---------- */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
const rot = (v, n, t) => { const c = Math.cos(t), s = Math.sin(t), x = cross(n, v), d = dot(n, v) * (1 - c); return [0, 1, 2].map(i => v[i] * c + x[i] * s + n[i] * d); };
const dir = (lon, lat) => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
const RMIN = 1.05, RMAX = 600;
const cam = { x: [0, 0, 1], up: [0, 1, 0], r: homeR(), tr: homeR(), fov: set.fov, yaw: 0, pitch: 0, vx: 0, vy: 0, fly: null, follow: null, fd: 6, fa: .35, fe: .2, tfd: 6, ov: 1 };
function look(lon, lat) { const x = dir(lon, lat); return { x, up: norm(add([0, 1, 0], x, -x[1])) }; }
Object.assign(cam, look(.15, .2));
const turn = (n, t) => { cam.x = norm(rot(cam.x, n, t)); cam.up = rot(cam.up, n, t); cam.up = norm(add(cam.up, cam.x, -dot(cam.up, cam.x))); };
const orbit = (dx, dy) => { if (cam.follow) { cam.fa -= dx; cam.fe = Math.max(-1.35, Math.min(1.35, cam.fe + dy)); return; } turn(cam.up, -dx); turn(norm(cross(cam.up, cam.x)), -dy); };
function flyTo(v, r, fov) { unfollow(); cam.fly = { t: 0, x0: cam.x, u0: cam.up, x1: v.x, u1: v.up, y: cam.yaw, p: cam.pitch }; cam.tr = r; cam.vx = cam.vy = 0; if (fov) { set.fov = fov; } }
// Sky frame: tilt the Milky Way across the orbital plane
const sky = (() => { const z = norm([.42, .80, -.43]), x = norm(add(norm([-.25, .05, -1]), z, -dot(norm([-.25, .05, -1]), z))), y = cross(z, x); return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; })();

// Nebula: up and to the right of the hole in the opening view
const nebDir = (() => { const v = look(.15, .2), f = v.x.map(q => -q), r = norm(cross(v.up, v.x)); return norm(add(add(f, r, .15), v.up, .22)); })();
const nebM = (() => { const x = norm(cross([0, 1, 0], nebDir)), y = cross(nebDir, x); return [...x, ...y, ...nebDir]; })();

/* ---------- things in orbit ---------- */
const wide = km => { const d = km * 2, f = v => (+v.toPrecision(3)).toLocaleString('en'); return d >= 1e9 ? f(d / 1e9) + ' billion km' : d >= 1e6 ? f(d / 1e6) + ' million km' : f(d) + ' km'; };
const vis = () => set.objs ? objs : []; // what is drawn; the switch in the bottom bar hides them without removing them
let objs = [], simT = 0, spin = 0, uid = 1; const MAXO = 10;
const span = o => o.size * (o.k === 1 ? 2.25 : 1); // half-width in hole radii, rings included
const nearest = size => Math.max(3.5, size * 2.4 + 3); // closest launch that is steady and clears the hole
function launch(thing, r, incl, node, psi = 0, look = {}) {
  const o = { ...thing, r, psi: 0 };
  const N = rot([0, 1, 0], norm([Math.cos(node), 0, Math.sin(node)]), incl);
  o.N = N; o.U = norm(add([Math.sin(psi), 0, Math.cos(psi)], N, -dot([Math.sin(psi), 0, Math.cos(psi)], N))); o.V = cross(N, o.U);
  Object.assign(o, { id: uid++, seed: uid * 3.7 % 40, hue: 0 }, look); o.size = o.km / rs();
  let n = 1; o.name = o.n; while (objs.some(q => q.name === o.name)) o.name = o.n + ' ' + ++n;
  objs.push(o); dirty = 3; return o;
}
function seedScene() { objs = []; for (const t of hole().things) if (t.at) launch(t, ...t.at); }
seedScene();
const posOf = o => { const c = Math.cos(o.psi), s = Math.sin(o.psi); return [0, 1, 2].map(i => o.r * (o.U[i] * c + o.V[i] * s)); };
function velOf(o) { const c = Math.cos(o.psi), s = Math.sin(o.psi), v = Phys.vCirc(o.r); return [0, 1, 2].map(i => v * (o.V[i] * c - o.U[i] * s)); }
let tt; const toast = t => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 3200); };
function advance(dt) { // dt in the time light takes to cross one horizon radius
  spin += dt; simT += dt;
  for (const o of objs) o.psi += Math.sqrt(.5 / o.r ** 3) * dt;
}

/* ---------- targets ---------- */
const GLOW = 6, SPREAD = [.9, .78, .72, .7, .7]; // glow sizes, and how much each wider one adds to the next
let W = 0, HH = 0, scale = 1, rt = {};
function target(w, h) { const t = tex(gl.TEXTURE_2D, { TEXTURE_MIN_FILTER: 'LINEAR', TEXTURE_MAG_FILTER: 'LINEAR', TEXTURE_WRAP_S: 'CLAMP_TO_EDGE', TEXTURE_WRAP_T: 'CLAMP_TO_EDGE' });
  gl.texStorage2D(gl.TEXTURE_2D, 1, hdr ? gl.RGBA16F : gl.RGBA8, w, h); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; }
function resize() {
  const cap = set.q === 'high' ? 3 : set.q === 'low' ? 1.25 : 2, dpr = Math.min(devicePixelRatio || 1, cap), w = Math.max(2, Math.round(cv.clientWidth * dpr)), h = Math.max(2, Math.round(cv.clientHeight * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const sw = Math.max(8, Math.round(w * scale)), sh = Math.max(8, Math.round(h * scale)); if (sw === W && sh === HH) return; W = sw; HH = sh; dirty = 3;
  for (const k in rt) { gl.deleteTexture(rt[k].t); gl.deleteFramebuffer(rt[k].f); }
  rt = { a: target(W, HH) }; for (let i = 0; i < GLOW; i++) rt['b' + i] = target(Math.max(4, Math.ceil(W / (4 << i))), Math.max(4, Math.ceil(HH / (4 << i))));
}

/* ---------- draw ---------- */
let lastR = 0, lastM = -1, ac = 1, shiftY = 0, shiftX = 0;
const fo = Array.from({ length: 5 }, () => new Float32Array(40));
// Riding along with an orbiter: the camera hangs fd half-widths from it and turns round it, not round the hole
function ride() {
  const o = objs.find(q => q.id === cam.follow); if (!o) { cam.follow = null; return null; }
  const p = posOf(o), er = norm(p), et = cross(o.N, er), ce = Math.cos(cam.fe), d = [0, 1, 2].map(i => ce * (Math.cos(cam.fa) * er[i] + Math.sin(cam.fa) * et[i]) + Math.sin(cam.fe) * o.N[i]);
  let C = add(p, d, span(o) * cam.fd); const l = Math.hypot(...C), q = Math.min(RMAX, Math.max(1.3, l)); C = C.map(v => v * q / l);
  cam.x = norm(C); if (Math.abs(q / cam.r - 1) > 1e-6) cam.r = q; cam.tr = cam.r;
  const to = add(p, C, -1), F = norm(add(norm(to), cam.x, -.22)), R = norm(cross(F, o.N)); cam.up = norm(add(o.N, cam.x, -dot(o.N, cam.x)));
  return { F, R, U: cross(R, F) };
}
function unfollow() { if (!cam.follow) return; const v = ride(); cam.follow = null; list(); if (!v) return; // keep looking the same way, then ease back to the hole
  const R0 = norm(cross(cam.up, cam.x)); cam.yaw = Math.atan2(-dot(v.F, R0), -dot(v.F, cam.x)); cam.pitch = Math.asin(Math.max(-1, Math.min(1, dot(v.F, cam.up)))); cam.vx = cam.vy = 0; cam.ov = 0; flyKeep(); }
function draw() {
  const seat = cam.follow ? ride() : null;
  const m = set.lens ? 1 : 0;
  if (Math.abs(cam.r / lastR - 1) > 5e-5 || m !== lastM) {
    ac = Phys.trace(cam.r, m); lastR = cam.r; lastM = m;
    const up = (t, w, h, f, d) => { gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, f, gl.FLOAT, d); };
    up(lutT, Phys.N, Phys.M, gl.RED, Phys.lut); up(escT, Phys.N, 1, gl.RED, Phys.esc); up(invT, Phys.INV, 1, gl.RG, Phys.inv);
  }
  let Fw = cam.x.map(v => -v), R = norm(cross(cam.up, cam.x)), U = cam.up; if (seat) { Fw = seat.F; R = seat.R; U = seat.U; }
  // close in, the shadow fills the view, so tilt up to keep its edge in the frame
  const half = cam.fov * Math.PI / 360, over = seat ? 0 : cam.ov * Math.max(0, ac - half * .9), pitch = cam.pitch + over + Math.min(1, over / half) * half * 1.1;
  if (cam.yaw || pitch) { Fw = rot(Fw, U, cam.yaw); R = rot(R, U, cam.yaw); Fw = rot(Fw, R, pitch); U = rot(U, R, pitch); }
  const tn = Math.tan(cam.fov * Math.PI / 360), mn = Math.min(W, HH), tx = tn * W / mn, ty = tn * HH / mn, pix = 2 * tn / mn;
  gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, rt.a.f); gl.viewport(0, 0, W, HH);
  const common = u => { gl.uniform3fv(u.uX, cam.x); gl.uniform3fv(u.uF, Fw); gl.uniform3fv(u.uR, R); gl.uniform3fv(u.uU, U); gl.uniform2f(u.uTan, tx, ty); gl.uniform2f(u.uShift, shiftX, shiftY); gl.uniformMatrix3fv(u.uSky, false, sky); };
  let u = scene.u; gl.useProgram(scene.p); common(u);
  gl.uniform1f(u.uPix, pix); gl.uniform1f(u.uRc, cam.r); gl.uniform1f(u.uAc, ac); gl.uniform1f(u.uMass, m); gl.uniform1f(u.uTime, simT); gl.uniform1f(u.uSpin, spin); gl.uniform1f(u.uVoid, set.void); gl.uniform1f(u.uGain, 1);
  gl.uniform4f(u.uAmt, set.star, set.milky, set.gal, set.neb); gl.uniformMatrix3fv(u.uNebM, false, nebM); bind(5, gl.TEXTURE_2D, nebT, u.uNeb); gl.uniform1f(u.uDop, set.dop && m ? 1 : 0); gl.uniform1i(u.uN, vis().length); gl.uniform1f(u.uPaths, set.paths ? .26 : 0);
  gl.uniform4f(u.uDisk, set.disk ? 1 : 0, set.dout, set.dtemp, set.dbri);
  let light = [.5, .55, .67, 0];
  vis().forEach((o, i) => { const p = posOf(o); if (o.k === 4 && !light[3]) light = [...p, 1];
    fo[0].set([...p, o.size], i * 4); fo[1].set([...velOf(o), o.k], i * 4); fo[2].set([...o.N, o.hue], i * 4); fo[3].set([...o.U, o.psi % (2 * Math.PI)], i * 4); fo[4].set(o.k === 4 ? [o.T, 0, 0, o.seed] : [...o.c, o.seed], i * 4);
    trail.fill(o.r, i * 128, i * 128 + 128); });
  if (vis().length) { gl.uniform4fv(u.uOp, fo[0]); gl.uniform4fv(u.uOv, fo[1]); gl.uniform4fv(u.uOn, fo[2]); gl.uniform4fv(u.uOu, fo[3]); gl.uniform4fv(u.uOs, fo[4]);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, trailT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 128, 10, gl.RED, gl.FLOAT, trail); }
  gl.uniform4fv(u.uLight, light);
  bind(0, gl.TEXTURE_2D, lutT, u.uLut); bind(1, gl.TEXTURE_2D, escT, u.uEsc); bind(2, gl.TEXTURE_2D, trailT, u.uTrail); bind(3, gl.TEXTURE_CUBE_MAP, milky, u.uMilky); bind(4, gl.TEXTURE_2D_ARRAY, gal, u.uGal); tri();
  if (set.star > 0) { // starlight adds up, except where something stands in front (alpha = coverage)
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE_MINUS_DST_ALPHA, gl.ONE, gl.ZERO, gl.ONE); u = star.u; gl.useProgram(star.p); common(u);
    gl.uniform1f(u.uPx, Math.max(1, .8 * W / cv.clientWidth)); gl.uniform1f(u.uFlux, set.star ** 1.6 * Math.pow(55 / cam.fov, 1.25)); gl.uniform1f(u.uG, set.dop && m ? 1 / Math.sqrt(1 - 1 / cam.r) : 1);
    bind(0, gl.TEXTURE_2D, invT, u.uInv); gl.bindVertexArray(starVAO); const n = NC;
    gl.uniform1f(u.uImg, 0); gl.drawArrays(gl.POINTS, 0, n); if (m) { gl.uniform1f(u.uImg, 1); gl.drawArrays(gl.POINTS, 0, n); } gl.disable(gl.BLEND);
  }
  const pass = (P, from, to) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h); bind(0, gl.TEXTURE_2D, from.t, P.u.uT); tri(); };
  gl.useProgram(down.p); gl.uniform2f(down.u.uTx, 1 / W, 1 / HH); pass(down, rt.a, rt.b0);
  gl.useProgram(shrink.p); for (let i = 1; i < GLOW; i++) pass(shrink, rt['b' + (i - 1)], rt['b' + i]);
  gl.useProgram(grow.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = GLOW - 1; i > 0; i--) { gl.uniform1f(grow.u.uK, SPREAD[i - 1]); pass(grow, rt['b' + i], rt['b' + (i - 1)]); } gl.disable(gl.BLEND);
  gl.useProgram(fin.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); bind(0, gl.TEXTURE_2D, rt.a.t, fin.u.uT); bind(1, gl.TEXTURE_2D, rt.b0.t, fin.u.uB);
  gl.uniform1f(fin.u.uExp, 1.15 * 2 ** set.exp); tri();
  overlay(Fw, R, U, tx, ty); if (hover) showTip();
}

/* ---------- solar system overlay: real sizes and orbits, measured against the hole's real size ---------- */
// name, km, then for orbits: period in days, mean longitude at J2000 in degrees, dot colour. Entries without a period below 1e9 km are plain sizes, shown in a key beside the view, never round the hole.
const SOLAR = [
  ['Manhattan’s length', 10.8], ['New York to Boston', 153], ['Dwarf planet Ceres', 470], ['The Moon', 1737], ['Earth', 6371], ['Jupiter', 69911], ['Moon’s orbit round Earth', 384400, 27.32, 218.3, '#d8d5cf'], ['The Sun', 695700],
  ['Mercury', 5.79e7, 87.97, 252.3, '#c9b8a6'], ['Venus', 1.082e8, 224.7, 182, '#f3dfa8'], ['Earth', 1.496e8, 365.26, 100.5, '#7db4ff'], ['Mars', 2.279e8, 686.98, 355.4, '#ff8a5c'],
  ['Jupiter', 7.785e8, 4332.6, 34.4, '#e9bd8f'], ['Saturn', 1.432e9, 10759, 49.9, '#f0d79a'], ['Uranus', 2.867e9, 30689, 313.2, '#a5ecec'], ['Neptune', 4.515e9, 60182, 304.9, '#7c9cff'],
  ['Kuiper belt’s edge', 7.48e9], ['Voyager 1’s distance, 173 AU', 2.59e10]];
const orbitLike = s => s[2] || s[1] > 1e9, SIZES = SOLAR.filter(s => !orbitLike(s)), ORBITS = SOLAR.filter(orbitLike);
let days = Date.now() / 864e5 - 10957.5; // planets start about where they are today, counted from J2000
const pace = () => 10 ** set.speed * 9.851e-6 * hole().m / 86400; // days that pass at this hole per second of watching
const solarPace = () => set.fast ? 365.26 / 20 : pace();
const ov = $('ov'), oc = ov.getContext('2d'); let drawn = false, hits = [], view = null; // hits: what can be pointed at, in page pixels
function overlay(Fw, R, U, tx, ty) {
  const names = set.names && vis().length; hits = []; view = { Fw, R, U, tx, ty }; if (!set.sol && !vis().length && !drawn) return; const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(devicePixelRatio || 1, 2);
  if (ov.width !== Math.round(w * d) || ov.height !== Math.round(h * d)) { ov.width = Math.round(w * d); ov.height = Math.round(h * d); }
  oc.setTransform(d, 0, 0, d, 0, 0); oc.clearRect(0, 0, w, h); drawn = set.sol || names; if (!drawn && !vis().length) return;
  const eye = cam.x.map(v => v * cam.r), taken = [], top = topY;
  const project = p => { const v = add(p, eye, -1), z = dot(v, Fw); return z < cam.r * .02 ? null : [(dot(v, R) / z / tx + shiftX + 1) * w / 2, (1 - dot(v, U) / z / ty - shiftY) * h / 2]; };
  oc.font = '500 13px "Hanken Grotesk", system-ui, sans-serif'; oc.lineWidth = 1.3; oc.lineJoin = 'round';
  const labels = [];
  if (set.sol) { // size key, bottom left: how big familiar things would look at the hole's distance
    const px = w / 2 / tx / cam.r / rs(), cap = Math.min(w, h) * .105, on = SIZES.filter(S => S[1] * px > 1.2 && S[1] * px < cap); let y = h - botY, L = 0; const text = (t, x, y, ink) => { oc.lineWidth = 3; oc.strokeStyle = 'rgba(0,0,0,.85)'; oc.strokeText(t, x, y); oc.fillStyle = ink; oc.fillText(t, x, y); taken.push([x - 30, y, oc.measureText(t).width + 30]); };
    for (const S of on) L = Math.max(L, S[1] * px);
    for (const [name, km] of on) { const q = km * px, x = 16 + L, half = Math.max(9, q + 3); y -= half; oc.beginPath(); oc.arc(x, y, q, 0, 7); oc.fillStyle = 'rgba(255,223,154,.28)'; oc.fill(); oc.lineWidth = 1.3; oc.strokeStyle = '#ffdf9a'; oc.stroke(); hits.push({ id: 'z' + name, name, about: SKYINFO[name], x, y, r: q, w: 2 * L + 20 + oc.measureText(name).width }); text(name, 16 + 2 * L + 9, y + 4, '#ffdf9a'); y -= half; }
    if (on.length) text('True size, if it were beside the hole', 16, y - 6, '#ddd');
  }
  if (set.sol) for (const S of ORBITS) {
    const [name, km, period, lon, colour] = S, r = km / rs(); if (r > cam.r * 6) continue;
    const at = a => project([r * Math.sin(a), 0, r * Math.cos(a)]), // flat in the plane the orbiters share
      pts = []; for (let i = 0; i <= 180; i++) pts.push(at(i / 90 * Math.PI));
    const all = pts.every(Boolean), xs = pts.filter(Boolean).map(p => p[0]); if (all && Math.max(...xs) - Math.min(...xs) < 18) continue;
    if (!pts.some(p => p && p[0] > 0 && p[0] < w && p[1] > 0 && p[1] < h)) continue;
    const ink = colour || '#b9f5dc'; oc.strokeStyle = ink; oc.globalAlpha = .75; oc.setLineDash(period ? [] : [6, 5]); oc.lineWidth = period ? 1 : 1.3; oc.beginPath(); let pen = false;
    for (const p of pts) { if (!p || Math.abs(p[0]) > 2e4 || Math.abs(p[1]) > 2e4) { pen = false; continue; } pen ? oc.lineTo(p[0], p[1]) : oc.moveTo(p[0], p[1]); pen = true; } oc.stroke(); oc.setLineDash([]); oc.globalAlpha = 1;
    const dot_ = period && at((lon / 360 + days / period) % 1 * 2 * Math.PI), on = dot_ && dot_[0] > 0 && dot_[0] < w && dot_[1] > 0 && dot_[1] < h;
    hits.push({ id: 's' + name, name: on || !period || km < 1e6 ? name : name + '’s orbit', about: SKYINFO[name], stat: period ? `${dist(km)} out, one lap in ${period < 730 ? Math.round(period) + ' days' : Math.round(period / 365.26) + ' years'}` : `${dist(km)} out`, x: on ? dot_[0] : -99, y: on ? dot_[1] : -99, r: 4, line: pts });
    if (on) { oc.fillStyle = ink; oc.beginPath(); oc.arc(dot_[0], dot_[1], 4, 0, 7); oc.fill(); }
    labels.unshift([on || !period || km < 1e6 ? name : name + '’s orbit', ink, on ? [dot_] : pts]);
  }
  for (const o of vis()) { // where bent light really shows it
    const p = posOf(o), cs = dot(p, cam.x) / o.r, e = add(p, cam.x, -cs * o.r), el = Math.hypot(...e); if (el < 1e-6) continue;
    const al = Phys.find(cam.r, ac, o.r, Math.acos(Math.max(-1, Math.min(1, cs)))); if (al === null) continue;
    const v = add(cam.x.map(q => -q * Math.cos(al)), e, Math.sin(al) / el), z = dot(v, Fw); if (z < .05) continue;
    const X = (dot(v, R) / z / tx + shiftX + 1) * w / 2, Y = (1 - dot(v, U) / z / ty - shiftY) * h / 2, big = span(o) / Math.hypot(...add(p, cam.x, -cam.r)) / tx * w / 2;
    if (X > -big && X < w + big && Y > -big && Y < h + big) hits.push({ id: 'o' + o.id, name: o.name, about: INFO[o.n], stat: stat(o), x: X, y: Y, r: big, body: true });
    if (!names) continue; const g = Math.max(3, big * .75), tw = oc.measureText(o.name).width; if (X < -big * .9 || X > w + big * .9 || Y < 0 || Y > h || big > w * .4) continue;
    const pts = [], add4 = (x, y) => pts.push([x, y], 0, 0, 0); add4(X + g, Y - g); add4(X - g - tw - 16, Y - g); add4(X + g, Y + g); add4(X - g - tw - 16, Y + g); add4(Math.min(w - tw - 17, X - tw / 2 - 8), Y - big - 12);
    labels.unshift([o.name, `rgb(${o.c.map(q => 130 + q * 125 | 0)})`, pts, 1]);
  }
  for (const [name, ink, pts, own] of labels) { // widest rings first, each in clear space
    const tw = oc.measureText(name).width; let done = false;
    for (let k = 0; k < (own ? 5 : 9) && !done; k++) for (let i = 0; i < pts.length && !done; i += 4) { const p = pts[own ? i : (i * 7 + 20) % pts.length]; if (!p) continue; const x = p[0] + 8, y = p[1] + 4 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 17;
      if (x < 8 || x + tw > w - 8 || y < top || y > h - botY + 8 || taken.some(t => x < t[0] + t[2] + 6 && t[0] < x + tw + 6 && Math.abs(y - t[1]) < 17)) continue;
      taken.push([x, y, tw]); oc.lineWidth = 3; oc.strokeStyle = 'rgba(0,0,0,.85)'; oc.strokeText(name, x, y); oc.fillStyle = ink; oc.fillText(name, x, y); done = true; } }
}

/* ---------- loop ---------- */
const lerp = (a, b, t) => a + (b - a) * t, ptr = new Map(); let shT = [0, 0];
function tick(dt) { // seconds; returns whether anything moved
  let mv = false; const k = 1 - Math.exp(-dt * 7);
  if (playing && set.sol) { days += dt * solarPace(); mv = true; }
  if (playing && (vis().length || set.disk)) { advance(dt * 10 ** set.speed); mv = true; }
  if (cam.fly) { const f = cam.fly; f.t = Math.min(1, f.t + dt / 1.6); const s = f.t * f.t * (3 - 2 * f.t); let x = add(f.x0.map(v => v * (1 - s)), f.x1, s); if (Math.hypot(...x) < .05) x = add(x, f.u0, .3);
    cam.x = norm(x); let up = add(f.u0.map(v => v * (1 - s)), f.u1, s); up = add(up, cam.x, -dot(up, cam.x)); if (Math.hypot(...up) > .02) cam.up = norm(up); cam.yaw = f.y * (1 - s); cam.pitch = f.p * (1 - s); if (f.t >= 1) cam.fly = null; mv = true; }
  if (Math.abs(cam.tr / cam.r - 1) > 1e-4) { cam.r = Math.exp(lerp(Math.log(cam.r - 1), Math.log(cam.tr - 1), k)) + 1; mv = true; }
  if (cam.follow && Math.abs(cam.tfd / cam.fd - 1) > 1e-4) { cam.fd = lerp(cam.fd, cam.tfd, k); mv = true; }
  if (!cam.follow && cam.ov < 1) { cam.ov = Math.min(1, cam.ov + dt / 1.6); mv = true; }
  if (Math.abs(cam.fov - set.fov) > .005) { cam.fov = lerp(cam.fov, set.fov, k); mv = true; }
  if (!ptr.size) { if (Math.hypot(cam.vx, cam.vy) > 1e-3) { orbit(cam.vx * dt, cam.vy * dt); const d = Math.exp(-dt * 3); cam.vx *= d; cam.vy *= d; mv = true; }
    else if (playing && set.drift && !cam.fly && !cam.follow) { orbit(-dt * .018 * Math.min(1, cam.fov / 40), 0); mv = true; } }
  if (Math.abs(shT[0] - shiftX) + Math.abs(shT[1] - shiftY) > 1e-3) { shiftX = lerp(shiftX, shT[0], k); shiftY = lerp(shiftY, shT[1], k); mv = true; }
  return mv;
}
let last = 0, slow = 0, fast = 0, hold = 0, rd = 0, stopped = false;
function loop(t) {
  if (stopped) return; requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; const dt = Math.min(.05, Math.max(0, raw));
  if (tick(dt)) dirty = Math.max(dirty, 1);
  if (dirty > 0) { resize(); draw(); dirty--;
    if (set.q === 'auto' && raw < .4) { if (raw > .026) slow++; else slow = Math.max(0, slow - .6); if (raw < .0175) fast++; else fast = Math.max(0, fast - 3);
      if (slow > 25 && scale > .5) { scale = Math.max(.5, scale * .84); slow = fast = 0; hold = hold * 2 + 600; } else if (fast > 400 + hold && scale < 1) { scale = Math.min(1, scale / .84); fast = 0; } } }
  if (t - rd > 200) { rd = t; readout(); }
}

/* ---------- readouts ---------- */
const dist = km => { const f = v => (+v.toPrecision(3)).toLocaleString('en'); return km > 9e12 ? f(km / 9.461e12) + ' light years' : km > 3e8 ? f(km / AU) + ' AU' : km >= 1e6 ? f(km / 1e6) + ' million km' : f(km) + ' km'; };
const fmtT = x => { const s = x * 9.8510e-6 * hole().m; return s < 1 ? (s * 1000).toPrecision(3) + ' ms' : s < 120 ? s.toPrecision(3) + ' s' : s < 7200 ? (s / 60).toPrecision(3) + ' min' : s < 172800 ? (s / 3600).toPrecision(3) + ' hours' : s < 6.3e7 ? (s / 86400).toPrecision(3) + ' days' : (s / 3.156e7).toPrecision(3) + ' years'; };
const lastTxt = {}; const put = (id, t) => { if (lastTxt[id] !== t) { lastTxt[id] = t; $(id).textContent = t; } };
function readout() {
  put('r0', `This hole is ${hole().w}`); put('r1', `${cam.r.toFixed(cam.r < 10 ? 2 : 1)} hole radii away (${dist(cam.r * rs())})`);
  put('r2', set.lens ? `Your clock runs at ${(100 * Math.sqrt(1 - 1 / cam.r)).toFixed(1)}% speed here` : 'Gravity is off: light travels straight');
  if (open === 'hole') { const f = d => d < 1 / 24 ? (d * 1440).toPrecision(2) + ' minutes' : d < 2 ? (d * 24).toPrecision(2) + ' hours' : d < 730 ? Math.round(d).toLocaleString('en') + ' days' : Math.round(d / 365.26).toLocaleString('en') + ' years';
    put('solt', set.fast ? 'Fast-forwarded: Earth laps in 20 seconds, and the others keep their true pace beside it.' : `Real speed, on the same clock as the orbiters: one second here is ${pace() < 1 / 1440 ? (pace() * 86400).toPrecision(2) + ' seconds' : f(pace())} at this hole, so Earth would take ${f(365.26 / pace() / 86400)} of watching to go round once.`); }
  for (const o of objs) { const e = document.querySelector(`#list [data-id="${o.id}"] small`); if (e) e.textContent = stat(o); }
  if (!sliding) syncDist();
}
const stat = o => { const v = Math.hypot(...velOf(o)); return `${wide(o.km)} wide, ${(v * 100).toFixed(0)}% of light speed`; };

/* ---------- interface ---------- */
let open = null; let topY = 130, botY = 104; const sheets = [...document.querySelectorAll('.sheet')];
function show(n) { open = open === n ? null : n; for (const s of sheets) s.hidden = s.id !== 'sh-' + open; for (const b of document.querySelectorAll('[data-sheet]')) b.setAttribute('aria-expanded', b.dataset.sheet === open); frameView(); }
function frameView() { dirty = 3; topY = $('read').getBoundingClientRect().bottom + 16; const s = open && !document.body.classList.contains('bare') && $('sh-' + open), wide = innerWidth >= 760; document.body.classList.toggle('side', !!s && wide); const dk = $('dock').getBoundingClientRect(); botY = dk.height ? innerHeight - dk.top + 18 : 24; document.documentElement.style.setProperty('--dock', botY - 10 + 'px'); if (!s) { shT = [0, 0]; return; } const r = s.getBoundingClientRect(); shT = wide ? [-(r.width + 16) / innerWidth, 0] : [0, (innerHeight - r.top) / innerHeight * .92]; }
document.querySelectorAll('[data-sheet]').forEach(b => b.onclick = () => show(b.dataset.sheet)); document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => show(open));
function play(v) { playing = v; $('playp').setAttribute('d', v ? 'M9 5v14M15 5v14' : 'M8 5l11 7-11 7z'); $('b-play').lastElementChild.textContent = v ? 'Pause' : 'Play'; $('b-play').setAttribute('aria-label', v ? 'Pause time' : 'Resume time'); dirty = 3; }
$('b-play').onclick = () => play(!playing);
const disk = v => { set.disk = v; $('s-disk').checked = v; save(); markQuick(); dirty = 3; };

const fill = e => e.style.setProperty('--f', (e.value - e.min) / (e.max - e.min) * 100 + '%'); let sliding = false;
const TXT = { fov: v => Math.round(v * 10) / 10 + '°', speed: v => fmtT(10 ** v) + ' each second', star: v => Math.round(v * 100) + '%', milky: v => Math.round(v * 100) + '%', gal: v => Math.round(v * 100) + '%', neb: v => Math.round(v * 100) + '%', void: v => Math.round(v * 100) + '%', exp: v => (v > 0 ? '+' : '') + (+v).toFixed(1), dout: v => v + ' radii', dtemp: v => (v * 1000).toLocaleString('en') + ' K', dbri: v => Math.round(v * 100) + '%' };
function sync() { for (const k in DEF) { const e = $('s-' + k); if (!e) continue; if (e.type === 'checkbox') e.checked = set[k]; else { e.value = set[k]; if (e.type === 'range') { fill(e); e.previousElementSibling.textContent = TXT[k](set[k]); } } } syncDist(); markQuick(); }
function markQuick() { for (const k of ['objs', 'sol', 'disk']) $('q-' + k).setAttribute('aria-checked', set[k]); }
for (const k of ['objs', 'sol', 'disk']) $('q-' + k).onclick = () => { set[k] = !set[k]; if (!set.objs) unfollow(); save(); sync(); readout(); dirty = 3; };
const showObjs = () => { if (!set.objs) { set.objs = true; save(); sync(); } };
const d2s = r => Math.log((r - 1) / (RMIN - 1)) / Math.log((RMAX - 1) / (RMIN - 1)), s2d = s => 1 + (RMIN - 1) * Math.pow((RMAX - 1) / (RMIN - 1), s);
function syncDist() { const e = $('s-dist'); e.value = d2s(cam.tr); fill(e); e.previousElementSibling.textContent = cam.tr.toFixed(cam.tr < 10 ? 2 : 1) + ' radii'; }
// The four holes. Each keeps its own orbiters while the page is open.
const kept = []; let shown = set.mass; // shown: the hole the current orbiters belong to
HOLES.forEach((h, i) => { const b = document.createElement('button'), m = document.createElement('small'); b.innerHTML = h.short ? '<span class="long"></span><span class="short"></span>' : '<span></span>'; b.firstChild.textContent = h.n; if (h.short) b.lastChild.textContent = h.short; m.textContent = h.s; b.append(m); b.onclick = () => pick(i); $('holes').append(b); });
function pick(i, now) {
  if (i === set.mass) return; kept[shown] = objs; set.mass = i; set.dtemp = hole().T; markHole();
  const swap = () => { shown = set.mass; objs = kept[shown]; if (!objs) seedScene(); cam.follow = cam.fly = null; cam.yaw = cam.pitch = 0; cam.r = cam.tr = homeR(); kind = Math.max(0, hole().things.findIndex(t => !t.at)); chips(); list(); form(); save(); sync(); readout(); frameView(); document.body.classList.remove('swap'); };
  clearTimeout(swapT); if (now || calm) swap(); else { document.body.classList.add('swap'); swapT = setTimeout(swap, 240); }
}
for (const k in DEF) { const e = $('s-' + k); if (e) e.addEventListener('input', () => { if (k === 'disk') return disk(e.checked); set[k] = e.type === 'checkbox' ? e.checked : k === 'q' ? e.value : +e.value; if (k === 'q') { scale = set.q === 'low' ? .8 : 1; slow = fast = hold = 0; } if (e.type === 'range') { fill(e); e.previousElementSibling.textContent = TXT[k](set[k]); } save(); markQuick(); readout(); dirty = 3; }); }
$('s-dist').addEventListener('input', e => { sliding = true; unfollow(); cam.fly = null; cam.tr = s2d(+e.target.value); syncDist(); }); for (const t of ['change', 'blur', 'pointerup']) $('s-dist').addEventListener(t, () => sliding = false);
let swapT; const markHole = () => { [...$('holes').children].forEach((b, i) => b.setAttribute('aria-pressed', i === set.mass)); $('holed').textContent = `${hole().what} It weighs as much as ${hole().s} and is ${hole().w}. ${hole().d}`; };
const VIEWS = [['Overview', () => flyTo(look(.15, .2), homeR(), 55)], ['Nebula behind', () => { const g = nebDir.map(v => -v); flyTo({ x: g, up: norm(add([0, 1, 0], g, -g[1])) }, 30, 55); }], ['Milky Way core behind', () => { const g = [sky[0], sky[3], sky[6]].map(v => -v); const up = norm(add([0, 1, 0], g, -g[1])); flyTo({ x: g, up }, 16, 55); }],
  ['Edge of the shadow', () => { flyTo({ x: cam.x, up: cam.up }, 6.5, 50); }], ['Light ring, 1.5 radii', () => flyTo({ x: cam.x, up: cam.up }, 1.5, 75)], ['Just above the horizon', () => flyTo({ x: cam.x, up: cam.up }, 1.06, 75)], ['Disk edge-on', () => { disk(true); flyTo(look(.4, .09), 26, 55); }]];
VIEWS.forEach(([n, f]) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { f(); save(); sync(); }; $('views').append(b); });
$('reset').onclick = () => { Object.assign(set, DEF, { mass: set.mass, dtemp: hole().T }); scale = 1; cam.r = Math.min(RMAX, cam.r); kept.length = 0; seedScene(); markHole(); kind = Math.max(0, hole().things.findIndex(t => !t.at)); chips(); flyTo(look(.15, .2), homeR(), 55); play(true); save(); sync(); list(); form(); };
$('full').onclick = async () => { try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); } catch { toast('Full screen is not available here.'); } };

function list() { const L = $('list'); L.textContent = ''; for (const o of objs) { const li = document.createElement('li'), i = document.createElement('i'), s = document.createElement('span'), sm = document.createElement('small'), a = document.createElement('button'), b = document.createElement('button');
    li.dataset.id = o.id; li.title = INFO[o.n] || ''; i.style.background = `rgb(${o.c.map(v => v * 255 | 0)})`; s.textContent = o.name; sm.textContent = stat(o); s.append(sm); a.textContent = 'Follow'; a.setAttribute('aria-pressed', cam.follow === o.id); a.setAttribute('aria-label', 'Follow ' + o.name); b.textContent = 'Remove'; b.setAttribute('aria-label', 'Remove ' + o.name);
    a.onclick = () => follow(o); b.onclick = () => { if (cam.follow === o.id) unfollow(); objs = objs.filter(q => q !== o); list(); form(); dirty = 3; }; li.append(i, s, a, b); L.append(li); }
  if (!objs.length) { const li = document.createElement('li'); li.textContent = 'Nothing is in orbit yet. Launch something below.'; L.append(li); } $('add').disabled = objs.length >= MAXO; $('rand').disabled = objs.length >= MAXO; $('add').textContent = objs.length >= MAXO ? 'Ten objects is the limit' : 'Launch'; }
function follow(o) { if (cam.follow === o.id) { unfollow(); return; }
  showObjs(); cam.follow = o.id; cam.fly = null; cam.yaw = cam.pitch = cam.vx = cam.vy = 0; cam.fa = .35; cam.fe = o.k > 10 ? .5 : .2; cam.fd = cam.tfd = o.k === 1 ? 4.2 : o.k > 10 ? 4.6 : 6; set.fov = 55; sync(); list(); dirty = 3; }
let kind = Math.max(0, hole().things.findIndex(t => !t.at));
function chips() { $('kinds').textContent = ''; hole().things.forEach((t, i) => { const b = document.createElement('button'); b.textContent = t.n; b.onclick = () => { kind = i; form(); }; $('kinds').append(b); }); }
function form() { const t = hole().things[kind]; [...$('kinds').children].forEach((b, i) => b.setAttribute('aria-pressed', i === kind)); $('o-r').min = nearest(t.km / rs()).toFixed(1); const r = +$('o-r').value, v = Phys.vCirc(r); for (const k of 'ri') fill($('o-' + k));
  $('v-r').textContent = `${r.toFixed(1)} radii, ${dist(r * rs())}`; $('v-i').textContent = $('o-i').value + '°';
  $('fate').textContent = `${INFO[t.n]} It is ${wide(t.km)} wide. Circles at ${(v * 100).toFixed(0)}% of light speed, one lap every ${fmtT(2 * Math.PI * Math.sqrt(2 * r ** 3))}.`; }
for (const k of 'ri') $('o-' + k).addEventListener('input', form);
$('add').onclick = () => { showObjs(); const o = launch(hole().things[kind], +$('o-r').value, $('o-i').value * Math.PI / 180, Math.random() * 6.28, Math.atan2(cam.x[0], cam.x[2]) + .7); if (!playing) play(true); toast(o.name + ' launched.'); list(); };

// A surprise, drawn from what is the right size for this hole
function randomOrbiter() {
  showObjs();
  const U = (a, b) => a + Math.random() * (b - a), W = hole().wild; let w = U(0, W.reduce((a, q) => a + q.w, 0)), t = W[0]; for (t of W) if ((w -= t.w) < 0) break;
  const km = Math.exp(U(Math.log(t.km[0]), Math.log(t.km[1]))), size = km / rs(), look = { km, seed: U(0, 40), T: t.T && U(...t.T), c: t.c || [.8, .72, .62] };
  if (!t.c && t.k !== 7 && t.k !== 8 && Math.random() < .7 || t.k === 6 || t.k === 0 && Math.random() < .4) { const hue = U(.02, 1); if (t.k !== 6) look.hue = hue; look.c = [0, .33, .67].map(q => .4 + .6 * (.5 + .5 * Math.cos(2 * Math.PI * (hue + q)))); }
  if (t.k === 8) look.c = [.6, .82, 1];
  // distance: mostly mid-range, sometimes skimming as close as it can; keep the roomiest of a few tries
  const lo = nearest(size), hi = Math.max(lo + 5, hole().home * .8), wide_ = size * (t.k === 1 ? 2.25 : 1); let r = lo, best = -1e9;
  for (let i = 0; i < 10; i++) { const d = Math.random(), q = d < .25 ? U(lo, lo + 1.2) : lo + (hi - lo) * Math.pow(Math.random(), 1.3), gap = Math.min(4, ...objs.map(o => Math.abs(o.r - q) - span(o) - wide_)); if (gap > best) { best = gap; r = q; } }
  // tilt: usually near the others' plane, sometimes over the poles, sometimes going round backwards
  const a = Math.random(), tilt = a < .6 ? U(0, 28) : a < .85 ? U(45, 135) : U(150, 178);
  const o = launch(t, r, tilt * Math.PI / 180, U(0, 6.28), Math.atan2(cam.x[0], cam.x[2]) + U(-1.3, 1.3), look);
  if (!playing) play(true); toast(`${o.name}, ${wide(km)} wide, ${r.toFixed(1)} radii out${tilt > 140 ? ', orbiting backwards' : tilt > 44 ? ', on a steep orbit' : ''}.`); list(); }
$('rand').onclick = randomOrbiter;

/* ---------- gestures ---------- */
const px2rad = () => cam.fov * Math.PI / 180 / Math.min(cv.clientWidth, cv.clientHeight); let tap = 0, moved = 0, lt = 0, pinch = 0, mid = null;
const pan = (dx, dy) => { cam.yaw = Math.max(-3.1, Math.min(3.1, cam.yaw + dx * px2rad())); cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch + dy * px2rad())); dirty = 3; };
const zoom = f => { if (cam.follow) { const o = objs.find(q => q.id === cam.follow); if (o) cam.tfd = Math.max(2, Math.min(Math.max(30, 3 * o.r / span(o)), cam.tfd * f)); return; } cam.tr = Math.min(RMAX, Math.max(RMIN, 1 + (cam.tr - 1) * f)); };
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); cv.focus({ preventScroll: true }); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); cam.vx = cam.vy = 0; if (cam.fly) cam.fly = null; pinch = 0; if (ptr.size === 1) moved = 0; lt = performance.now(); });
cv.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), c = [(a.x + b.x) / 2, (a.y + b.y) / 2]; if (pinch) { zoom(Math.pow(pinch / d, 1.5)); pan(c[0] - mid[0], c[1] - mid[1]); } pinch = d; mid = c; }
  else if (ptr.size === 1) { if (p.b === 2 || e.shiftKey) pan(dx, dy); else { const s = px2rad() * 1.6, now = performance.now(), dt = Math.max(.004, (now - lt) / 1000); lt = now; orbit(dx * s, dy * s); cam.vx = lerp(cam.vx, dx * s / dt, .35); cam.vy = lerp(cam.vy, dy * s / dt, .35); } } dirty = 3; });
const up = e => { if (!ptr.delete(e.pointerId)) return; pinch = 0; if (performance.now() - lt > 80) cam.vx = cam.vy = 0; const v = Math.hypot(cam.vx, cam.vy); if (v > 3) { cam.vx *= 3 / v; cam.vy *= 3 / v; }
  if (e.type === 'pointerup' && moved < 8 && !ptr.size) { const n = performance.now(); if (document.body.classList.contains('bare')) return; if (n - tap < 350) { flyKeep(); tap = 0; } else tap = n; } };
const flyKeep = () => { cam.fly = { t: 0, x0: cam.x, x1: cam.x, u0: cam.up, u1: cam.up, y: cam.yaw, p: cam.pitch }; };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

/* ---------- what is this? a short note on whatever the pointer rests on ---------- */
let hover = null, tipId = null, tipT = 0; const tip = $('tip');
const holeName = h => h.short ? h.n + '’s black hole' : h.n;
function under(x, y) { // nearest thing at a page position: objects, solar system, size key, disk, hole, nebula
  if (!view) return null; const w = cv.clientWidth, h = cv.clientHeight, near = (q, pad) => Math.hypot(q.x - x, q.y - y) / Math.max(q.r, pad);
  const pickBest = (L, f) => { let b = null, bv = 1; for (const q of L) { const v = f(q); if (v <= bv) { bv = v; b = q; } } return b; };
  let hit = pickBest(hits, q => q.w ? (x > 8 && x < 16 + q.w && Math.abs(y - q.y) < Math.max(9, q.r) ? .5 : 9) : near(q, 15)); if (hit) return hit;
  hit = pickBest(hits, q => { if (!q.line) return 9; let m = 1e9, a = null; for (const p of q.line) { if (a && p) { const dx = p[0] - a[0], dy = p[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y)); } a = p; } return m / 6; }); if (hit) return hit;
  // follow the bent light from here
  const d = norm(add(add(view.Fw, view.R, (2 * x / w - 1 - shiftX) * view.tx), view.U, (1 - shiftY - 2 * y / h) * view.ty)), al = Math.acos(Math.max(-1, Math.min(1, -dot(d, cam.x)))), e = norm(add(d, cam.x, Math.cos(al))), end = al < ac ? 13 : Phys.sweep(al, ac);
  if (set.disk) { let p0 = Math.atan2(-cam.x[1], e[1]); p0 = ((p0 % Math.PI) + Math.PI) % Math.PI; for (let k = 0; k < 4; k++) { const ph = p0 + k * Math.PI; if (ph > Math.min(end, 12.6)) break; const u = Phys.at(cam.r, ac, al, ph); if (u >= 1) break; if (u > 0 && 1 / u >= 3 && 1 / u <= set.dout)
    return { id: 'disk', slow: true, name: 'Accretion disk', about: SKYINFO.disk, stat: `Starts 3 radii out, ends ${set.dout} radii out` }; } }
  if (al < ac) return { id: 'hole' + set.mass, slow: true, name: holeName(hole()), about: hole().what + ' The dark circle is its shadow, where no light comes back.', stat: hole().s + ', ' + hole().w };
  const n = add(cam.x.map(v => v * Math.cos(end)), e, Math.sin(end)), z = dot(n, nebM.slice(6)); if (set.neb > .05 && z > .3 && Math.hypot(dot(n, nebM.slice(0, 3)), dot(n, nebM.slice(3, 6))) / z < .17 * .62) return { id: 'neb', slow: true, name: 'Nebula', about: SKYINFO.neb };
  return null;
}
const setTip = q => { for (const [i, t] of [['tipn', q.name], ['tipa', q.about], ['tips', q.stat || '']]) if ($(i).textContent !== t) $(i).textContent = t; $('tips').hidden = !q.stat; };
[...$('holes').children].forEach((b, i) => { // the four holes explain themselves too, on hover or keyboard focus
  const h = HOLES[i], on = () => { hideTip(); hover = null; tipId = 'pick' + i; setTip({ name: holeName(h), about: h.what, stat: h.s + ', ' + h.w }); const r = b.getBoundingClientRect(); tip.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, r.left + r.width / 2 - tip.offsetWidth / 2)))}px,${Math.round(r.bottom + 10)}px)`; tipT = setTimeout(() => tip.classList.add('on'), 160); };
  b.setAttribute('aria-describedby', 'tip'); b.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') on(); }); b.addEventListener('focus', () => { if (b.matches(':focus-visible')) on(); }); for (const t of ['pointerleave', 'blur']) b.addEventListener(t, hideTip); });
function hideTip() { clearTimeout(tipT); tipId = null; tip.classList.remove('on'); cv.style.cursor = ''; }
function showTip() {
  const q = hover && !ptr.size && !document.body.classList.contains('bare') ? under(hover.x, hover.y) : null; if (!q || !q.about) { if (tipId) hideTip(); return; }
  if (q.id !== tipId) { const was = tip.classList.contains('on'); hideTip(); tipId = q.id; setTip(q); tipT = setTimeout(() => tip.classList.add('on'), hover.tap ? 0 : q.slow ? 600 : was ? 60 : 160); cv.style.cursor = 'help'; }
  setTip(q); const W = tip.offsetWidth, H = tip.offsetHeight, x = hover.x + 18 + W > innerWidth - 8 ? hover.x - 18 - W : hover.x + 18, y = hover.y + 20 + H > innerHeight - 8 ? hover.y - 14 - H : hover.y + 20;
  tip.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - W - 8, x)))}px,${Math.round(Math.max(8, y))}px)`;
}
cv.addEventListener('pointermove', e => { if (e.pointerType === 'touch') { if (moved >= 8) { hover = null; hideTip(); } return; } hover = { x: e.clientX, y: e.clientY }; showTip(); });
cv.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') { hover = null; hideTip(); } });
cv.addEventListener('pointerup', e => { if (e.pointerType === 'touch') { hover = moved < 8 ? { x: e.clientX, y: e.clientY, tap: true } : null; hideTip(); } showTip(); });
cv.addEventListener('wheel', e => { e.preventDefault(); const d = e.deltaY * (e.deltaMode ? 30 : 1); if (e.shiftKey || e.altKey) { set.fov = Math.min(90, Math.max(40, set.fov * Math.exp((d || e.deltaX) * .001))); sync(); } else zoom(Math.exp(d * .0012)); }, { passive: false });
addEventListener('keydown', e => { if (/INPUT|SELECT|BUTTON/.test(e.target.tagName) && e.key !== 'Escape') return; const s = 1.2 * cam.fov / 50, k = e.key;
  if (k === 'ArrowLeft') cam.vx = s; else if (k === 'ArrowRight') cam.vx = -s; else if (k === 'ArrowUp') cam.vy = s; else if (k === 'ArrowDown') cam.vy = -s; else if (k === '+' || k === '=') zoom(.85); else if (k === '-') zoom(1.18); else if (k === ' ') play(!playing); else if (k === 'h') bare(!document.body.classList.contains('bare')); else if (k === 'Escape') { hideTip(); if (open) show(open); } else return; e.preventDefault(); });
const bare = v => { document.body.classList.toggle('bare', v); frameView(); }; $('show').onclick = () => bare(false);
{ const b = document.createElement('button'); b.textContent = 'Hide controls'; b.onclick = () => bare(true); $('reset').before(b); }
addEventListener('resize', () => { dirty = 3; frameView(); }); document.addEventListener('visibilitychange', () => { dirty = 3; });

sync(); markHole(); chips(); list(); form(); frameView(); resize(); draw(); readout();
$('load').style.display = 'none';
window.__bh = { under, get hits() { return hits; }, INFO, SKYINFO, HOLES, pick, unfollow, zoom, where(o) { const v = ride(), t = norm(add(posOf(o), cam.x, -cam.r)), n = Math.tan(cam.fov * Math.PI / 360), z = dot(t, v.F); return z > 0 ? [dot(t, v.R) / z / n, dot(t, v.U) / z / n] : null; }, set, cam, look, draw, tick, advance, resize, sync, disk, follow, launch, orbit, get objs() { return objs; }, stop() { stopped = true; }, clear() { objs = []; list(); }, dirty() { dirty = 3; }, setScale(s) { scale = s; }, VIEWS };
requestAnimationFrame(t => { last = t; loop(t); });
}
}
