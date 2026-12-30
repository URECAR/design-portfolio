{
/* ───────── 바꿔 쓰는 곳 ─────────
   앨범은 pics/1.js ~ 6.js 에 하나씩 있습니다. 가수·제목·발매일·커버 그림·CD 앞면 그림을 거기서 바꿉니다. */
const INTRO = 3, LEN = INTRO + 8, TURN = 4;   // CD 넣기 3초 + 재생 8초, CD 는 4초에 한 바퀴
const TRACKS = [ALBUM[1], ALBUM[2], ALBUM[3], ALBUM[4], ALBUM[5], ALBUM[6]];     // 트는 차례
// 앨범마다 트는 곡. audio 는 Apple 이 공개한 30초 공식 미리듣기 주소이고, 소리 파일을 여기에 담지 않고 그때그때 불러온다
const SONGS = [
  {name:"Why So Serious?", audio:"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/6c/0b/6b/6c0b6b09-3c24-1474-68f1-58b700bbf0bd/mzaf_10091958385759435885.plus.aac.p.m4a", link:"https://music.apple.com/us/album/why-so-serious/854903209?i=854903304"},
  {name:"Danger", audio:"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/1f/0d/e8/1f0de8c2-39d8-d9be-5651-9090ea83f396/mzaf_6591973480515500784.plus.aac.p.m4a", link:"https://music.apple.com/us/album/danger/1597016856?i=1597016873"},
  {name:"피카부 (Peek-A-Boo)", audio:"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/85/7e/27/857e27cb-8ec8-8783-1192-aa9df684d7f4/mzaf_14360050700690751103.plus.aac.p.m4a", link:"https://music.apple.com/us/album/%ED%94%BC%EC%B9%B4%EB%B6%80-peek-a-boo/1314273377?i=1314275552"},
  {name:"Fantastic Baby", audio:"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/cd/bb/12/cdbb1223-d62d-99be-9c3d-201ff2d263d0/mzaf_18112077062612208211.plus.aac.p.m4a", link:"https://music.apple.com/us/album/fantastic-baby/1337452970?i=1337452979"},
  {name:"FEARLESS", audio:"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/2e/e8/40/2ee84088-b80c-28bf-c277-9eaeaae0a8d5/mzaf_10950096593083239512.plus.aac.p.m4a", link:"https://music.apple.com/us/album/fearless/1621089349?i=1621089608"},
  {name:"남자가 사랑할 때 (Man In Love)", audio:"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/90/a9/95/90a99515-5852-1dcc-d6e0-84eab25976ea/mzaf_8681762656554988798.plus.aac.p.m4a", link:"https://music.apple.com/us/album/man-in-love-%EB%82%A8%EC%9E%90%EA%B0%80-%EC%82%AC%EB%9E%91%ED%95%A0%EB%95%8C/624396077?i=624396763"},
];
/* ─────────────────────────────── */

const N = TRACKS.length, ALL = N * LEN, TAU = Math.PI * 2, $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, mod = (a, n) => (a % n + n) % n, sm = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const io = t => (t = clamp(t), t < .5 ? 4 * t ** 3 : 1 - 4 * (1 - t) ** 3), hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }, sh = n => hash(n) * 2 - 1;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches, css = a => `rgb(${a.map(v => Math.round(v * 255)).join()})`;

/* ── 행렬 ── */
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const I4 = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const rot = (ax, a) => { const m = I4(), c = Math.cos(a), s = Math.sin(a), i = (ax + 1) % 3, j = (ax + 2) % 3; m[i * 4 + i] = c; m[i * 4 + j] = s; m[j * 4 + i] = -s; m[j * 4 + j] = c; return m; };
const pose = p => { let m = I4(); m[12] = p.x || 0; m[13] = p.y || 0; m[14] = p.z || 0; if (p.rx) m = mul(m, rot(0, p.rx)); if (p.ry) m = mul(m, rot(1, p.ry)); if (p.rz) m = mul(m, rot(2, p.rz)); const s = p.s ?? 1; for (let i = 0; i < 12; i++) m[i] *= s; return m; };

/* ── WebGL ── */
const cv = $('#gl'), gl = cv.getContext('webgl2', {alpha:false, antialias:false, powerPreference:'high-performance'});
if (!gl) { $('#boot').remove(); throw new Error('WebGL2 없음'); }
cv.addEventListener('webglcontextlost', e => e.preventDefault()); cv.addEventListener('webglcontextrestored', () => location.reload());
const LN = `\nvoid main(){ main_(); vec3 k=max(o.rgb/max(o.a,1e-4),0.); o.rgb=o.a>0.?mix(k/12.92,pow((k+.055)/1.055,vec3(2.4)),step(.04045,k))*o.a:pow(max(o.rgb,0.),vec3(2.2)); }`;     // 화면 값으로 칠한 것을 빛의 양으로 바꿔 겹친다
const LIGHT = `vec3 dec(sampler2D t,vec2 w){ return 2.*pow(texture(t,w).rgb,vec3(2.2)); }
vec3 tone(vec3 c){ return mix(c,.8+.2*(1.-exp((.8-c)*5.)),step(.8,c)); }     // 아주 밝은 빛은 부드럽게 눌러 준다\n`;
const prog = (v, f, raw) => { if (!raw) f = f.replace('void main()', 'void main_()') + LN;
  const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;\n' + s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
  gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), q = a.name.replace('[0]', ''); u[q] = gl.getUniformLocation(p, a.name); } return {p, u};
};
const GROUND = `vec3 ground(vec3 t,float l,vec2 v){ vec3 k=t*(1.+l*.26)+l*.04; return k*(1.-.1*smoothstep(.15,.95,dot(v,v)*2.)); }\n`;     // 화면 바탕: 한 가지 색 위에 커버가 같은 색의 옅고 짙음으로만 비친다
const VS = `in vec2 p; uniform mat4 M,VP; uniform vec2 half_; uniform float pad; out vec2 q; void main(){ q=p*(half_+pad); gl_Position=VP*M*vec4(q,0.,1.); }`;
// 디스크(또는 고리 하나). 앞면은 인쇄, 뒷면은 거울
const DISC = prog(VS, `in vec2 q; out vec4 o; uniform sampler2D map; uniform int mode; uniform float rimk,rin,rout,phi,alpha,flash,shade,tx,ty; uniform vec3 hue,side; uniform sampler2D dif,sp0,sp1; uniform float lit,mx,swy;
${LIGHT}vec3 hues(float w){ vec3 a=(w-vec3(.61,.54,.46))/vec3(.045,.04,.035); return exp(-a*a)+vec3(.25,0.,.1)*exp(-pow((w-.43)/.02,2.)); }
vec3 arc(vec2 v,vec3 l,float soft){ vec3 h=normalize(l-vec3(v,0.))+normalize(vec3(-v,13.)); vec2 u=normalize(v+1e-5); float a=abs(dot(h.xy,u))*1.6, t=dot(h.xy,vec2(-u.y,u.x)); return exp(-t*t/(soft*soft))*(hues(a)+hues(a*.5)*.5+hues(a/3.)*.33); }     // 홈에서 갈라지는 무지개: 빛의 방향과 파장으로 셈한다
float st(float t,float l,float n){ return pow(abs(cos(t-l)),n); }
void main(){
  float r=length(q), aa=fwidth(r)*.75+1e-5, a=smoothstep(rout+aa,rout-aa,r)*smoothstep(rin-aa,rin+aa,r); if(a<.01) discard; a*=alpha; float t=atan(q.y,q.x);
  if(mode==1){ o=vec4(side*a,a); return; }
  if(mode==3){ o=vec4(hue*a,0.); return; }
  vec3 c; float L1=.9+tx*1.7, L2=2.35-ty*1.6;
  if(gl_FrontFacing){
    float g=-phi, s=sin(g), k=cos(g); c=texture(map,mat2(k,s,-s,k)*q*.5+.5).rgb;
    float lum=dot(c,vec3(.3,.5,.2)), data=smoothstep(.40,.42,r)*smoothstep(1.,.985,r);
    s=st(t,L1,90.)*.6+st(t,L1+.18,40.)*.22+st(t,L2,26.)*.2+st(t,L2+.5,8.)*.06; s*=.75+.25*sin(r*150.)*(1.-smoothstep(.0,.02,fwidth(r)));
    c+=s*data*mix(vec3(.75,.82,1.),hue*1.3,smoothstep(.3,1.,r)*.7)*(1.-lum*.82)*.45;
    if(lit>0.){ vec2 w=q/1.02*.5+.5; vec3 E=dec(dif,w), S=mix(dec(sp0,w),dec(sp1,w),mx), A=pow(texture(map,mat2(k,sin(g),-sin(g),k)*q*.5+.5).rgb,vec3(2.2)); float e=dot(E,vec3(.333)), an=swy*.45, ca=cos(an), sa=sin(an); mat3 R=mat3(ca,0.,-sa,0.,1.,0.,sa,0.,ca);
      vec3 rb=arc(q,R*vec3(-4.5,4.2,5.),.1)*.8+arc(q,R*vec3(5.2,1.,3.2),.16)*.5+arc(q,R*vec3(-1.,-5.5,2.6),.12)*.4; vec3 z=tone(A*E*1.12+S*.8+rb*.5*min(e,1.5)*(.25+.75*(1.-max(A.r,max(A.g,A.b))))*data); c=mix(c,pow(z,vec3(1./2.2)),lit); }
  } else {
    float g=fract(r*3.+.2), s=st(t,L1,60.)+st(t,L1+.25,30.)*.6+st(t,L1-.5,14.)*.4+st(t,L2,40.)*.8+st(t,L2+.7,10.)*.35;
    vec3 k=mix(hue,vec3(.75,.93,1.),smoothstep(.15,.9,abs(fract(r*2.2+t*.32)-.5)*2.)); c=vec3(.10,.11,.14)+s*k*.95; c*=.8+.2*smoothstep(.0,.02,abs(r-.43)); c=mix(c,vec3(.02),smoothstep(.36,.355,r)*smoothstep(.2,.205,r)*.7);
  }
  c+=(smoothstep(.01,.0,rout-r)*.35+smoothstep(.008,.0,r-rin)*.25)*rimk; c*=shade; c=mix(c,hue*1.25,flash); o=vec4(c*a,a);
}`);
// 앨범 커버: 앞에서는 케이스(bk 0), 뒤에서는 화면 색 하나로 옅게 비치는 바탕(bk 1)
const COVER = prog(VS, `in vec2 q; out vec4 o; uniform sampler2D map; uniform vec2 half_,res; uniform float lod,flat_,glos,bk,con; uniform vec3 tone;
${GROUND}void main(){ vec2 w=q/half_*.5+.5, f=fwidth(w), e=smoothstep(vec2(0.),f*1.5,w)*smoothstep(vec2(0.),f*1.5,1.-w); float a=e.x*e.y; if(a<.01) discard; if(flat_>.5){ o=vec4(vec3(.09,.09,.11)*a,a); return; }
  vec3 c; if(lod<.05) c=texture(map,w).rgb; else { c=vec3(0.); float r=exp2(lod)*.0021; for(int i=0;i<16;i++){ float t=float(i)*2.4, k=r*sqrt((float(i)+.5)/16.); c+=textureLod(map,w+vec2(cos(t)*half_.y/half_.x,sin(t))*k,max(lod-1.,0.)).rgb; } c/=16.; }
  vec2 v=gl_FragCoord.xy/res-.5; float l=dot(c,vec3(.3,.55,.15))-.5; float g=q.x*.55+q.y*.8-glos; c+=(1.-bk)*(exp(-pow(g*2.2,2.))*.10+exp(-pow((g+.7)*7.,2.))*.08); c=mix(c,ground(tone,l*con,v),bk); o=vec4(c*a,a); }`);
// 스티커. mode 0 그림자, 1 앞면(foil 은 반짝이)
const STICK = prog(VS, `in vec2 q; out vec4 o; uniform sampler2D map; uniform int mode; uniform vec2 half_; uniform float shade,glos,foil,alpha,ang,sc; uniform vec2 pos; uniform sampler2D dif; uniform vec3 hue; uniform vec4 cut;
${LIGHT}float gr(vec2 p){ return fract(sin(dot(floor(p),vec2(12.98,78.23)))*43758.54); }
void main(){ vec2 w=q/half_*.5+.5; if(cut.w!=0.&&cut.w*(distance(gl_FragCoord.xy,cut.xy)-cut.z)>0.) discard; if(mode==0){ o=vec4(0.,0.,0.,textureLod(map,w,2.6).a*alpha); if(o.a<.004) discard; return; }
  vec4 c=texture(map,w); if(c.a<.01) discard; vec2 e=vec2(.006,0.)/half_*.5; float rim=texture(map,w+vec2(e.x,-e.x)).a-texture(map,w-vec2(e.x,-e.x)).a, g=q.x*.6+q.y*.8-glos*.5;
  if(!gl_FrontFacing){ o=vec4(vec3(.74,.76,.82)*c.a*shade,c.a); return; }
  c.rgb+=c.a*(-rim*.22+foil*.5*smoothstep(.15,.8,dot(c.rgb,vec3(.333))/c.a)*pow(.5+.5*sin(g*13.),6.)*mix(vec3(1.),hue*1.6+.3,.5+.5*sin(g*13.+1.4))+exp(-pow((fract(g*.5+.5)-.5)*7.,2.))*.07); vec2 b=pos+sc*mat2(cos(ang),sin(ang),-sin(ang),cos(ang))*q; b*=min(1.,.95/max(length(b),1e-3)); b*=max(1.,.2/max(length(b),1e-3)); vec3 E=dec(dif,b/1.02*.5+.5); c.rgb*=pow(clamp(E,.12,1.5)*.93,vec3(1./2.2))*(.985+.03*gr(q*420.)); o=vec4(clamp(c.rgb,0.,1.)*shade,c.a); }`);
const FULL = `in vec2 p; out vec2 v; void main(){ v=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;
const WAVE = prog(FULL, `in vec2 v; out vec4 o; uniform vec3 tone; uniform vec2 at,res; uniform float r;
${GROUND}void main(){ float a=smoothstep(r,r-2.5,distance(gl_FragCoord.xy,at)); if(a<.004) discard; o=vec4(ground(tone,0.,gl_FragCoord.xy/res-.5)*a,a); }`);     // 디스크에서 번져 나가 화면을 채우는 새 색
const POST = prog(FULL, `in vec2 v; out vec4 o; uniform sampler2D t; float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.54); }
void main(){ vec3 c=texture(t,v).rgb; c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); o=vec4(c+(h(v*1100.)-.5)*.016,1.); }`, 1);

const quad = gl.createBuffer(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
function tex(src, red) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, red ? gl.R8 : gl.RGBA, red ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t;
}

/* ── 플레이어 그림: Blender 로 직접 만들고 광선 추적으로 렌더한 층. 아래에서부터 몸통(base) · CD 에 떨어지는 빛(lit)과 비친 빛(spec) · 뚜껑과 금속 장식(over).
   색은 실제 빛의 양을 (값/2)^(1/2.2) 로 담았고, A 가 붙은 것은 가리는 정도다. over 와 spec 은 조명을 6.5도씩 돌린 아홉 장이라 이어서 보면 금속에 비친 빛이 흐른다 ── */
const LAYER = prog(VS, `in vec2 q; out vec4 o; uniform sampler2D c0,c1,al; uniform vec2 half_; uniform float mx,alpha; uniform vec4 cut;
${LIGHT}void main(){ if(cut.w!=0.&&cut.w*(distance(gl_FragCoord.xy,cut.xy)-cut.z)>0.) discard; vec2 w=q/half_*.5+.5; vec3 c=mix(dec(c0,w),dec(c1,w),mx); float a=texture(al,w).r; if(a<.004&&c.r+c.g+c.b<.004) discard; o=vec4(tone(c)*alpha,a*alpha); }`, 1);
const PRINT = prog(VS, `in vec2 q; out vec4 o; uniform sampler2D map; uniform vec2 half_; uniform vec4 cut; void main(){ if(cut.w!=0.&&cut.w*(distance(gl_FragCoord.xy,cut.xy)-cut.z)>0.) discard; o=texture(map,q/half_*.5+.5); if(o.a<.01) discard; }`);
const SHOTS = {}, wait1 = () => new Promise(r => requestAnimationFrame(r));
let big = 1600; const sizeOf = () => { const q = Math.min(devicePixelRatio || 1, 2) * innerHeight / 2 / (innerWidth < innerHeight ? 2.35 : 1.46) * 3.9; big = q < 1050 ? 1024 : 1600; };      // 작은 화면에서는 그림도 줄여 올린다
async function shot(src, red, flat) {
  const i = new Image(); i.src = src; await i.decode(); const w = i.width > 1000 ? Math.min(i.width, big) : i.width, b = await createImageBitmap(i, {imageOrientation:'flipY', premultiplyAlpha:'none', colorSpaceConversion:'none', ...(w < i.width ? {resizeWidth:w, resizeHeight:w, resizeQuality:'high'} : {})});
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, red ? gl.R8 : gl.RGBA, red ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, b); flat &&= big === 1600; if (!flat) gl.generateMipmap(gl.TEXTURE_2D); b.close();
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, flat ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); if (aniso && !flat) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t;
}
async function develop(k) { const p = PHOTO[k + 1], [base, baseA, over, overA, lit, spec] = await Promise.all([shot(p.base), shot(p.baseA, 1), shot(p.over), shot(p.overA, 1), shot(p.lit), shot(p.spec)]); SHOTS[k] = {base, baseA, overA, lit, over:Array(9).fill(over), spec:Array(9).fill(spec), on:0, moves:0}; }
const got = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.body.append(s); });
async function move(k) {                                              // 조명을 돌린 나머지 여덟 장. 곧 나올 앨범 것만 차례로 받아 올리고, 멀어진 앨범 것은 치운다
  const s = SHOTS[k]; if (!s || s.moves) return; s.moves = 1; try { if (!MOVES[k + 1]) await got(`pics/m${k + 1}.js`); const m = MOVES[k + 1], put = [0, 1, 2, 3, 5, 6, 7, 8], O = [], P = []; for (let i = 0; i < 8; i++) { if (big < 1600 && put[i] % 2) { O.push(O.at(-1)); P.push(P.at(-1)); continue; } O.push(await shot(m.over[i], 0, 1)); await wait1(); P.push(await shot(m.spec[i], 0, 1)); await wait1(); } put.forEach((j, i) => { s.over[j] = O[i]; s.spec[j] = P[i]; }); s.moves = 2; s.on = 0; } catch { s.moves = 3; }
}
function shed(keep) { for (const k in SHOTS) { const s = SHOTS[k]; if (s.moves !== 2 || keep.includes(+k)) continue; for (const n of ['over', 'spec']) { for (const t of new Set(s[n])) if (t !== s[n][4]) gl.deleteTexture(t); s[n] = Array(9).fill(s[n][4]); } s.moves = 0; } }
let sway = 0, tick = 0;     // 조명이 왼쪽(-1)에서 오른쪽(1)으로: 저절로 천천히 오가고 마우스도 따라온다
const beam = (s, A) => { const p = big < 1600 ? 2 : 1, v = (4 + clamp(sway, -1, 1) * 4 * (s.moves === 2 ? io(s.on) : 0)) / p, i = Math.min(8 / p - 1, Math.floor(v)); return [A[i * p], A[(i + 1) * p], v - i]; };     // 작은 화면은 하나 걸러 다섯 장만
const bind = (n, t) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); };
const at = z => pose({z, s:(6 - z) / 6});     // 높이가 달라도 정면에서는 렌더한 그대로 겹치게
function layer(a, b, f, al, M, cut) { use(LAYER); const V = LAYER.u; gl.uniform1i(V.c0, 0); gl.uniform1i(V.c1, 1); gl.uniform1i(V.al, 2); bind(2, al); bind(1, b); bind(0, a); gl.uniform1f(V.mx, f); gl.uniform1f(V.alpha, 1); gl.uniform1f(V.pad, 0); gl.uniform2f(V.half_, 1.95, 1.95); gl.uniform4f(V.cut, ...cut); gl.uniformMatrix4fv(V.M, false, M); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); quadDraw(); gl.depthMask(true); }

/* ── 인쇄: 라벨 판과 디스크 그림 ── */
const F = (w, s, x = 125) => { g.fontStretch = x > 110 ? 'expanded' : x < 80 ? 'extra-condensed' : 'normal'; g.font = `${w} ${s}px Archivo, sans-serif`; };
const PPU = 600, IMG = {}; let g;
function fill(t, x, y, w, h, wt = 900) { F(wt, 100); const m = g.measureText(t), l = m.actualBoundingBoxLeft, u = m.actualBoundingBoxAscent; g.save(); g.translate(x, y); g.scale(w / (l + m.actualBoundingBoxRight), h / (u + m.actualBoundingBoxDescent)); g.fillText(t, l, u); g.restore(); }   // 글자를 칸에 꽉 차게 늘린다
function txt(t, x, y, s, wt = 500, al = 'left') { F(wt, 100); g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.textAlign = al; g.textBaseline = 'alphabetic'; g.fillText(t, 0, 0); g.restore(); }   // 작은 글자는 크게 그려 줄여야 간격이 고르다
function photo(n, x, y, w, h, k) { const i = IMG[n], s = Math.max(w / i.width, h / i.height), sw = w / s, sh = h / s; g.save(); g.drawImage(i, (i.width - sw) / 2, (i.height - sh) / 2, sw, sh, x, y, w, h); if (k) { g.globalCompositeOperation = 'screen'; g.fillStyle = k; g.fillRect(x, y, w, h); } g.restore(); }
function code(x, y, w, h, n) { for (let i = x, k = n * 17; i < x + w; k++) { const a = .45 + Math.floor(hash(k) * 4) * .45; if (k % 2) g.fillRect(i, y, Math.min(a, x + w - i), h); i += a; } }
function arrow(x, y, s, r = 0) { g.save(); g.translate(x, y); g.rotate(r); g.lineWidth = s * .16; g.beginPath(); g.moveTo(-s / 2, s / 2); g.lineTo(s / 2, -s / 2); g.moveTo(-s * .2, -s / 2); g.lineTo(s / 2, -s / 2); g.lineTo(s / 2, s * .2); g.stroke(); g.restore(); }
const ink = c => { g.fillStyle = g.strokeStyle = c; }, no = i => '0' + (i + 1);
function ring(t, r, a, s, wt = 700, flip) { F(wt, 100); g.textBaseline = 'alphabetic'; for (const ch of t) { const w = g.measureText(ch).width * 1.04 * s / 100; a += (flip ? -1 : 1) * w / 2 / r; g.save(); g.rotate(a); g.translate(0, flip ? r : -r); g.scale(s / 100, s / 100); g.fillText(ch, -w / 2 * 100 / s, 0); g.restore(); a += (flip ? -1 : 1) * w / 2 / r; } return a; }
const arc = (r0, r1, a, b, c) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0, r1, a, b); g.arc(0, 0, r0, b, a, true); g.fill(); };
function art(i) {                                                    // CD 앞면: 실제 CD 를 스캔한 그림을 그대로 쓴다. 반지름 100
  const c = mk(1400, 1400); g = c.getContext('2d'); g.translate(700, 700); g.scale(7, 7); g.beginPath(); g.arc(0, 0, 99.6, 0, TAU); g.clip(); g.drawImage(IMG['disc' + i], -100, -100, 200, 200); return tex(c);
}

/* ── 앨범 커버: 케이스 한 장(왼쪽 등 + 정사각 그림). 앞에서 CD 를 내주고, 그 그림이 바탕에도 옅게 비친다 ── */
const CW = 1.14, CH = 1.04;
function cover(i) {
  const c = mk(1122, 1024); g = c.getContext('2d'); g.scale(10.24, 10.24); g.fillStyle = '#141418'; g.fillRect(0, 0, 110, 100); g.fillStyle = '#26262c'; for (let k = 0; k < 44; k++) g.fillRect(6.6, 1.5 + k * 2.2, 2.2, 1.1);
  g.save(); g.translate(5, 95); g.rotate(-Math.PI / 2); ink('#fff'); txt(TRACKS[i].name, 0, 0, Math.min(3.6, 108 / TRACKS[i].name.length), 900); ink('#8d8d98'); txt(TRACKS[i].artist, 90, 0, 3, 500, 'right'); g.restore();
  g.drawImage(IMG['cover' + i], 9.6, 0, 100, 100); return tex(c);
}

/* ── 스티커: 가운데가 (0,0), 1 = 0.01. 그림 둘레를 흰 종이처럼 따 준다 ── */
const poly = (P, c) => { g.beginPath(); P.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); if (c) { g.fillStyle = c; g.fill(); } };
const spike = (n, R, r, a0 = -Math.PI / 2) => Array.from({length:n * 2}, (_, i) => { const a = a0 + i * Math.PI / n, q = i % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q]; });
const facets = (P, a, b) => P.forEach((p, i) => { const q = P[(i + 1) % P.length], m = Math.atan2(p[1] + q[1], p[0] + q[0]), v = .5 + .5 * Math.cos(m + 2.2); poly([[0, 0], p, q], `rgb(${a.map((x, j) => Math.round(mix(x, b[j], v))).join()})`); g.strokeStyle = g.fillStyle; g.lineWidth = .4; g.stroke(); });
const disk = (x, y, r, c) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = c; g.fill(); }, flip2 = f => { for (const s of [1, -1]) { g.save(); g.scale(s, 1); f(); g.restore(); } };
const STK = {
  star:['별', .5, .5, 1, () => facets(spike(5, 23, 10), [226, 140, 12], [255, 238, 150])],
  smile:['웃는 얼굴', .46, .46, 0, () => { disk(0, 0, 21, '#ffd21f'); g.fillStyle = '#08080a'; for (const x of [-7, 7]) { g.beginPath(); g.ellipse(x, -5, 2.7, 5.4, 0, 0, TAU); g.fill(); } g.strokeStyle = '#08080a'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 13.5, .32, Math.PI - .32); g.stroke(); }],
  heart:['하트', .46, .44, 0, () => { g.beginPath(); g.moveTo(0, 19); g.bezierCurveTo(-30, -2, -20, -24, 0, -9); g.bezierCurveTo(20, -24, 30, -2, 0, 19); const q = g.createLinearGradient(0, -20, 0, 20); q.addColorStop(0, '#ff8fb0'); q.addColorStop(.5, '#f0264f'); q.addColorStop(1, '#8f0a2c'); g.fillStyle = q; g.fill(); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(-11, -9, 4.6, 2.6, -.7, 0, TAU); g.fill(); }],
  bolt:['번개', .38, .56, 0, () => { const P = [[5, -26], [-15, 4], [-2, 4], [-7, 26], [16, -7], [3, -7], [12, -26]]; poly(P, '#08080a'); g.save(); g.scale(.7, .74); g.translate(.4, -.6); poly(P, '#ffd21f'); g.restore(); }],
  spark:['반짝이', .5, .5, 1, () => { const P = []; for (let k = 0; k < 4; k++) for (let j = 0; j < 8; j++) { const t = j / 8, a = -Math.PI / 2 + k * TAU / 4, b = a + TAU / 4, A = [Math.cos(a) * 23, Math.sin(a) * 23], C = [Math.cos(b) * 23, Math.sin(b) * 23]; P.push([A[0] * (1 - t) ** 2 + C[0] * t * t, A[1] * (1 - t) ** 2 + C[1] * t * t]); } facets(P, [255, 70, 160], [255, 255, 255]); }],
  flower:['꽃', .5, .5, 0, () => { g.strokeStyle = '#08080a'; g.lineWidth = 1.3; for (let k = 0; k < 8; k++) { g.save(); g.rotate(k * TAU / 8); g.beginPath(); g.ellipse(0, -14.5, 6.2, 9, 0, 0, TAU); g.fillStyle = '#fff'; g.fill(); g.stroke(); g.restore(); } disk(0, 0, 8.4, '#ffb400'); g.stroke(); }],
  fly:['나비', .6, .48, 0, () => { flip2(() => { g.beginPath(); g.moveTo(1, -2); g.bezierCurveTo(6, -24, 28, -26, 27, -12); g.bezierCurveTo(26, -3, 16, 0, 8, 2); g.bezierCurveTo(24, 3, 22, 20, 14, 21); g.bezierCurveTo(6, 21, 3, 10, 1, 4); g.closePath(); g.fillStyle = '#08080a'; g.fill(); const q = g.createLinearGradient(0, -20, 26, 0); q.addColorStop(0, '#fff'); q.addColorStop(.6, '#22a7f0'); g.fillStyle = q; g.beginPath(); g.moveTo(5, -4); g.bezierCurveTo(9, -19, 23, -21, 22.5, -12); g.bezierCurveTo(21, -6, 13, -3, 5, -4); g.fill(); g.beginPath(); g.moveTo(6, 6); g.bezierCurveTo(18, 5, 18, 16, 13, 17); g.bezierCurveTo(8, 17, 7, 10, 6, 6); g.fill(); g.strokeStyle = '#08080a'; g.lineWidth = 1.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(.6, -9); g.quadraticCurveTo(3, -18, 8, -20); g.stroke(); }); g.fillStyle = '#08080a'; g.beginPath(); g.ellipse(0, 1, 2, 11, 0, 0, TAU); g.fill(); }],
  eye:['눈', .58, .4, 0, () => { g.beginPath(); g.moveTo(-26, 2); g.quadraticCurveTo(0, -21, 26, 2); g.quadraticCurveTo(0, 21, -26, 2); g.fillStyle = '#fff'; g.fill(); g.save(); g.clip(); disk(0, 1, 11.5, '#18a558'); disk(0, 1, 5.5, '#08080a'); disk(3.6, -3, 2.4, '#fff'); g.restore(); g.strokeStyle = '#08080a'; g.lineWidth = 2.4; g.lineJoin = 'round'; g.stroke(); g.lineWidth = 1.6; for (const [x, y, a] of [[-15, -8, -2.1], [-6, -11.4, -1.75], [6, -11.4, -1.4], [15, -8, -1.05]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6); g.stroke(); } }],
  globe:['지구본', .48, .48, 0, () => { disk(0, 0, 21.5, '#08080a'); g.strokeStyle = '#57e389'; g.lineWidth = 1; for (const x of [21, 14, 7, .1]) { g.beginPath(); g.ellipse(0, 0, x, 21, 0, 0, TAU); g.stroke(); } for (const y of [-14, -7, 0, 7, 14]) { const r = Math.sqrt(441 - y * y); g.beginPath(); g.moveTo(-r, y); g.lineTo(r, y); g.stroke(); } g.save(); g.rotate(-.35); g.scale(1, .28); g.strokeStyle = '#fff'; g.lineWidth = 2.4; g.beginPath(); g.arc(0, 0, 22, .15, Math.PI - .15); g.stroke(); g.restore(); }],
  mini:['작은 CD', .46, .46, 1, () => { const q = g.createConicGradient(.6, 0, 0); ['#f4f6ff', '#ffb3dc', '#fff3b0', '#7fe0d0', '#dfe9ff', '#b79bff', '#ffffff', '#8fd0ff', '#f4f6ff'].forEach((c, i, A) => q.addColorStop(i / (A.length - 1), c)); disk(0, 0, 21, q); disk(0, 0, 8, 'rgba(8,8,10,.35)'); disk(0, 0, 6, '#e8ebf6'); disk(0, 0, 3.4, '#08080a'); }],
  burst:['터짐 딱지', .58, .58, 0, () => { poly(spike(18, 27, 22.5), '#08080a'); g.save(); g.rotate(-.18); ink('#fff'); fill('TURN IT UP', -17, -11, 34, 7.4); ink('#ff7a1a'); fill('ALL', -17, -1, 13, 5); fill('THE WAY', -2, -1, 19, 5); ink('#fff'); fill('100%', -8, 7, 16, 6); g.restore(); }],
  loud:['PLAY LOUD', .74, .24, 0, () => { g.beginPath(); g.roundRect(-34, -9.5, 68, 19, 9.5); g.fillStyle = '#ff5a1f'; g.fill(); ink('#fff'); fill('PLAY LOUD', -27, -4.6, 54, 9.2); }],
  care:['주의 라벨', .6, .4, 0, () => { g.fillStyle = '#ececec'; g.fillRect(-27, -17, 54, 34); ink('#08080a'); fill('HANDLE', -23, -13, 30, 8); fill('WITH CARE', -23, -3, 30, 5); code(-23, 5, 30, 8, 4); g.fillStyle = '#f08a00'; g.fillRect(11, -13, 12, 26); ink('#fff'); arrow(17, -6, 8, -Math.PI / 4); arrow(17, 6, 8, -Math.PI / 4); }],
  check:['체크 띠', .84, .2, 0, () => { for (let y = 0; y < 3; y++) for (let x = 0; x < 15; x++) { g.fillStyle = (x + y) % 2 ? '#fff' : '#08080a'; g.fillRect(-39 + x * 5.2, -7.8 + y * 5.2, 5.25, 5.25); } }],
  tape:['테이프', .84, .2, 2, () => { const P = [[-38, -8]]; for (let k = 0; k < 6; k++) P.push([39 - (k % 2) * 2.4, -8 + k * 3.2]); for (let k = 0; k < 6; k++) P.push([-39 + (k % 2) * 2.4, 8 - k * 3.2]); poly(P, 'rgba(255,111,181,.86)'); g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,.7)'; for (let x = -50; x < 50; x += 9) poly([[x, 9], [x + 3.4, 9], [x + 13.4, -9], [x + 10, -9]], g.fillStyle); g.restore(); }],
  go:['화살표', .44, .44, 0, () => { disk(0, 0, 20, '#17a457'); ink('#fff'); arrow(-.6, .6, 19); }],
  cat:['고양이 사진', .48, .48, 0, () => { g.save(); g.beginPath(); g.arc(0, 0, 21, 0, TAU); g.clip(); photo('cat', -21, -21, 42, 42); g.restore(); g.strokeStyle = '#ffd21f'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 20, 0, TAU); g.stroke(); }],
  stamp:['우주 우표', .44, .54, 0, () => { g.fillStyle = '#fff'; g.fillRect(-19, -24, 38, 48); g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 9; k++) { for (const s of [-1, 1]) { disk(-19 + k * 4.75, s * 24, 1.5, '#000'); } } for (let k = 0; k < 11; k++) for (const s of [-1, 1]) disk(s * 19, -24 + k * 4.8, 1.5, '#000'); g.globalCompositeOperation = 'source-over'; photo('astro', -15, -20, 30, 32); ink('#08080a'); txt('PLAYBACK', -15, 18.6, 4, 900); ink('#d5222b'); txt('05', 15, 18.8, 5.4, 900, 'right'); }],
  dance:['발레 사진', .42, .5, 0, () => { const P = [[-18, -22], [12, -22], [18, -16], [18, 22], [-12, 22], [-18, 16]]; g.save(); poly(P); g.clip(); photo('dancer', -18, -22, 36, 44, '#7a3ff0'); g.restore(); }],
  robot:['로봇 사진', .46, .46, 0, () => { g.save(); poly(spike(3, 23, 23)); g.clip(); photo('robot', -23, -23, 46, 46); g.restore(); }],
};
const STX = {};
function cutout(w, h, draw, kind) {                                    // 그림을 여러 방향으로 밀어 흰 테두리를 만든다
  const Q = 8, m = 6, c = mk((w * 100 + m * 2) * Q, (h * 100 + m * 2) * Q), a = c.getContext('2d'); a.scale(Q, Q); a.translate(w * 50 + m, h * 50 + m); g = a; draw(); if (kind >= 2) return c;
  const o = mk(c.width, c.height), b = o.getContext('2d'); for (let k = 0; k < 40; k++) b.drawImage(c, Math.cos(k * TAU / 40) * 2.5 * Q, Math.sin(k * TAU / 40) * 2.5 * Q); b.globalCompositeOperation = 'source-in'; b.fillStyle = '#f6f6f8'; b.fillRect(0, 0, o.width, o.height); b.globalCompositeOperation = 'source-over'; b.drawImage(c, 0, 0); return o;
}
function sticker(it, look) {                                                // 스티커 하나의 그림과 크기. 글자 스티커는 글자마다 하나씩 만든다
  const tn = it.t === 'text' && (look ? lookOf(look.k, look.skin).tone : toneOf(deck)), key = tn ? 'text:' + css(tn.pt) + it.txt : it.t; if (STX[key]) return STX[key]; let w, h, foil = 0, draw;
  if (it.t === 'text') { const f = '900 100px Archivo, Pretendard, sans-serif'; g = mk(2, 2).getContext('2d'); g.fontStretch = 'expanded'; g.font = f; const tw = g.measureText(it.txt).width; h = .24; w = clamp(tw * .0021, .16, 1.3); draw = () => { g.fontStretch = 'expanded'; g.font = f; g.textAlign = 'center'; g.textBaseline = 'middle'; const s = Math.min(.21, w * 100 / tw); g.scale(s, s); g.lineJoin = 'round'; g.lineWidth = 22; g.strokeStyle = g.fillStyle = css(tn.pt); g.strokeText(it.txt, 0, 4); g.fillText(it.txt, 0, 4); g.fillStyle = css(tn.on); g.fillText(it.txt, 0, 4); }; }
  else [, w, h, foil, draw] = STK[it.t];
  const c = cutout(w, h, draw, foil); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); const t = tex(c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); return STX[key] = {tex:t, c, w:w + .12, h:h + .12, foil:foil % 2};
}

/* ── 화면 색: 앨범이 바뀌거나 꾸미기에서 색을 고르면 배경·글자·단추·액정까지 전부 이 색으로 바뀐다 ── */
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), tint = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), WHITE = [1, 1, 1], BLACK = [.03, .03, .04];
const lum = c => { const [r, g, b] = c.map(v => v <= .04 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const tone = (bg, ink, pt, on) => { const L = lum(bg), top = Math.max(...pt, .2); return {bg, ink, pt, on, bar:L < .02 ? tint(bg, WHITE, .11) : L > .75 ? tint(bg, BLACK, .09) : tint(bg, lum(ink) > .4 ? BLACK : WHITE, .3), hue:pt.map(v => .25 + .75 * v / top)}; };     // 바탕 · 글자 · 강조 · 강조 위 글자
const DARK = tone([.045, .045, .055], WHITE, WHITE, BLACK);
const COLORS = {blue:['파랑', '#1f4bff'], sky:['하늘', '#6cc3f2'], green:['초록', '#19b35f'], yellow:['노랑', '#ffd024'], orange:['주황', '#ff7a1a'], red:['빨강', '#e0262e'], pink:['분홍', '#ff74b8'], purple:['보라', '#7a3ff0'], white:['흰색', '#ececee'], ink:['검정', '#101013']};
const PLAIN = {}; for (const k in COLORS) { const c = rgb(COLORS[k][1]), ink = lum(c) > .18 ? tint(c, BLACK, .92) : WHITE, hex = (to, t) => css(tint(c, to, t)); PLAIN[k] = {hi:hex(WHITE, .84), bg:hex(WHITE, .6), ln:hex(BLACK, .22), tx:hex(BLACK, .62), side:tint(c, BLACK, .42), ring:css(c), tone:tone(c, ink, ink, ink === WHITE ? tint(c, BLACK, .1) : WHITE)}; }
const SKIN = {album:'앨범', ...Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [k, v[0]]))};
/* ── 앨범마다 다른 화면 색: 바탕 · 글자 · 강조 · 강조 위 글자 ── */
const LOOK = [
  {tone:['#f29ad0', '#24101c', '#1a6c9c', '#ffffff']},
  {tone:['#d5222b', '#ffffff', '#0d0d0d', '#ffffff']},
  {tone:['#f6bc42', '#2c0e05', '#c22e16', '#ffffff']},
  {tone:['#1f49d8', '#ffffff', '#ffd84a', '#0d1430']},
  {tone:['#a5cfea', '#0e161d', '#17558f', '#ffffff']},
  {tone:['#1c2c42', '#f8edd0', '#efdcb0', '#1c2c42']},
];
LOOK.forEach(l => l.tone = tone(...l.tone.map(rgb)));
TRACKS.forEach((t, k) => { for (const n in t.stickers) { const s = t.stickers[n], id = `${k}-${n}`; PICS[id] = s; STK[id] = [s.name, s.w, s.h, 0, () => g.drawImage(IMG[id], -s.w * 50, -s.h * 50, s.w * 100, s.h * 100)]; } });
const lookOf = (k, skin) => PLAIN[skin] || LOOK[k], toneOf = k => lookOf(k, decks[k]?.skin).tone;

/* ── 수록곡 글자 스티커. [이름, 글자(줄바꿈 \n), 너비, 높이, 꼴, 글꼴, 글자색, 바탕·테두리색, 바깥 테두리색]. 꼴: box 네모 딱지, holo 무지개 딱지, cut 글자 모양대로 오린 것, oval 타원 ── */
const word = (t, f, x, y, w, h, c, o, lw = 0) => { g.save(); g.font = `${f === 'UnifrakturCook' ? 700 : f === 'Archivo' ? 900 : 400} 100px "${f}", Archivo, sans-serif`; g.fontStretch = f === 'Archivo' ? 'expanded' : 'normal'; const m = g.measureText(t), l = m.actualBoundingBoxLeft, u = m.actualBoundingBoxAscent, sx = w / (l + m.actualBoundingBoxRight || 1), sy = h / (u + m.actualBoundingBoxDescent || 1); g.translate(x, y); g.scale(sx, sy); g.lineJoin = 'round'; if (o) { g.strokeStyle = o; g.lineWidth = lw * 2 / Math.sqrt(sx * sy); g.strokeText(t, l, u); } if (c) { g.fillStyle = c; g.fillText(t, l, u); } g.restore(); };
const TITLES = [
  {serious:['Why So Serious?', 'Why So\nSerious?', .92, .56, 'cut', 'Rubik Wet Paint', '#24101c', '#ff9fd8', '#24101c'], medusa:['SHINe (Medusa I)', 'SHINe\nMEDUSA I', .62, .4, 'box', 'Archivo', '#24101c', '#f7f2f5'], night:['Nightmare', 'Nightmare', .74, .28, 'cut', 'Metal Mania', '#e9ff3c', '#24101c'], evil:['Evil', 'Evil', .5, .36, 'oval', 'UnifrakturCook', '#ffffff', '#d5222b', '#24101c'], danger:['Dangerous', 'Dangerous', .72, .24, 'holo', 'Archivo', '#24101c'], sleep:['Sleepless Night', 'Sleepless Night', .86, .2, 'cut', 'Bagel Fat One', '#ffffff', '#2f8dc2', '#0c3a5c'], orgel:['Orgel', 'Orgel', .5, .24, 'cut', 'Rubik Bubbles', '#ff74b8', '#fff3b0', '#24101c'], fire:['Like a Fire', 'Like\na Fire', .52, .42, 'box', 'Archivo', '#ffd024', '#d5222b'], miss:['Excuse Me Miss', 'Excuse Me Miss', .84, .18, 'holo', 'Archivo', '#24101c']},
  {danger:['Danger', 'DANGER', .86, .34, 'box', 'Archivo', '#0d0d0d', '#ffd024'], hormone:['War of Hormone', 'WAR OF\nHORMONE', .7, .42, 'cut', 'Rubik Spray Paint', '#ffffff', '#d5222b', '#0d0d0d'], cypher:['BTS Cypher Pt. 3: KILLER', 'CYPHER PT.3\nKILLER', .62, .36, 'holo', 'Archivo', '#0d0d0d'], hiphop:['Hip Hop Phile', 'Hip Hop\nPhile', .6, .42, 'cut', 'Sedgwick Ave Display', '#0d0d0d', '#ff7a1a', '#0d0d0d'], rain:['Rain', 'Rain', .54, .32, 'cut', 'Rubik Wet Paint', '#ffffff', '#2f6fd0', '#0b1f4a'], heaven:['24/7=Heaven', '24/7=HEAVEN', .8, .16, 'box', 'Archivo', '#ffffff', '#d5222b'], know:['Let Me Know', 'Let Me Know', .74, .2, 'holo', 'Archivo', '#0d0d0d'], grade:['2nd Grade', '2nd\nGrade', .48, .42, 'oval', 'Chicle', '#ffffff', '#17a457', '#0d0d0d'], look:['Look Here', 'LOOK HERE', .7, .2, 'box', 'Archivo', '#b6ff2e', '#0d0d0d']},
  {peek:['Peek-A-Boo', 'Peek-A\nBoo!', .82, .56, 'cut', 'Rubik Bubbles', '#d5222b', '#fff3d6', '#5a1408'], ten:['Perfect 10', 'Perfect\n10', .5, .46, 'oval', 'Chicle', '#ffe9b8', '#c22e16', '#2c0e05'], kingdom:['Kingdom Come', 'Kingdom\nCome', .62, .44, 'cut', 'UnifrakturCook', '#ffffff', '#6b2a8c', '#2c0e05'], atta:['Attaboy', 'ATTABOY', .66, .26, 'box', 'Archivo', '#c22e16', '#fbf1dc'], date:['My Second Date', 'My Second\nDate', .62, .36, 'cut', 'Sedgwick Ave Display', '#c22e16', '#ffd6e6', '#c22e16'], moon:['Moonlight Melody', 'Moonlight Melody', .92, .2, 'holo', 'Archivo', '#2c0e05'], look:['Look', 'LOOK', .56, .24, 'box', 'Archivo', '#fff3d6', '#c22e16'], just:['I Just', 'I Just', .5, .28, 'cut', 'Rubik Wet Paint', '#fff3d6', '#c22e16', '#2c0e05'], about:['About Love', 'About Love', .74, .22, 'cut', 'Chicle', '#ff74b8', '#ffffff', '#c22e16']},
  {fantastic:['Fantastic Baby', 'FANTASTIC\nBABY', .92, .48, 'box', 'Archivo', '#0d1430', '#ffd84a'], blue:['Blue', 'BLUE', .6, .3, 'box', 'Archivo', '#ffffff', '#1f6fe0'], badboy:['Bad Boy', 'Bad\nBoy', .5, .46, 'cut', 'Metal Mania', '#0d1430', '#ff62a8', '#0d1430'], dust:['Love Dust', 'Love Dust', .66, .24, 'holo', 'Archivo', '#0d1430'], nofun:["Ain't No Fun", "AIN'T\nNO FUN", .58, .36, 'cut', 'Rubik Spray Paint', '#ffffff', '#e0262e', '#0d1430'], wings:['Wings', 'Wings', .6, .26, 'cut', 'Faster One', '#ffd84a', '#0d1430'], alive:['Intro (Alive)', 'ALIVE', .6, .24, 'box', 'Archivo', '#8fff5a', '#0d1430']},
  {oyster:['The World Is My Oyster', 'THE WORLD\nIS MY OYSTER', .72, .34, 'box', 'Archivo', '#0e161d', '#f3f6f8'], flame:['Blue Flame', 'Blue\nFlame', .54, .46, 'cut', 'Rubik Wet Paint', '#ffffff', '#1f6fe0', '#0b1f4a'], mermaid:['The Great Mermaid', 'The Great\nMermaid', .62, .4, 'cut', 'Bagel Fat One', '#0b5f62', '#a8fff0', '#0e161d'], grapes:['Sour Grapes', 'Sour\nGrapes', .56, .44, 'oval', 'Rubik Bubbles', '#e9ff8a', '#6b2a8c', '#0e161d'], fear:['FEARLESS', 'FEARLESS', .84, .2, 'holo', 'Archivo', '#0e161d']},
  {love:['Man In Love', 'Man In\nLove', .8, .52, 'cut', 'Chicle', '#d5222b', '#fff3d6', '#1c2c42'], good:['As Good As It Gets', 'AS GOOD\nAS IT GETS', .64, .34, 'box', 'Archivo', '#1c2c42', '#ffb347'], dream:['Welcome To Our Dream', 'Welcome To\nOur Dream', .66, .36, 'cut', 'Sedgwick Ave Display', '#ffffff', '#6f55c9', '#1c2c42'], sixty:['60Sec', '60Sec', .58, .28, 'box', 'Archivo', '#efdcb0', '#1c2c42'], truth:['Inconvenient Truth', 'Inconvenient\nTruth', .7, .34, 'holo', 'Archivo', '#1c2c42'], miss:['Still I Miss You', 'Still I\nMiss You', .6, .4, 'oval', 'Chicle', '#ffffff', '#2467a8', '#1c2c42'], beautiful:['Beautiful', 'Beautiful', .7, .24, 'cut', 'Rubik Bubbles', '#ff8fb0', '#ffffff', '#1c2c42']},
];
/* 인쇄 라벨: 글자를 늘리지 않고, 칸에 맞는 폭의 글꼴을 골라 채운다. 윗줄에는 가수와 나온 해 */
const WIDE = ['ultra-condensed', 'extra-condensed', 'condensed', 'semi-condensed', 'normal', 'semi-expanded', 'expanded'];
const label = (k, L, W, H, c) => {
  const p = Math.min(W * .06, H * .13) + .8, top = H > 30 ? 5.4 : 0, w = W - p * 2, h = H - p * 2 - top, gap = 1.7; let best;
  for (const st of WIDE) { g.fontStretch = st; g.font = '900 100px Archivo, sans-serif'; const M = L.map(s => { const m = g.measureText(s); return {s, l:m.actualBoundingBoxLeft, u:m.actualBoundingBoxAscent, w:m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h:m.actualBoundingBoxAscent + m.actualBoundingBoxDescent}; }), H_ = M.reduce((a, m) => a + m.h * w / m.w, 0) + gap * (L.length - 1), e = Math.abs(Math.log(H_ / h)); if (!best || e < best.e) best = {e, st, M, H_}; }
  const z = Math.min(1, h / best.H_), x = -W / 2 + p; let y = -H / 2 + p + top + (h - best.H_ * z) / 2;
  if (top) { ink(c); g.font = '700 3.5px Archivo, sans-serif'; g.fontStretch = 'normal'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillText(TRACKS[k].artist, x, -H / 2 + p + 2.7); g.textAlign = 'right'; g.fillText(TRACKS[k].date.slice(0, 4), -x, -H / 2 + p + 2.7); g.fillRect(x, -H / 2 + p + 3.9, w, .32); }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; for (const m of best.M) { const q = w / m.w; g.save(); g.translate(x + w * (1 - z) / 2, y); g.scale(q * z, q * z); g.fontStretch = best.st; g.font = '900 100px Archivo, sans-serif'; g.fillStyle = c; g.fillText(m.s, m.l, m.u); g.restore(); y += (m.h * q + gap) * z; }
};
const RAINBOW = (w, h) => { const q = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); ['#8fd8ff', '#c9b8ff', '#ffc2ea', '#ffe9b0', '#b8ffd9', '#a8c4ff', '#e4b8ff'].forEach((c, i) => q.addColorStop(i / 6, c)); return q; };
TITLES.forEach((T, k) => { for (const id in T) { const [name, t, w, h, kind, font, c, b, o] = T[id], W_ = w * 100, H_ = h * 100, L = t.split('\n'); STK[`${k}-${id}`] = [`${name} 글자`, w, h, kind === 'holo' ? 3 : 2, () => {
  const pad = kind === 'cut' ? [6, 5] : kind === 'oval' ? [W_ * .17, H_ * .2] : [W_ * .07 + 1, H_ * .13 + .6], x = -W_ / 2 + pad[0], y = -H_ / 2 + pad[1], ww = W_ - pad[0] * 2, hh = (H_ - pad[1] * 2 - (L.length - 1) * 1.6) / L.length, each = f => L.forEach((s, i) => { const lens = Math.max(...L.map(v => v.length)), q = clamp(s.length / lens * 1.15, .5, 1); f(s, x + ww * (1 - q) / 2, y + i * (hh + 1.6), ww * q, hh); });
  if (kind === 'box') { g.fillStyle = b; g.beginPath(); g.roundRect(-W_ / 2, -H_ / 2, W_, H_, 1.4); g.fill(); return label(k, L, W_, H_, c); } else if (kind === 'holo') { g.fillStyle = RAINBOW(W_, H_); g.beginPath(); g.roundRect(-W_ / 2, -H_ / 2, W_, H_, 2.4); g.fill(); return label(k, L, W_, H_, c); } else if (kind === 'oval') { g.fillStyle = o; g.beginPath(); g.ellipse(0, 0, W_ / 2, H_ / 2, 0, 0, TAU); g.fill(); g.fillStyle = b; g.beginPath(); g.ellipse(0, 0, W_ / 2 - 1.6, H_ / 2 - 1.6, 0, 0, TAU); g.fill(); }
  if (kind === 'cut') { if (o) each((s, ...p) => word(s, font, ...p, null, o, 5)); each((s, ...p) => word(s, font, ...p, null, b, o ? 3.7 : 4.6)); if (o && o !== c) each((s, ...p) => word(s, font, ...p, null, c === '#ffffff' ? o : b, .5)); } each((s, ...p) => word(s, font, ...p, c)); }]; } });

/* ── 플레이어 위의 자리: 액정·단추는 렌더한 그림에 맞춰 두었다. kit 은 처음부터 붙어 있는 스티커 [이름, x, y, 돌린 각도, 크기] ── */
const KIT = [
  [['0-medusa', -.74, -.62, .1, .74], ['0-danger', .7, .3, -.13, .78]],
  [['1-danger', -.66, -.34, .1, .8], ['1-know', .62, .56, -.12, .8]],
  [['2-atta', -.74, -.42, .12, .84], ['2-moon', .28, -.8, -.06, .78]],
  [['3-fantastic', -.68, -.66, .1, .74], ['3-dust', .72, .06, -.12, .84]],
  [['4-oyster', .62, .3, -.12, .84]],
  [['5-sixty', -.8, -.36, .14, .78], ['5-truth', .62, -.62, -.12, .84]],
];
const GEO = {}, inBox = ([a, b, c, d]) => (x, y) => Math.max(Math.abs(x - (a + c) / 2) - (c - a) / 2, Math.abs(y - (b + d) / 2) - (d - b) / 2);
const LAY = (k = deck) => GEO[k] ||= (() => {
  const p = PHOTO[k + 1], q = p.view / 24, rows = p.rows.map((r, j) => r && [r[0], r[1], p.view - (j + .5) * q]).filter(Boolean);
  return {rows, F:inBox([-1.25, -1.25, 1.25, 1.25]), hinge:1.28, lcd:{box:p.lcd, F:inBox(p.lcd)}, keys:p.keys.map(([x, y, r]) => ({x, y, F:(a, b) => Math.hypot(a - x, b - y) - r})), kit:KIT[k], x0:Math.min(...rows.map(r => r[0])), x1:Math.max(...rows.map(r => r[1])), y0:rows.at(-1)[2] - q / 2, y1:rows[0][2] + q / 2};
})();
/* ── 액정: 디스크 넣기 → 읽기 → 재생. 렌더한 유리 위에 글자만 얹는다. w, h 는 액정 크기(1 = 0.01) ── */
const BITS = {0:63, 1:6, 2:91, 3:79, 4:102, 5:109, 6:125, 7:7, 8:127, 9:111};
function seg(t, x, y, h) {                                            // 디지털 시계 숫자. 꺼진 칸도 옅게 비친다. x 는 왼쪽 끝, 돌려주는 값은 너비
  const w = h * .52, e = h * .13, a0 = g.globalAlpha, x0 = x; for (const ch of t) { if (ch === ':') { for (const q of [.3, .7]) g.fillRect(x, y + h * q - e / 2, e, e); x += e * 2.2; continue; } const b = BITS[ch] || 0, H = (X, Y) => poly([[X, Y], [X + e / 2, Y - e / 2], [X + w - e * 1.5, Y - e / 2], [X + w - e, Y], [X + w - e * 1.5, Y + e / 2], [X + e / 2, Y + e / 2]], g.fillStyle), V = (X, Y) => poly([[X, Y], [X + e / 2, Y + e / 2], [X + e / 2, Y + h / 2 - e * 1.3], [X, Y + h / 2 - e * .8], [X - e / 2, Y + h / 2 - e * 1.3], [X - e / 2, Y + e / 2]], g.fillStyle), p = e * .56, m = h / 2;
    [[H, x + p, y + e / 2], [V, x + w, y + e * .4], [V, x + w, y + m + e * .4], [H, x + p, y + h - e / 2], [V, x + e / 2, y + m + e * .4], [V, x + e / 2, y + e * .4], [H, x + p, y + m]].forEach(([f, X, Y], i) => { g.globalAlpha = a0 * (b >> i & 1 ? 1 : .09); f(X, Y); }); x += w + e * 1.5; } g.globalAlpha = a0; return x - x0 - e * .4;
}
const segR = (t, x, y, h) => { const n = [...t].reduce((s, c) => s + (c === ':' ? h * .286 : h * .715), -h * .1); seg(t, x - n, y, h); };     // 오른쪽 끝을 맞춘다
const INKS = [['#0c2a3c', .16], ['#ff3b2e', .13], ['#3a1c05', .14], ['#dfe9ff', .12], ['#d9ecf8', .12], ['#f3dca8', .12]], sign = (s, x, y, z, a) => txt(s, x, y, z, 700, a);
const SHOW = [
  (w, h, s) => { const y = h / 2 - 4; seg(s.no, 9, y, 8); if (s.on) segR(s.time, w - 8, y, 8); else sign(s.st, w - 8, h / 2 + 1.7, 4.6, 'right'); },
  (w, h, s) => { const y = h / 2 - 3; fill(s.no, 4, y, 7, 6); fill(s.on ? 'DARK&WILD' : s.st, 17, y, s.on ? 34 : s.st.length * 4, 6); if (s.on) fill(s.time, w - 18, y, 14, 6); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.55)'; for (let x = 0; x < w; x += .8) g.fillRect(x, 0, .22, h); for (let y = 0; y < h; y += .8) g.fillRect(0, y, w, .22); g.globalCompositeOperation = 'source-over'; },      // 전광판
  (w, h, s) => { const y = h * .62 - 4.6; if (s.on) segR(s.time, w / 2 + 12.5, y, 9.2); else sign(s.st, w / 2, h * .62 + 1.8, 5, 'center'); },
  (w, h, s) => { const y = h / 2 - 3.9; seg(s.no, 14, y, 7.8); if (s.on) segR(s.time, w - 13, y, 7.8); else sign(s.st, w - 14, h / 2 + 1.7, 4.6, 'right'); for (let i = 0; i < 7; i++) { g.globalAlpha = i / 7 < s.p ? 1 : .22; poly([[w / 2 - 14.6 + i * 3.4, h / 2 - 2.2], [w / 2 - 11.8 + i * 3.4, h / 2 - 2.2], [w / 2 - 13.2 + i * 3.4, h / 2 + 2.4]], s.fg); } g.globalAlpha = 1; },
  (w, h, s) => { const y = h / 2 + 1.9; txt(s.no, 6, y, 5.4, 400); txt(s.on ? s.time : s.st, w - 6, y, 5.4, 400, 'right'); g.globalAlpha = .3; g.fillRect(17, h / 2 - .25, w - 42, .5); g.globalAlpha = 1; g.fillRect(17, h / 2 - .5, (w - 42) * s.p, 1); },
  (w, h, s) => { const c = 13, m = w / 2; seg(s.no, m - c - 4.8, h / 2 - 3.6, 7.2); if (s.on) segR(s.time, m + c + 7.4, h / 2 - 3, 6); else sign(s.st, m + c, h / 2 + 1.2, 3.4, 'center'); },
];
const GLASS = {};
function screen(k, U, u) {                                            // 앨범마다 액정 그림 한 장
  const B = LAY(k).lcd.box, p = GLASS[k] ||= (() => { const c = mk((B[2] - B[0]) * 900, (B[3] - B[1]) * 900); return {c, t:tex(c), said:''}; })(), st = U < 2 ? 'INSERT' : U < 2.5 ? 'DISC IN' : U < INTRO ? 'READING' : u > 7 ? 'EJECT' : 'PLAY', T = secs(), on = st === 'PLAY', key = [k, st, Math.floor(clock * 6), T].join(); if (p.said === key) return p.t; p.said = key;
  g = p.c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, p.c.width, p.c.height); g.setTransform(9, 0, 0, 9, 0, 0); ink(INKS[k][0]); SHOW[k](p.c.width / 9, p.c.height / 9, {st, on, fg:INKS[k][0], no:no(k), time:`0:${String(T ?? Math.max(0, Math.floor(u))).padStart(2, '0')}`, p:on ? T === null ? clamp(u / 7) : clamp(audio.currentTime / (audio.duration || 30)) : 0});
  bind(0, p.t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, p.c); gl.generateMipmap(gl.TEXTURE_2D); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); return p.t;
}

let tall = false; const hit = (u, t, k) => u < t ? 0 : Math.exp(-(u - t) * k);

/* ── 한 장면 그리기. 멀리 있는 것부터 ── */
let VP, S_ = {art:[], cover:[]}, hueU = WHITE, stats = 0;
const viewZ = m => VPv[2] * m[12] + VPv[6] * m[13] + VPv[10] * m[14]; let VPv, clock = 0;
const NORM = m => { const l = Math.hypot(m[8], m[9], m[10]) || 1, n = [m[8] / l, m[9] / l, m[10] / l]; return [0, 1, 2].map(r => VPv[r] * n[0] + VPv[r + 4] * n[1] + VPv[r + 8] * n[2]); };
const up = (m, z) => { const o = new Float32Array(m), l = Math.hypot(m[8], m[9], m[10]) || 1; for (let i = 0; i < 3; i++) o[12 + i] += m[8 + i] / l * z; return o; };
function drawRing(P, r0, r1, phi, o, list) {
  const m = P.m || pose(P), n = NORM(m), z = viewZ(m);
  const go = (M, mode, a = 1) => { const U = DISC.u; use(DISC); gl.uniformMatrix4fv(U.M, false, M); gl.uniform2f(U.half_, r1, r1); gl.uniform1f(U.pad, .02); gl.uniform1i(U.mode, mode); gl.uniform1f(U.rin, r0); gl.uniform1f(U.rout, r1); gl.uniform1f(U.alpha, a); quadDraw(); };
  if (P.ghosts) for (const [gm, a] of P.ghosts) list.push({z:viewZ(gm) - .5, f() { gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); go(gm, 3, a); gl.depthMask(true); }});
  if (o.shadow) list.push({z:-9 + .02, f() { const h = Math.max(0, P.z), M = pose({x:P.x + h * .16 + .02, y:P.y - h * .22 - .03, z:-.045, s:P.s * 1.02}); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const U = DISC.u; use(DISC); gl.uniform3f(U.side, 0, 0, 0); gl.depthMask(false); go(M, 1, o.shadow * .5 / (1 + h * 2)); gl.depthMask(true); }});
  list.push({z, f() {
    use(DISC); const U = DISC.u, T = Math.sign(n[2]) || 1; gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindTexture(gl.TEXTURE_2D, o.art); gl.uniform3f(U.side, .3, .34, .46); for (const k of [2, 1]) go(up(m, -k * .01 * T), 1);
    if (o.lit > 0) { const s = o.shot, [a, b, f] = beam(s, s.spec); gl.uniform1i(U.dif, 1); gl.uniform1i(U.sp0, 2); gl.uniform1i(U.sp1, 3); bind(3, b); bind(2, a); bind(1, s.lit); bind(0, o.art); gl.uniform1f(U.mx, f); gl.uniform1f(U.swy, sway); } gl.uniform1f(U.lit, o.lit); gl.uniform1f(U.phi, phi); gl.uniform1f(U.flash, o.flash); gl.uniform1f(U.shade, mix(.45, 1, Math.abs(n[2]) ** .6)); gl.uniform1f(U.rimk, 1); gl.uniform1f(U.tx, n[0] + mouse[0] * .25); gl.uniform1f(U.ty, n[1] + mouse[1] * .25); go(m, 2);
  }});
}
let cur; const use = p => { if (cur !== p) { gl.useProgram(p.p); cur = p; gl.uniformMatrix4fv(p.u.VP, false, VP); if (p.u.hue) gl.uniform3fv(p.u.hue, hueU); if (p.u.map) gl.uniform1i(p.u.map, 0); } };
const quadDraw = () => { gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); stats++; };

/* ── CD 넣기: 케이스가 올라와 CD 를 내주고(0~1.1초), CD 는 플레이어에 꽂히고(2초), 뚜껑이 닫히고(2.5초), 케이스는 옆으로 빠진다. 꽂히는 순간 화면 전체가 그 앨범의 색으로 바뀐다 ── */
const FRONT = {yaw:.1, pitch:-.24, roll:-.02, zoom:1.1}, PLAY = {yaw:0, pitch:0, roll:0, zoom:1}, bez = (a, b, c, d, t) => a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3;
let cam = {yaw:0, pitch:0, roll:0}, fit = {hh:2, x:0, y:0}, cameFrom = {k:0, from:null};
const face = f => mul(mul(rot(1, -cam.yaw * f), rot(0, -cam.pitch * f)), rot(2, -cam.roll * f));                    // 화면을 마주 보는 방향(1)에서 플레이어 바닥 방향(0)까지
const HOLD = () => { const q = view.hh / HINT(); return tall ? {x:-.04 * q, y:.62 * q, s:.6 * q, q} : {x:-.68 * q, y:.12 * q, s:.8 * q, q}; }, off = () => [view.x * view.hh * W / H, view.y * view.hh];     // 화면 가운데에서 본 자리
const vast = () => 3.3 * view.hh * Math.max(W / H, 1) / (CH * 2);    // 뒤에서 화면을 다 덮는 크기
function caseAt(U) {                                                  // CD 를 내준 케이스는 옆으로 빠지고, 새 색이 화면을 채운 뒤에는 커버만 바탕에 크게 비친다
  const [ox, oy] = off(); if (U >= DROP + SPREAD) { const big = vast(); return {x:-.1 * big - ox * 1.5, y:-oy * 1.5, z:-3, s:big, rx:0, ry:0, rz:0, bk:1}; }
  const h = HOLD(), e = 1 - (1 - clamp((U - .02) / .65)) ** 3, b = clamp((U - 1.15) / .8) ** 2.2; return {x:h.x - ox - ((1 - e) * .5 + (tall ? 3.6 : 5.6) * b) * h.q, y:h.y - oy - ((1 - e) * 3.6 - .2 * b) * h.q, z:1.2, s:h.s, rz:(1 - e) * .8 - .05 - .12 * b, rx:(1 - e) * -1.1, ry:.14 + .1 * Math.sin(U * 1.5) - .5 * b, bk:0};
}
function discAt(U) {
  const S = 1;
  if (U >= 2) { const q = clamp((U - INTRO - 7) / .95), e = q ** 2.2, w = view.hh / HINT(); return {x:(tall ? .8 : 5) * e * w, y:(tall ? 6 : 3.3) * e * w, z:1.7 * Math.sin(Math.min(1, q * 1.5) * Math.PI / 2), rx:-.9 * q, ry:1.5 * e, rz:0, s:S, f:0}; }
  const h = HOLD(), C = caseAt(Math.min(U, 1.15)), out = io((U - .6) / .55) * 1.85 * h.s, tr = io((U - 1.1) / .66), dr = clamp((U - 1.74) / .26) ** 2.2, r = 1 - tr;
  const a = .1 * h.s + (tall ? 0 : out), b = tall ? out : 0, cy = Math.cos(C.ry), cz = Math.cos(C.rz), sz = Math.sin(C.rz);                  // 케이스 안쪽 면을 따라 미끄러진다
  return {x:(C.x + (a * cz + b * sz) * cy) * r, y:(C.y + a * sz - b * cz) * r, z:(mix(C.z - .03 - (a * cz + b * sz) * Math.sin(C.ry), 1, tr) + Math.sin(Math.PI * tr) * .3) * (1 - dr), rx:C.rx * r, ry:C.ry * r, rz:C.rz * r, s:mix(h.s, S, tr), f:r};
}
const calm = P => { if (dk) for (const q in P) P[q] = mix(P[q], q === 's' ? 1 : 0, dk); P.m = P.f ? mul(face(P.f), pose(P)) : pose(P); return P; };     // 꾸미는 동안은 제자리에서 돈다
const lidAt = U => Math.max(1 - io((U - 2.14) / .36), io((U - INTRO - 6.9) / .35)) * (1 - dk);
const spin = U => { const t = Math.max(0, U - 2.2), r = 1.4; return -TAU / TURN * (t < r ? t * t / (2 * r) : t - r / 2); };     // 꽂힌 뒤 부드럽게 돌기 시작해 끝까지 같은 속도

/* ── 한 장면 그리기에 쓰는 플레이어 부분 ── */
const cover_ = (t, M, P, tn, con) => { use(COVER); const u = COVER.u; gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform2f(u.half_, CW, CH); gl.uniform1f(u.pad, 0); gl.uniform2f(u.res, FB.w, FB.h); gl.uniform1f(u.bk, P.bk); gl.uniform1f(u.lod, P.bk * 2.5); gl.uniform1f(u.con, con); gl.uniform3fv(u.tone, tn.bg); gl.uniform1f(u.glos, cam.yaw * 2 + P.ry * 3 + mouse[0] * .5 + .4); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  if (P.bk < .5) for (const k of [3, 2, 1]) { gl.uniform1f(u.flat_, 1); gl.uniformMatrix4fv(u.M, false, up(M, -k * .022)); quadDraw(); } gl.uniform1f(u.flat_, 0); gl.uniformMatrix4fv(u.M, false, M); quadDraw(); };
const before = k => cameFrom?.k === k ? cameFrom.from : mod(k - 1, N), DROP = 2, SPREAD = .6;     // CD 가 꽂히는 순간(2초)부터 0.6초 동안 새 색이 번진다
function colors(k, U) {                                               // 지금 바탕색 a, 번져 오는 색 b, 번진 정도 p
  const b = toneOf(k), old = before(k); if (flip) return flip.t < 1 ? {a:flip.from, b, p:flip.t, con:1} : {a:b, b, p:1, con:sm(1, 1.7, flip.t)};
  return U < DROP + SPREAD ? {a:old === null ? DARK : toneOf(old), b, p:clamp((U - DROP) / SPREAD), con:1} : {a:b, b, p:1, con:sm(DROP + SPREAD, INTRO, U)};
}
function backdrop(L, k, U, C) {
  const wave = (tn, r, z) => L.push({z, f() { use(WAVE); const u = WAVE.u; gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform3fv(u.tone, tn.bg); gl.uniform2f(u.at, ...C.at); gl.uniform2f(u.res, FB.w, FB.h); gl.uniform1f(u.r, r); quadDraw(); gl.enable(gl.DEPTH_TEST); }});
  const put = (i, P, tn, con, z) => { const M = mul(face(1), pose({...P, x:P.x - mouse[0] * .22 * P.bk, y:P.y + mouse[1] * .16 * P.bk})); L.push({z:z ?? viewZ(M), f() { const back = P.bk > .5; if (back) gl.depthMask(false); cover_(S_.cover[i], M, P, tn, con); gl.depthMask(true); }}); };
  const old = before(k), P = caseAt(U); wave(C.a, 1e6, -30); if (U < DROP + SPREAD && old !== null && !flip) put(old, caseAt(LEN), C.a, 1, -21);
  if (P.bk || U < 1.95) put(k, P, flip ? C.a : C.b, C.con, P.bk ? -20 : undefined); if (C.p > 0 && C.p < 1) wave(C.b, C.r, -19);
}
const dressOf = k => k === deck ? {k, skin, items} : {k, skin:decks[k]?.skin ?? 'album', items:decks[k]?.items ?? kit(k)};
const LZ = .13;     // 뚜껑 높이
const rest = (Q, x, y) => [clamp(x, -1.18, 1.18), clamp(y, -1.18, 1.18)];     // 스티커는 뚜껑 안에
function machine(L, k, U, u, look, cut) {
  const s = SHOTS[look.k], Q = LAY(look.k), th = lidAt(U) * 1.66 + (U > 2.5 && U < 3 ? .035 * Math.exp(-(U - 2.5) * 12) * Math.abs(Math.sin((U - 2.5) * 22)) : 0), glass = screen(look.k, U, u);
  L.push({z:-9, f() { layer(s.base, s.base, 0, s.baseA, at(-.16), cut); }});
  // 뚜껑: 위쪽 경첩에서 앞으로 들린다. 뚜껑에 붙은 금속 장식과 액정도 같이 움직인다
  let LM = I4(); if (th > .001) { const a = I4(), b = I4(); a[13] = Q.hinge; b[13] = -Q.hinge; LM = mul(mul(a, rot(0, -th)), b); } const LS = mul(LM, at(LZ)), z = viewZ(LS), B = Q.lcd.box;
  L.push({z, f() { layer(...beam(s, s.over), s.overA, LS, cut); if (th > 1.5) return; use(PRINT); const V = PRINT.u; bind(0, glass); gl.uniform4f(V.cut, ...cut); gl.uniform1f(V.pad, 0); gl.uniform2f(V.half_, (B[2] - B[0]) / 2, (B[3] - B[1]) / 2); gl.uniformMatrix4fv(V.M, false, mul(LS, pose({x:(B[0] + B[2]) / 2, y:(B[1] + B[3]) / 2, z:.001}))); gl.depthMask(false); quadDraw(); gl.depthMask(true); }});
  look.items.forEach((it, i, all) => { const s = sticker(it, look), l0 = it.l || 0, on = look.pop ? clamp((U - 2.55 - i * Math.min(.06, .25 / all.length)) / .2) : 1; if (!on) return;     // 새 앨범의 스티커는 뚜껑이 닫힌 뒤 하나씩 붙는다
    const l = l0 + (1 - on) ** 2 * 1.4, z0 = .006 + i * .0006 + l * .16, mt = (dx, dz) => mul(LS, pose({x:it.x + dx * .5, y:it.y - dx, z:dz, rz:it.r, s:it.s * (1 + l * .08 + (1 - on) * .5)})), m = mt(0, z0), n = NORM(m);
    L.push({z:l > .02 ? 9 : z + .002 + i * .0004, f() { use(STICK); const V = STICK.u; gl.uniform1i(V.dif, 1); bind(1, SHOTS[look.k].lit); gl.uniform2f(V.pos, it.x, it.y); gl.uniform1f(V.ang, it.r); gl.uniform1f(V.sc, it.s); gl.uniform4f(V.cut, ...cut); bind(0, s.tex); gl.uniform2f(V.half_, s.w / 2, s.h / 2); gl.uniform1f(V.pad, 0); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1i(V.mode, 0); gl.uniform1f(V.alpha, .55); gl.uniformMatrix4fv(V.M, false, mt(.012 + l * .07, z0 - .003 - l * .1)); quadDraw(); gl.uniform1i(V.mode, 1); gl.uniform1f(V.shade, mix(.5, .97, Math.abs(n[2]) ** .7)); gl.uniform1f(V.foil, s.foil); gl.uniform1f(V.glos, n[0] * 3 - n[1] * 2.6 + sway * .8 + it.x * .7); gl.uniformMatrix4fv(V.M, false, m); quadDraw(); gl.depthMask(true); }}); });
}

/* ── 구도: 장식이 뻗은 모양이 다 다르므로 앨범마다 화면에 꽉 차고 왼쪽 아래 글을 가리지 않는 크기와 자리를 찾는다. hh 는 화면 절반 높이에 담는 길이, x·y 는 CD 중심이 화면 가운데서 벗어난 정도 ── */
const FRAMES = {}, HINT = () => tall ? 2.35 : 1.46;
function frameOf(k) {
  const key = [k, W, H].join(), q = .03; if (FRAMES[key]) return FRAMES[key]; const P = LAY(k).rows.flatMap(([a, b, y]) => [[a - q, y], [b + q, y]]);
  const X = P.map(v => v[0]), Y = P.map(v => v[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), low = H < 521, L = tall ? 8 : 20, T = tall ? H > 740 ? 58 : 44 : low ? 34 : 40, R = W - L, D = tall ? H - (H > 740 ? 252 : 158) : H - (low ? 66 : 98), box = [Math.min(296, W * .19 + 34), H - (low ? 178 : 326)];
  for (let u = Math.min((R - L) / (x1 - x0), (D - T) / (y1 - y0)); ; u *= .985) for (let s = 0; s <= 1; s += .125) { const c = mix((L + R) / 2 - (x0 + x1) / 2 * u, R - x1 * u, tall ? 0 : s), d = (T + D) / 2 + (y0 + y1) / 2 * u; if (tall || u < 40 || P.every(([x, y]) => c + x * u > box[0] || d - y * u < box[1])) return FRAMES[key] = {hh:H / 2 / u, x:c / W * 2 - 1, y:1 - d / H * 2}; }
}
let view = {hh:1.46, x:0, y:0};     // 지금 구도. 새 앨범의 색이 번질 때 같이 옮겨 간다

function scene(clock) {
  const k = Math.floor(clock / LEN) % N, U = clock % LEN, u = U - INTRO, L = [], c = {}; if (k !== deck) { idle = 0; wear(k); } const open = Math.max(1 - sm(1.9, 3, U), sm(6.9, 8, u));
  for (const q in PLAY) c[q] = mix(mix(PLAY[q], FRONT[q], open), q === 'zoom' ? 1 : 0, dk);       // CD 를 넣고 뺄 때만 비스듬히 내려다보고, 도는 동안에는 가만히 있는다
  const prev = before(k), here = frameOf(k), from = prev === null ? here : frameOf(prev), t_ = io((U - 1.75) / 1.15); for (const q in here) view[q] = mix(mix(from[q], here[q], t_) * (q === 'hh' ? c.zoom : 1), fit[q], dk);
  const asp = W / H, {hh, x:sx, y:sy} = view, D = 6;
  const f = D / hh, near = .5, far = 40, P = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, -sx, -sy, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
  cam = {yaw:c.yaw + (mouse[0] * .07 + Math.sin(tick * .5) * .022) * (1 - dk), pitch:c.pitch - (mouse[1] * .06 + Math.cos(tick * .37) * .016) * (1 - dk), roll:c.roll}; sway = Math.sin(tick * .62) * .72 + mouse[0] * .5; let V = I4(); V[14] = -D; V = mul(V, rot(2, cam.roll)); V = mul(V, rot(0, cam.pitch)); V = mul(V, rot(1, cam.yaw)); VPv = V; VP = mul(P, V); cur = null; stats = 0;
  const C = colors(k, U); hueU = tint(C.a.hue, C.b.hue, sm(0, .7, C.p)); dye(C); const [ax, ay] = toPx(0, 0); C.at = [ax / W * FB.w, (1 - ay / H) * FB.h]; C.r = (Math.hypot(Math.max(C.at[0], FB.w - C.at[0]), Math.max(C.at[1], FB.h - C.at[1])) + 4) * (1 - (1 - C.p) ** 2); backdrop(L, k, U, C);
  const now = {...dressOf(k), pop:!flip && U < INTRO}, old = before(k), was = flip ? {k, skin:flip.skin, items} : old === null ? {k, skin:'ink', items:[]} : dressOf(old);
  if (C.p < 1) machine(L, k, U, u, was, [...C.at, C.r, C.p ? -1 : 0]); if (C.p > 0) machine(L, k, U, u, now, [...C.at, C.r, C.p < 1 ? 1 : 0]);
  const disc = UU => calm(discAt(UU)), Q = disc(U), q = disc(Math.max(0, U - .03)).m, v = Math.hypot(...[12, 13, 14].map(i => Q.m[i] - q[i])); if (v > .05) Q.ghosts = [1, 2, 3, 4].filter(j => U > j * .025).map(j => [disc(U - j * .025).m, Math.min(.16, v * 1.1) * (1 - (j - 1) / 4)]);     // 넣고 뺄 때의 잔상
  drawRing(Q, .165, 1, spin(U) - idle, {art:S_.art[k], shot:SHOTS[k], lit:Math.max(dk, io((U - 1.72) / .4) * (1 - clamp((u - 6.95) / .3))), shadow:U < 2 ? io((U - 1.1) / .66) : 1 - clamp((u - 7) / .5) * (1 - dk), flash:hit(U, 2, 7) * .22}, L);
  L.sort((a, b) => a.z - b.z);
  gl.bindFramebuffer(gl.FRAMEBUFFER, FB.f); gl.viewport(0, 0, FB.w, FB.h); gl.clearColor(0, 0, 0, 1); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(vao); gl.activeTexture(gl.TEXTURE0); for (const d of L) d.f();
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(POST.p); gl.bindTexture(gl.TEXTURE_2D, FB.t); gl.uniform1i(POST.u.t, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

let dyed = ''; function dye({a, b, p}) {                               // 글자와 단추도 같은 순간에 바뀐다
  const q = sm(.1, .75, p), key = [a.bg, b.bg, b.pt, q, p > .4].join(); if (key === dyed) return; dyed = key; for (const n of ['bg', 'ink', 'pt', 'on', 'bar']) document.documentElement.style.setProperty('--' + n, css(tint(a[n], b[n], n === 'ink' || n === 'on' ? +(p > .4) : q)));
}

/* ── 화면 크기 ── */
let W, H, FB, scaleQ = 1;
function target(w, h, depth) {
  const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); let d; if (depth) { d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); } return {t, f, d, w, h};
}
function size() {
  W = innerWidth; H = innerHeight; tall = W < H; const q = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / (W * H))) * scaleQ, w = Math.max(2, Math.round(W * q)), h = Math.max(2, Math.round(H * q)); if (FB && FB.w === w && FB.h === h) return; if (FB) { gl.deleteTexture(FB.t); gl.deleteFramebuffer(FB.f); gl.deleteRenderbuffer(FB.d); }
  cv.width = w; cv.height = h; FB = target(w, h, true);
}

/* ── 미리듣기: 뚜껑이 닫히면 30초를 튼다. 트는 동안 CD 는 계속 돌고, 끝나면 다음 앨범으로 넘어간다 ── */
const audio = new Audio(), dead = [], soundB = $('#sound'), listen = $('#listen'), out = $('#out'), HELD = [INTRO + .7, INTRO + 6.8];
let sound = true, locked = false, cued = -1, done = false, asked = false, stall = 0, heard = 0;     // locked: 아직 아무것도 누르지 않아 브라우저가 소리를 막은 상태
const singing = () => sound && !locked && !dead[cued] && cued === deck, secs = () => singing() && (done || clock % LEN >= INTRO) ? Math.floor(audio.currentTime) : null;
function cue(k) { if (cued === k) return; cued = k; done = asked = false; stall = heard = 0; audio.pause(); audio.src = SONGS[k].audio; audio.load(); tell(); }
function tell() { const k = Math.max(0, cued), on = sound && !locked; soundB.hidden = !!dead[k]; out.hidden = !dead[k]; soundB.setAttribute('aria-pressed', on); soundB.querySelector('b').textContent = on ? '음악 끄기' : '음악 켜기'; for (const a of [listen, out]) a.href = SONGS[k].link; ver++; }
function start() { asked = true; audio.play().then(() => { if (locked) { locked = false; tell(); } }, e => { const no = e.name === 'NotAllowedError'; if (no !== locked) { locked = no; asked = false; tell(); } }); }
function hum(dt, U) {                                                  // 지금 소리가 나야 하는지 보고 틀거나 멈춘다
  const want = sound && !locked && !dead[cued] && !done && playing && !seek && !grab && cued === deck && U >= INTRO && U < HELD[1]; if (!want) { asked = false; if (!audio.paused) audio.pause(); return; } if (!asked) start();
  if (audio.currentTime !== heard) { heard = audio.currentTime; stall = 0; } else if ((stall += dt) > 8) { dead[cued] = true; audio.pause(); tell(); }     // 8초 동안 받지 못하면 소리 없이 넘어간다
}
const leap = c => { idle += spin(c % LEN) - spin(clock % LEN); clock = c; };                                            // CD 가 도는 각도는 그대로 두고 시각만 옮긴다
audio.addEventListener('ended', () => { done = true; }); audio.addEventListener('error', () => { if (cued >= 0) { dead[cued] = true; tell(); } });
const unlock = e => { if (!sound || !locked || dead[cued] || e.target.closest?.('#sound')) return; start(); }; for (const t of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(t, unlock, true);     // 처음 누르는 순간 소리가 풀린다
soundB.onclick = () => { if (sound && !locked) sound = false; else { sound = true; locked = false; start(); } tell(); };

/* ── 재생 ── */
let rate = reduce ? 0 : 1, playing = !reduce, seek = null, grab = null, mouse = [0, 0], aim = [0, 0], shown = -1, last = 0, slow = 0, lag = 0, was = 0, fix = false, ready = false;
const REST = 6.6, info = $('#info'), playBtn = $('#play'), clockB = $('#time b');
$('#tracks').innerHTML = TRACKS.map((t, i) => `<li><button aria-label="${i + 1}번 CD ${t.artist} ${t.name}"><b data-n="${i + 1}">${t.artist}</b><i><b data-n="${i + 1}">${t.artist}</b></i></button></li>`).join(''); const bars = $$('#tracks i'), btns = $$('#tracks button');
function go(k) {                                                      // 지금 CD 를 꺼내고, 고른 트랙의 처음으로
  k = mod(k, N); if (reduce && !playing) { clock = k * LEN + INTRO + REST; return draw(); }
  const c = Math.floor(clock / LEN), u = clock - c * LEN, early = u < INTRO + 1; seek = {from:early ? clock : Math.max(clock, c * LEN + INTRO + 6.8), to:(c + (early ? 0 : 1)) * LEN, c:early && cameFrom?.k === c ? cameFrom.from : early ? mod(c - 1, N) : c, k, t:0}; if (!playing) setPlay(true);     // CD 를 넣는 중이면 도로 꺼내고 바꾼다
}
function setPlay(v) { playing = v; playBtn.classList.toggle('off', !v); playBtn.setAttribute('aria-label', v ? '멈추기' : '재생하기'); }
function ui() {
  const k = Math.floor(clock / LEN) % N, u = clock % LEN, want = seek ? seek.k : k;
  if (want !== shown) { shown = want; cue(want); info.classList.add('swap'); clearTimeout(ui.t); ui.t = setTimeout(() => { info.querySelector('h2').textContent = TRACKS[want].artist; info.querySelector('p').textContent = `${TRACKS[want].name}\n${TRACKS[want].date}`; listen.querySelector('b').textContent = SONGS[want].name; info.classList.remove('swap'); }, info.querySelector('h2').textContent ? 160 : 0); btns.forEach((b, i) => i === want ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')); }
  const T = secs(), done_ = singing() ? (T === null ? 0 : done ? 1 : audio.currentTime / (audio.duration || 30)) : u / LEN; bars.forEach((b, i) => b.style.clipPath = `inset(0 ${100 - (i === k ? done_ * 100 : 0)}% 0 0)`); const n = T ?? Math.floor(clock), s = `0${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; if (clockB.textContent !== s) clockB.textContent = s;
  if (deco) frame_();
}
let seen = ''; function draw() { const s = [tick.toFixed(3), clock.toFixed(4), rate.toFixed(3), mouse.map(v => v.toFixed(3)), FB.w, ver, dk.toFixed(4), idle.toFixed(3), flip?.t, audio.currentTime].join(); if (s === seen) return; seen = s; scene(clock); ui(); }   // 멈춰 있을 때는 다시 그리지 않는다
function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; if (!ready || document.hidden) return; hum(dt, clock % LEN); if (flip && (flip.t += dt / SPREAD) > 1.7) { flip = null; ver++; }
  mouse = mouse.map((v, i) => v + (aim[i] - v) * (1 - Math.exp(-dt * 6))); if (!reduce && (playing || deco)) tick += dt; for (const k in SHOTS) if (SHOTS[k].moves === 2 && SHOTS[k].on < 1) { SHOTS[k].on = Math.min(1, SHOTS[k].on + dt); ver++; }
  if (seek) { seek.t += dt / .62; const p = clamp(seek.t); const c0 = clock; clock = mix(seek.from, seek.to, p * p * .5 + p * .5); rate = 2.6; if (p < 1) idle += spin(clock % LEN) - spin(c0 % LEN) + dt * TAU / TURN; else { idle = 0; clock = seek.k * LEN; cameFrom = {k:seek.k, from:seek.c}; seek = null; rate = 1.6; } }
  else if (!grab) { const run = deco ? (clock % LEN < INTRO ? 2.2 : 0) : playing ? 1 : 0; rate += (run - rate) * (1 - Math.exp(-dt * (run ? 3.4 : 5))); const u = clock % LEN, held = singing() && !done && u >= HELD[0] && u < HELD[1]; if (done && !deco && playing && u < HELD[1]) leap(clock - u + HELD[1] + .01); else if (Math.abs(rate) > .001) { if (held) idle += rate * dt * TAU / TURN; else clock = mod(clock + rate * dt, ALL); } }
  else rate = mix(rate, 0, .1);
  if (cameFrom && Math.floor(clock / LEN) % N !== cameFrom.k) cameFrom = null;
  if (!reduce) { dt_ = clamp(dt_ + (deco && !seek && clock % LEN >= INTRO ? dt : -dt) / .6); dk = io(dt_); idle += dt * TAU / TURN * dk; }
  for (const it of items) { const to = sd?.it === it ? 1 : 0; if (it.l || to) { it.l = reduce ? to : mix(it.l || 0, to, 1 - Math.exp(-dt * 13)); if (it.l < .004 && !to) it.l = 0; ver++; } }
  draw();
  if (fix) return; if (dt > .021 && dt < .05) { lag += dt; if (++slow > 40) { const v = lag / 41; if (was && v > was * .93) { scaleQ = 1; fix = true; } else { was = v; scaleQ *= .84; fix = scaleQ < .6; } slow = lag = 0; size(); } } else if (slow > 0) slow = lag = 0;   // 계속 느리면 해상도를 조금 낮추고, 낮춰도 그대로면 되돌린다
}

/* ── 조작: 디스크를 잡고 돌리면 앞뒤로 감긴다. 누르기·휠·방향키는 다음 트랙 ── */
/* ── 꾸미기: 스티커를 끌어 붙이고, 모서리를 잡아 돌리거나 키운다. 꾸민 모습은 저장해 두었다가 다시 붙인다 ── */
const OLD = 'spark-1.02 smile-1.02 burst0.66 loud-0.50 fly1.48 spark-1.04 smile1.03 burst0.62 fly-1.02'.split(' ');      // 예전 판에서 처음부터 붙어 있던 스티커
let flip = null, deco = false, dk = 0, dt_ = 0, idle = 0, ver = 0, items = [], skin = 'album', decks = TRACKS.map(() => null), deck = -1, pick = null, sd = null, gone = null;
const panel = $('#deco'), sel = $('#sel'), clear = $('#clear'), KEY = 'disc-player';
const bare = ({t, x, y, r, s, txt}) => ({t, x:+x.toFixed(3), y:+y.toFixed(3), r:+r.toFixed(3), s:+s.toFixed(3), txt}), pack = () => JSON.stringify({v:2, decks:decks.map(d => d && {skin:d.skin, items:d.items.map(bare)})});
const kit = k => LAY(k).kit.map(([t, x, y, r, s]) => { const m = 1.17 - (STK[t][1] * Math.abs(Math.cos(r)) + STK[t][2] * Math.abs(Math.sin(r))) * s / 2; return {t, x:clamp(x, -m, m), y, r, s}; });     // 테두리에 걸리지 않게
let queue = Promise.resolve(); function wear(k) { if (!reduce && k !== deck) { shed([k, mod(k + 1, N), mod(k - 1, N)]); for (const j of [k, mod(k + 1, N)]) queue = queue.then(() => [deck, mod(deck + 1, N)].includes(j) && move(j)); } deck = k; skin = decks[k]?.skin ?? 'album'; items = decks[k]?.items ?? kit(k); choose(null); swatch(); }     // 앨범이 바뀌면 그 앨범의 꾸밈으로. 손대지 않은 앨범은 처음 모습 그대로
function save() { ver++; decks[deck] = {skin, items}; const d = pack(); try { localStorage.setItem(KEY, d); } catch {} if (parent !== window) parent.postMessage({disc:d}, '*'); }     // 메인 안에서는 저장이 막힐 수 있어 메인에도 맡긴다
function dress(d) {                                                   // 저장된 모습 되살리기. 모르는 값은 버린다
  try { d = JSON.parse(d); } catch { return; } const ok = a => (Array.isArray(a) ? a : []).filter(o => o && (Object.hasOwn(STK, o.t) || (o.t === 'text' && typeof o.txt === 'string' && o.txt.trim())) && [o.x, o.y, o.r, o.s].every(Number.isFinite)).slice(0, 60).map(o => ({t:o.t, x:clamp(o.x, -3.6, 3.6), y:clamp(o.y, -3.6, 3.6), r:o.r, s:clamp(o.s, .4, 2.6), txt:o.t === 'text' ? o.txt.slice(0, 12) : undefined}));
  if (d?.v === 2 && Array.isArray(d.decks)) decks = TRACKS.map((_, k) => d.decks[k] ? {skin:Object.hasOwn(SKIN, d.decks[k].skin) ? d.decks[k].skin : 'album', items:ok(d.decks[k].items)} : null);
  else { const mine = ok(d?.items).filter(o => !OLD.includes(o.t + o.x.toFixed(2))); if (mine.length) decks = TRACKS.map((_, k) => ({skin:'album', items:[...kit(k), ...mine.map(o => ({...o}))]})); }     // 앨범마다 나뉘기 전에 붙여 둔 것은 모든 앨범에
  deck = -1; ver++;
}
const LK = (6 - LZ) / 6, plane = (px, py) => { const a = px / W * 2 - 1, b = 1 - py / H * 2, z = LZ, m = VP, w = m[11] * z + m[15], A = m[0] - a * m[3], C = m[4] - a * m[7], E = a * w - m[8] * z - m[12], D = m[1] - b * m[3], F_ = m[5] - b * m[7], G = b * w - m[9] * z - m[13], q = A * F_ - C * D; return [(E * F_ - C * G) / q / LK, (A * G - E * D) / q / LK]; };   // 화면의 점 → 플레이어 위 자리
const toPx = (x, y) => { const m = VP, X = x * LK, Y = y * LK, z = LZ, w = m[3] * X + m[7] * Y + m[11] * z + m[15]; return [((m[0] * X + m[4] * Y + m[8] * z + m[12]) / w + 1) / 2 * W, (1 - (m[1] * X + m[5] * Y + m[9] * z + m[13]) / w) / 2 * H]; };
const inBody = (x, y, m = 0) => LAY().F(x, y) < m;
const under = (px, py) => { const [x, y] = plane(px, py), min = 20 / (toPx(1, 0)[0] - toPx(0, 0)[0]); return items.findLast(it => { const s = sticker(it), c = Math.cos(it.r), n = Math.sin(it.r), a = x - it.x, b = y - it.y; return Math.abs(a * c + b * n) < Math.max(min, (s.w / 2 - .05) * it.s) && Math.abs(b * c - a * n) < Math.max(min, (s.h / 2 - .05) * it.s); }); };
const front = it => { items.splice(items.indexOf(it), 1); items.push(it); };
function room(w, h) {                                                     // 다른 스티커에서 가장 먼 빈자리
  const Q = LAY(), mx = clamp(w / 2 - .04, .24, 1.2), my = clamp(h / 2 - .04, .24, .9); let best = -1, at_ = [0, 0]; for (let y = -1.25 + my; y <= 1.25 - my; y += .12) for (let x = -1.25 + mx; x <= 1.25 - mx; x += .12) { const r = Math.hypot(x, y); if ((r > .8 && r < 1.02) || r < .3 || Q.F(x, y) > -.06) continue; const d = Math.min(.9, ...items.map(i => Math.hypot(i.x - x, i.y - y)), Q.lcd.F(x, y) + .1, ...Q.keys.map(q => q.F(x, y) + .1)); if (d > best + 1e-6) { best = d; at_ = [x, y]; } } return at_;
}
function stick(t, txt) { const o = sticker({t, txt}), [x, y] = room(o.w, o.h), it = {t, txt, x, y, r:sh(items.length + 5) * .3, s:1, l:1.6}; items.push(it); choose(it); fresh(); save(); }
function choose(it) { pick = it; sel.hidden = !it; ver++; }
const fresh = () => { gone = null; clear.textContent = '모두 떼기'; };
function peel(it) { items.splice(items.indexOf(it), 1); choose(null); fresh(); save(); }
function frame_() {                                                   // 고른 스티커 둘레의 틀
  if (!pick || dk < .98) { sel.style.visibility = 'hidden'; return; } const s = sticker(pick), [x, y] = toPx(pick.x, pick.y), u = (toPx(1, 0)[0] - toPx(0, 0)[0]) * pick.s; sel.style.cssText = `width:${s.w * u + 6}px;height:${s.h * u + 6}px;transform:translate(${x}px,${y}px) translate(-50%,-50%) rotate(${-pick.r}rad);--r:${pick.r}rad`;
}
function measure() {                                                  // 꾸미는 화면에서 플레이어를 판 위쪽 빈자리에 맞춘다
  if (panel.hidden || deck < 0) return; const Q = LAY(), s = 1, top = H < 520 ? 34 : 60, h = H - top - panel.offsetHeight - (H < 520 ? 14 : 34), hh = Math.max((Q.y1 - Q.y0 + .12) * s * H / (2 * h), (Q.x1 - Q.x0 + .2) * s * H / (2 * (W - 24)));
  fit = {hh, x:-(Q.x0 + Q.x1) / 2 * s / hh / (W / H), y:1 - 2 * (top + h / 2) / H - (Q.y0 + Q.y1) / 2 * s / hh}; ver++;
}
function setDeco(v) {
  if (deco === v) return; deco = v; document.body.classList.toggle('deco', v); panel.hidden = !v; $$('#stk button').forEach(b => b.hidden = b.dataset.k && b.dataset.k !== String(deck)); $('#stk').scrollLeft = 0; choose(null); fresh(); aim = [0, 0]; grab = null; cv.classList.remove('grab'); measure(); if (reduce) { if (clock % LEN < INTRO) clock += INTRO; dt_ = v ? 1 : 0; dk = dt_; } ver++; if (ready) draw(); (v ? $('#stk button:not([hidden])') : $('#decorate')).focus({preventScroll:true, focusVisible:false});
}
const swatch = () => $$('#skins button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.k === skin); if (b.dataset.k === 'album') b.style = `--c:${css(LOOK[deck].tone.bg)};--h:${css(LOOK[deck].tone.pt)}`; });
$('#skins').innerHTML = Object.entries(SKIN).map(([k, n]) => `<button type="button" data-k="${k}" aria-label="화면 색 ${n}"${COLORS[k] ? ` style="--c:${COLORS[k][1]};--h:${COLORS[k][1]}"` : ''}></button>`).join(''); $$('#skins button').forEach(b => b.onclick = () => { if (b.dataset.k === skin) return; const from = toneOf(deck), was = skin; skin = b.dataset.k; swatch(); save(); if (!reduce && clock % LEN >= INTRO) flip = {from, skin:was, t:0}; });
function tray_() {                                                    // 스티커 판. 끌면 따라오고, 누르면 빈자리에 붙는다
  for (const t of Object.keys(STK).sort((a, b) => /^\d/.test(b) - /^\d/.test(a))) { const b = document.createElement('button'), s = sticker({t}), c = s.c, k = 60 / Math.max(c.width, c.height), v = mk(c.width * k * 2, c.height * k * 2), q = v.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, v.width, v.height); v.style.cssText = `width:${v.width / 2}px;height:${v.height / 2}px`; b.type = 'button'; b.dataset.k = /^\d/.test(t) ? t[0] : ''; b.setAttribute('aria-label', STK[t][0] + ' 스티커 붙이기'); b.append(v); $('#stk').append(b); let p = null, moved = false;
    b.onpointerdown = e => { if (e.button) return; moved = false; p = {x:e.clientX, y:e.clientY, id:e.pointerId}; if (e.pointerType === 'mouse') b.setPointerCapture(e.pointerId); };
    b.onpointermove = e => { if (!p || e.pointerId !== p.id) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; if (!sd && Math.hypot(dx, dy) > 7 && (e.pointerType === 'mouse' || -dy > Math.abs(dx) * .8) && dk > .98) { b.setPointerCapture(e.pointerId); moved = true; const it = {t, x:9, y:9, r:sh(items.length + 5) * .3, s:1, l:1}; items.push(it); choose(null); sd = {it, dx:0, dy:0, fresh:true}; } if (sd) { [sd.it.x, sd.it.y] = plane(e.clientX, e.clientY - (e.pointerType === 'touch' ? 34 : 0)); ver++; } };
    b.onpointerup = b.onpointercancel = e => { p = null; if (!sd || !sd.fresh) return; const it = sd.it; sd = null; if (e.type === 'pointerup' && inBody(it.x, it.y, .12)) { [it.x, it.y] = rest(LAY(), it.x, it.y); choose(it); fresh(); save(); } else { items.splice(items.indexOf(it), 1); ver++; } };
    b.onclick = () => { if (moved) { moved = false; return; } stick(t); }; b.ondragstart = () => false; }
}
$('#say').onsubmit = async e => { e.preventDefault(); const i = $('#say input'), t = i.value.trim().slice(0, 12); if (!t) return i.focus(); await Promise.race([document.fonts.load('900 40px Pretendard', t).catch(() => {}), new Promise(r => setTimeout(r, 1500))]); stick('text', t); i.value = ''; };
clear.onclick = () => { if (gone) { items = gone; fresh(); } else if (items.length) { gone = items; items = []; clear.textContent = '되돌리기'; } choose(null); save(); };
$('#decorate').onclick = () => setDeco(true); $('#done').onclick = () => setDeco(false); $('#off').onclick = () => pick && peel(pick);
{ const h = $('#turn'); let q = null; h.onpointerdown = e => { if (!pick) return; h.setPointerCapture(e.pointerId); const [x, y] = toPx(pick.x, pick.y); q = {x, y, a:Math.atan2(e.clientY - y, e.clientX - x), d:Math.hypot(e.clientX - x, e.clientY - y), r:pick.r, s:pick.s}; e.preventDefault(); };
  h.onpointermove = e => { if (!q || !pick) return; pick.r = q.r - (Math.atan2(e.clientY - q.y, e.clientX - q.x) - q.a); pick.s = clamp(q.s * Math.hypot(e.clientX - q.x, e.clientY - q.y) / q.d, .4, 2.6); ver++; }; h.onpointerup = h.onpointercancel = () => { if (q) { q = null; save(); } };
  h.onkeydown = e => { const d = {ArrowLeft:[.12, 1], ArrowRight:[-.12, 1], ArrowUp:[0, 1.08], ArrowDown:[0, 1 / 1.08]}[e.key]; if (d && pick) { pick.r += d[0]; pick.s = clamp(pick.s * d[1], .4, 2.6); save(); e.preventDefault(); e.stopPropagation(); } }; }
const decoDown = e => { const it = dk > .98 && under(e.clientX, e.clientY); if (!it) return choose(null); cv.setPointerCapture(e.pointerId); const [x, y] = plane(e.clientX, e.clientY); front(it); choose(it); sd = {it, dx:it.x - x, dy:it.y - y}; };
const decoMove = e => { if (!sd || sd.fresh) { cv.style.cursor = dk > .98 && under(e.clientX, e.clientY) ? 'grab' : 'default'; return; } const [x, y] = plane(e.clientX, e.clientY); [sd.it.x, sd.it.y] = rest(LAY(), x + sd.dx, y + sd.dy); ver++; };
const decoUp = () => { if (sd && !sd.fresh) { sd = null; fresh(); save(); } };
const decoKey = e => {
  if (e.target.matches('input')) { if (e.key === 'Escape') e.target.blur(); return; } const d = {ArrowLeft:[-.04, 0], ArrowRight:[.04, 0], ArrowUp:[0, .04], ArrowDown:[0, -.04]}[e.key];
  if (e.key === 'Escape') pick ? choose(null) : setDeco(false); else if (pick && (e.key === 'Delete' || e.key === 'Backspace')) peel(pick); else if (pick && d) { [pick.x, pick.y] = rest(LAY(), pick.x + d[0], pick.y + d[1]); save(); } else return; e.preventDefault();
};
addEventListener('message', e => { if (e.source === parent && parent !== window && typeof e.data?.disc === 'string') dress(e.data.disc); });
{ let d = null; try { d = localStorage.getItem(KEY); } catch {} if (d) dress(d); if (parent !== window) parent.postMessage({disc:'?'}, '*'); }

const mid = () => toPx(0, 0), ang = e => { const [x, y] = mid(); return Math.atan2(e.clientY - y, e.clientX - x); };
cv.addEventListener('pointerdown', e => { if (deco) return e.button ? 0 : decoDown(e); if (e.button || seek) return; cv.setPointerCapture(e.pointerId); grab = {a:ang(e), x:e.clientX, y:e.clientY, t:performance.now(), far:0, v:0, lt:performance.now(), touch:e.pointerType === 'touch'}; });
cv.addEventListener('pointermove', e => {
  if (deco) return decoMove(e);
  if (!reduce) aim = [e.clientX / W * 2 - 1, e.clientY / H * 2 - 1]; if (!grab) { cv.style.cursor = e.pointerType === 'mouse' && button(e) ? 'pointer' : ''; return; }
  const a = ang(e), d = Math.atan2(Math.sin(a - grab.a), Math.cos(a - grab.a)), n = performance.now(), dt = Math.max(4, n - grab.lt) / 1000; grab.a = a; grab.lt = n; grab.far = Math.max(grab.far, Math.hypot(e.clientX - grab.x, e.clientY - grab.y)); if (grab.far < 7) return; cv.classList.add('grab'); const s = d / TAU * TURN, u = clock % LEN; if (singing() && !done && u >= INTRO && u < HELD[1]) { idle += s * TAU / TURN; audio.currentTime = clamp(audio.currentTime + s, 0, (audio.duration || 30) - .1); } else clock = mod(clock + s, ALL); rate = grab.v = mix(grab.v, clamp(s / dt, -9, 9), .35);
});
const drop = e => { if (deco) return decoUp(); if (!grab) return; const q = grab; grab = null; cv.classList.remove('grab'); if (e.type === 'pointerup' && q.far < 7) tap(e); else if (performance.now() - q.lt < 90) rate = q.v; };
cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop); cv.addEventListener('pointerleave', () => { aim = [0, 0]; });
function button(e) {                                                  // 플레이어에 달린 단추
  if (!ready || seek) return 0; const [x, y] = plane(e.clientX, e.clientY); return LAY().keys.findIndex(q => q.F(x, y) < .03) + 1;
}
const tap = e => { const i = button(e); i === 1 ? setPlay(!playing) : go(shown + (i === 2 ? -1 : 1)); };
let quiet = 0; addEventListener('wheel', e => { if (deco) { if (pick && !e.ctrlKey && e.target === cv) { pick.s = clamp(pick.s * Math.exp(-e.deltaY * .0012), .4, 2.6); save(); } return; } const n = performance.now(), d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX; if (e.ctrlKey || Math.abs(d) < 4) return; if (n > quiet && !seek) { go(shown + (d > 0 ? 1 : -1)); quiet = n + 700; } else quiet = Math.max(quiet, n + 140); }, {passive:true});
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (deco) return decoKey(e); const k = e.key; if (k === 'ArrowRight' || k === 'ArrowDown') go(shown + 1); else if (k === 'ArrowLeft' || k === 'ArrowUp') go(shown - 1); else if (k === ' ' && !e.target.closest('button')) setPlay(!playing); else if (k >= '1' && k <= String(N)) go(k - 1); else return; e.preventDefault(); });
$('#prev').onclick = () => go(shown - 1); $('#next').onclick = () => go(shown + 1); playBtn.onclick = () => setPlay(!playing); btns.forEach((b, i) => b.onclick = () => go(i));
addEventListener('resize', () => { size(); if (deck >= 0 && !decks[deck]) wear(deck); measure(); seen = ''; if (ready) draw(); }); document.addEventListener('visibilitychange', () => { last = performance.now(); if (document.hidden) { audio.pause(); asked = false; } });

/* ── 읽기: 글꼴과 사진을 받아 판을 하나씩 찍어 낸다 ── */
(async () => {
  TRACKS.forEach((t, i) => { PICS['cover' + i] = {src:t.cover}; PICS['disc' + i] = {src:t.disc}; }); const names = Object.keys(PICS), bar = $('#boot i'), step = v => bar.style.setProperty('--w', 60 + v * 40 + '%'), rest = () => new Promise(r => setTimeout(r)); size();
  await Promise.all([Promise.race([Promise.all(['900 40px Archivo', '500 40px Archivo', '700 40px Archivo', '300 40px Archivo'].map(f => document.fonts.load(f, 'GATHER 0123')).concat([...new Set(TITLES.flatMap(T => Object.values(T).map(v => v[5])))].filter(f => f !== 'Archivo').map(f => document.fonts.load((f === 'UnifrakturCook' ? '700' : '400') + ` 40px "${f}"`, 'Aa')))).catch(() => {}), new Promise(r => setTimeout(r, 3000))]), ...names.map(async n => { const i = new Image(); i.src = PICS[n].src; await i.decode(); IMG[n] = i; })]); step(.3);
  tray_(); await rest(); sizeOf(); let n_ = 0; await Promise.all(TRACKS.map((_, k) => develop(k).then(() => step(.3 + .5 * ++n_ / N))));
  for (let k = 0; k < N; k++) { S_.art[k] = art(k); S_.cover[k] = cover(k); step(.8 + .2 * (k + 1) / N); await rest(); }
  const h = location.hash.match(/^#(\d)(?:-([\d.]+))?$/); if (h) clock = (mod(+h[1] - 1, N)) * LEN + (+h[2] || 0); else if (reduce) clock = INTRO + REST; if (reduce) setPlay(false);
  ready = true; last = performance.now(); draw(); requestAnimationFrame(loop); $('#boot').classList.add('done'); setTimeout(() => $('#boot').remove(), 400); document.body.classList.add('ready');
})();
window.__disc = {get clock() { return clock; }, set clock(v) { clock = v; }, hold() { playing = false; rate = 0; seek = null; }, get rate() { return rate; }, get stats() { return stats; }, get scale() { return scaleQ; }, set fix(v) { fix = v; }, get moves() { return Object.values(SHOTS).map(s => s.moves); }, set tick(v) { tick = v; }, len:LEN, get items() { return items; }, get skin() { return skin; }, get deco() { return dk; }, set sound(v) { sound = v; tell(); }, get song() { return {k:cued, t:audio.currentTime, on:!audio.paused, locked, done, dead:!!dead[cued]}; }, px:(x, y) => toPx(x, y), get keys() { return LAY().keys.map(q => toPx(q.x, q.y)); }};   // 검사·녹화용
}
