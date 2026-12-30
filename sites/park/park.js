/* 공원 인원 모형. 물체는 Blender 에서 만들고 빛은 사이클로 미리 계산해 geo/*.js 에 담았다. 여기서는 그 빛을 입혀 실시간으로 그린다.
   좌표: 1칸 = 4m, x 오른쪽, y 뒤쪽, z 위 */
const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)], cv = $('#gl'), stage = $('#stage');
const gl = cv.getContext('webgl2', {antialias:false, alpha:false, powerPreference:'high-performance'}), TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, io = t => (t = clamp(t), t * t * (3 - 2 * t)), mod = (a, n) => ((a % n) + n) % n;
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches, SUN = (v => v.map(x => x / Math.hypot(...v)))([-.6, -.52, .68]);

/* ── 행렬 ── */
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const turn = (ax, a) => { const c = Math.cos(a), s = Math.sin(a), m = new Float32Array(ID), [i, j] = [[1, 2], [2, 0], [0, 1]][ax]; m[i * 4 + i] = m[j * 4 + j] = c; m[i * 4 + j] = s; m[j * 4 + i] = -s; return m; };
const about = (p, ...ms) => mul(ms.reduce((a, b) => mul(a, b), move(...p)), move(-p[0], -p[1], -p[2]));
const persp = (fov, asp, n, f, ox, oy) => { const t = 1 / Math.tan(fov / 2), m = new Float32Array(16); m[0] = t / asp; m[5] = t; m[8] = -ox; m[9] = -oy; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; };
const look = (e, a) => { const d = [0, 1, 2].map(i => e[i] - a[i]), l = Math.hypot(...d), z = d.map(v => v / l), k = Math.hypot(z[0], z[1]), x = [-z[1] / k, z[0] / k, 0], y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], q = v => -(v[0] * e[0] + v[1] * e[1] + v[2] * e[2]); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, q(x), q(y), q(z), 1]); };

/* ── 셰이더 ── */
const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow; precision highp sampler2DArray;
uniform mat4 VP,M; uniform vec3 eye; uniform vec4 cam; uniform float time,grow,cut,clipZ;
const vec3 SUN=vec3(${SUN.map(v => v.toFixed(5))}),SUNC=vec3(1.36,1.24,1.04);
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
vec3 sky(vec3 d){ vec3 c=mix(vec3(.96,.95,.93),vec3(.42,.60,.90),pow(clamp(d.z,0.,1.),.6)); return c*mix(1.,.45,clamp(-d.z*2.,0.,1.)); }
vec3 tone(vec3 c){ c*=.74; c=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.); return pow(c,vec3(1./2.2)); }
float hash(float n){ return fract(sin(n*91.3458)*47453.5453); }
float hash3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;
// 처음에 가운데부터 솟아오른다. z 가 0 보다 낮은 땅은 그대로
const RISE = `float rise(vec2 p){ float t=clamp(grow*1.75-length(p-vec2(0.,-4.))/92.,0.,1.); return 1.-pow(1.-t,3.)*cos(t*7.5); } vec3 up(vec3 p){ if(p.z>0.) p.z*=rise(p.xy); return p; }
`;
// 해: 그림자 지도 셋(전체 · 보는 곳 · 움직이는 것). 하늘빛은 미리 구워 둔 것을 쓴다
const FOCUS = `uniform sampler2DShadow sunFar,sunNear,sunMove; uniform mat4 SF,SN;
float tap(sampler2DShadow s,vec3 p,float t){ float v=texture(s,p)*2.; for(int i=0;i<4;i++){ float a=float(i)*1.5708; vec2 d=vec2(cos(a+.4),sin(a+.4))*t,e=vec2(cos(a+1.2),sin(a+1.2))*t*1.9; v+=texture(s,p+vec3(d,0.))*1.4+texture(s,p+vec3(e,0.))*.8; } return v/10.8; }
float sunlit(vec3 P,vec3 G){ float b=.035+.05*(1.-abs(dot(G,SUN))); vec3 q=P+G*b+SUN*.03,n=(SN*vec4(q,1.)).xyz*.5+.5; vec2 e=abs(n.xy-.5); bool in_=max(e.x,e.y)<.497; float v=in_?tap(sunNear,n,.0006):tap(sunFar,(SF*vec4(q,1.)).xyz*.5+.5,.0003); if(in_) v*=tap(sunMove,n,.0009); return v; }
vec3 heaven(vec3 d){ vec3 c=sky(d); float k=noise(vec3(d.xy/max(d.z+.12,.12)*1.3,2.))*.65+noise(vec3(d.xy/max(d.z+.12,.12)*3.1,7.))*.35; return mix(c,vec3(1.02,1.,.98),smoothstep(.46,.72,k)*smoothstep(-.02,.2,d.z)*.8); }
vec3 lit(vec3 c,vec3 P){ float h=clamp((length(eye-P)-110.)/1700.,0.,.1); return tone(mix(c,vec3(.62,.74,.95),h)); }
`;
// 셰이더는 한꺼번에 맡겨 두고(나란히 준비됨) 처음 쓸 때 확인한다. 그래야 여는 동안 화면이 멎지 않는다
const PROGS = [], sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
const prog = (vs, fs) => { const p = gl.createProgram(), S = [sh(gl.VERTEX_SHADER, COMMON + RISE + vs), sh(gl.FRAGMENT_SHADER, COMMON + FOCUS + fs)]; S.forEach(s => gl.attachShader(p, s)); 'aP aC aL aN aI aJ aK aQ'.split(' ').forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); PROGS.push(p); let u;
  return {p, get u() { if (u) return u; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error([gl.getProgramInfoLog(p), ...S.map(s => gl.getShaderInfoLog(s))].join('\n')); u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return u; }}; };
const compiled = async () => { const x = gl.getExtension('KHR_parallel_shader_compile'); while (x && !PROGS.every(p => gl.getProgramParameter(p, x.COMPLETION_STATUS_KHR))) await new Promise(r => requestAnimationFrame(r)); };

const STUFF = `uniform sampler2DArray matC,matN; uniform float size[17];
vec3 dress(float m,vec2 U,vec3 P,vec3 a,inout vec3 N,out float cav){ int i=int(m+.5); cav=1.; if(i>16) return a; vec2 u=vec2(U.x,-U.y)/size[i]; vec3 t=texture(matC,vec3(u,m)).rgb,n=texture(matN,vec3(u,m)).rgb; a*=mix(vec3(1.),t*t*4.,.92); cav=mix(.55,1.15,n.b); n.xy=n.xy*2.-1.; n.z=sqrt(max(1.-dot(n.xy,n.xy),.05));
  vec3 p1=dFdx(P),p2=dFdy(P); vec2 u1=dFdx(U),u2=dFdy(U); vec3 q1=cross(p2,N),q2=cross(N,p1),T=q1*u1.x+q2*u2.x,B=q1*u1.y+q2*u2.y; float k=max(dot(T,T),dot(B,B)); if(k>0.){ k=inversesqrt(k); N=normalize(T*k*n.x+B*k*n.y+N*n.z); } return a; }
`;
const HARD = prog(`in vec3 aP; in vec3 aC; in vec3 aL; in vec3 aN; in vec2 aK; in vec2 aQ; out vec3 P,C,L,N; out vec2 U; flat out vec2 K; void main(){ vec4 q=M*vec4(aP/256.,1.); q.xyz=up(q.xyz); P=q.xyz; C=aC; L=aL; N=mat3(M)*aN; U=aQ/512.; K=aK; gl_Position=VP*q; }`, `
in vec3 P,C,L,N; in vec2 U; flat in vec2 K; out vec4 o; uniform float slide,glass; ${STUFF}
void main(){
  if(P.z<clipZ) discard; if(slide>0.&&P.x-P.y*.25<slide) discard;
  float w=length(fwidth(P)); vec3 V=normalize(eye-P),G=normalize(cross(dFdx(P),dFdy(P))); if(dot(G,V)<0.) G=-G; vec3 n=normalize(N); if(dot(n,G)<0.) n=-n; if(dot(n,G)<.3) n=G; vec3 a=lin(C),E=L*L*2.56;
  if(glass>0.){ vec3 R=reflect(-V,n); float f=.06+.86*pow(1.-max(dot(n,V),0.),5.),g=pow(max(dot(R,SUN),0.),700.); o=vec4(tone(heaven(R)*1.05+vec3(1.,.95,.85)*9.*g),clamp(f*1.4+.05+g,0.,1.)); return; }
  float kind=K.x,vis=clamp(dot(E,vec3(1.1)),0.,1.),hi=max(C.r,max(C.g,C.b)); bool pane=kind>6.5||(kind>.5&&kind<1.5&&hi<.34);
  if(pane){ vec2 f=fract(U),d=min(f,1.-f),fw=fwidth(U)+1e-4; vec3 cell=vec3(floor(U),floor(dot(P,vec3(1.7,2.3,1.9)))); float h=hash3(cell+3.7),bar=0.; if(kind>6.5){ vec2 e=smoothstep(vec2(.045,.07)+fw,vec2(.045,.07)-fw*.5,d); bar=max(e.x,e.y)*clamp(1.2-max(fw.x,fw.y)*2.,.35,1.); }
    vec3 R=reflect(-V,n); R.xy+=(vec2(h,fract(h*7.))-.5)*.03; float fr=pow(1.-max(dot(n,V),0.),5.),s=sunlit(P,G); vec3 in_=mix(vec3(.018,.022,.028),vec3(.16,.14,.115),step(.62,h)*smoothstep(.35,.8,f.y)*.8)*(.6+.7*fract(h*13.)); vec3 c=in_*(E*1.4+s*.35)+heaven(R)*(.07+.9*fr)*(.25+.75*vis)+vec3(1.,.93,.8)*4.*s*pow(max(dot(R,SUN),0.),300.); vec3 b=vec3(.60,.59,.56)*(E+SUNC*s*max(dot(n,SUN),0.)); o=vec4(lit(mix(c,b,bar),P),1.); return; }
  float cav; a=dress(K.y,U,P,a,n,cav); float big=noise(P*.55),mid=noise(P*2.7); a*=.86+.16*big+.12*mid; if(abs(G.z)<.4&&kind<.5&&P.z>-1.1){ float run=noise(vec3(P.x*5.+P.y*5.,P.y*4.-P.x*4.,P.z*.5)); a*=1.-.17*smoothstep(.52,.92,run); a*=mix(vec3(.8,.78,.74),vec3(1.),smoothstep(-.05,.45,P.z+mid*.2)); }   // 빗물 자국과 흙때
  if(K.y>50.) a*=.95+.1*noise(P*9.)*clamp(.12/w,0.,1.);
  float nv=max(dot(n,V),0.),fr=pow(1.-nv,5.),s=sunlit(P,G)*max(dot(n,SUN),0.); vec3 R=reflect(-V,n),c=a*(E*cav+SUNC*s*mix(1.,cav,.4)); float gl=pow(max(dot(R,SUN),0.),kind>5.5?70.:kind>.5&&kind<1.5?180.:22.);
  c+=heaven(R)*vis*(kind>5.5?.045+.5*fr:kind>.5&&kind<1.5?.06+.7*fr:.008+.10*fr*cav)+vec3(1.,.94,.84)*s*gl*(kind>5.5?.9:kind>.5&&kind<1.5?3.5:kind>2.5&&kind<3.5?.10:.03);
  o=vec4(lit(c,P),1.);
}`);
const SOIL = prog(`in vec3 aP; in vec3 aN; out vec3 P,N; out vec2 U; uniform vec4 box; void main(){ vec3 q=aP/256.; U=(q.xy-box.xy)/(box.zw-box.xy); P=up(q); N=aN; gl_Position=VP*vec4(P,1.); }`, `
in vec3 P,N; in vec2 U; out vec4 o; uniform sampler2D color,light,kind; ${STUFF}
void main(){ if(P.z<clipZ) discard; vec3 V=normalize(eye-P),n=normalize(N); if(n.z<0.) n=-n; vec3 G=n,a=lin(texture(color,U).rgb),l=texture(light,U).rgb,E=l*l*2.56; float m=floor(textureLod(kind,U,0.).r*255./8.+.5),cav,w=length(fwidth(P)); bool grass=m>12.5&&m<13.5; a=dress(m,P.xy,P,a,n,cav); float big=noise(P*.45),mid=noise(P*2.1); a*=.84+.18*big+.14*mid; if(grass){ float t=noise(P*7.)*.6+noise(P*17.)*.4; a*=mix(1.,.62+.76*t,clamp(.2/w,0.,1.)*.75); a*=mix(vec3(1.),vec3(1.16,1.04,.7),smoothstep(.5,.85,noise(P*.9+9.))*.5); } else a*=1.-.16*smoothstep(.55,.85,noise(P*1.3+5.))*noise(P*6.);
  float s=sunlit(P,G)*max(dot(n,SUN),0.),fr=pow(1.-max(dot(n,V),0.),5.); vec3 c=a*(E*cav+SUNC*s*mix(1.,cav,.5)); if(!grass) c+=heaven(reflect(-V,n))*E.g*.10*fr; o=vec4(lit(c,P),1.); }`);
const LAKE = prog(`in vec3 aP; in vec3 aL; out vec3 P,L; void main(){ P=aP/256.; L=aL; gl_Position=VP*vec4(P,1.); }`, `
in vec3 P,L; out vec4 o; uniform sampler2D mirror; uniform vec2 px;
vec3 dirs(vec3 p){ p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))); return -1.+2.*fract(sin(p)*43758.5453); }
float swell(vec3 x){ vec3 i=floor(x),f=fract(x),u=f*f*f*(f*(f*6.-15.)+10.); float v=0.; for(int k=0;k<8;k++){ vec3 e=vec3(k&1,(k>>1)&1,(k>>2)&1),w=mix(1.-u,u,e); v+=dot(dirs(i+e),f-e)*w.x*w.y*w.z; } return v; }
float wave(vec2 p){ mat2 r=mat2(.8,.6,-.6,.8); float v=swell(vec3(p*1.1+vec2(time*.10,0.),time*.22))*.62; p=r*p; v+=swell(vec3(p*vec2(2.5,3.1)-time*.13,time*.36+9.))*.30; p=r*p; v+=swell(vec3(p*vec2(6.3,5.2)+time*.16,time*.6+19.))*.14; p=r*p; return v+swell(vec3(p*12.7,time*.9+31.))*.05; }
void main(){ float d=length(eye-P),k=.05,h=wave(P.xy); vec2 g=vec2(wave(P.xy+vec2(k,0.))-h,wave(P.xy+vec2(0.,k))-h)/k,n=-g*clamp(22./d,.1,.26); vec3 V=normalize(eye-P),N=normalize(vec3(n*.34,1.)); float f=.03+.97*pow(1.-max(dot(N,V),0.),4.6),s=sunlit(P,vec3(0,0,1));
  vec2 uv=gl_FragCoord.xy*px+n*vec2(.016,.05); vec3 r=pow(texture(mirror,uv).rgb,vec3(2.2)); r=r/(1.12-r*.7)*.9; vec3 E=L*L*2.56,deep=mix(vec3(.012,.036,.030),vec3(.024,.058,.044),noise(P*.22)); vec3 c=deep*(E*1.2+SUNC*s*.5)+r*min(f*1.2,1.)+vec3(1.,.93,.8)*s*5.*pow(max(dot(reflect(-V,normalize(vec3(n*.8,1.))),SUN),0.),260.);
  o=vec4(lit(c,P),1.); }`);
// 나무와 심은 것: 잎은 사진에서 오려 낸 뭉치. 가장자리는 MSAA 로 매끈하게 자른다
const SOW = `in vec3 aP; in vec4 aC; in vec4 aN; in vec4 aI; in float aJ; in vec3 aK; in vec3 aL; in vec2 aQ;
vec3 plant(out vec3 n){ float c=cos(aJ),s=sin(aJ); mat2 r=mat2(c,s,-s,c); vec3 p=aP*7.99976*aI.w; float w=aN.w>.49?p.z*p.z*.005+.004:0.; p.xy=r*p.xy; p.xy+=w*vec2(sin(time*1.5+aI.x*.6+p.z*2.+p.x*3.),cos(time*1.1+aI.y*.7+p.y*3.)); n=normalize(vec3(r*aN.xy,aN.z)); vec3 g=up(vec3(aI.xy,max(aI.z,.001))); float k=aI.z>.02?rise(aI.xy):smoothstep(.35,1.,rise(aI.xy)); return vec3(aI.xy,aI.z>0.?g.z:aI.z)+p*k; }
`, SNIP = `float snip(vec2 u){ float a=texture(cutout,u).r,l=max(0.,log2(length(fwidth(u*vec2(1536.,1024.)))*.7)); return a*(1.+l*.22); }`;
const PLANT = prog(`${SOW} out vec3 P,C,E,N; out vec2 U; out float K; void main(){ P=plant(N); E=aL*aL*2.56; C=lin(aC.rgb*1.5)*(aC.a>.5?lin(aK):vec3(1.)); U=vec2(aQ.x,1.-aQ.y); K=aN.w*127.; gl_Position=VP*vec4(P,1.); }`, `
in vec3 P,C,E,N; in vec2 U; in float K; out vec4 o; uniform sampler2D leaf,cutout; ${SNIP} ${STUFF}
void main(){ if(P.z<clipZ) discard; vec3 V=normalize(eye-P),n=normalize(N),a=C,c; float al=1.;
  if(K>60.){ al=snip(U); al=clamp((al-.5)/max(fwidth(al),.08)+.5,0.,1.); if(al<.02) discard; vec3 t=texture(leaf,U).rgb; a*=t*t*4.6; float s=sunlit(P,vec3(0,0,1)),d=dot(n,SUN),back=pow(max(dot(-V,SUN),0.),3.); c=a*(E*(.62+.38*n.z)+SUNC*s*(max(d,0.)*.8+.2*smoothstep(-.6,.4,d)))+a*vec3(1.25,1.1,.45)*s*(.16+.9*back)*SUNC*.5+vec3(.5,.55,.6)*E.g*.03; }
  else { vec3 G=normalize(cross(dFdx(P),dFdy(P))); if(dot(G,V)<0.) G=-G; if(dot(n,G)<0.) n=-n; float cav=1.; if(K>0.) a=dress(K,U*4.,P,a,n,cav); float s=sunlit(P,G)*max(dot(n,SUN),0.),fr=pow(1.-max(dot(n,V),0.),5.); vec3 R=reflect(-V,n); c=a*(E*(.55+.45*n.z)*cav+SUNC*s); if(K<0.) c+=heaven(R)*E.g*(.05+.6*fr)+s*vec3(1.,.94,.84)*pow(max(dot(R,SUN),0.),60.)*.5; }
  o=vec4(lit(c,P),al); }`);
// 사람: 뼈 22개로 움직이는 인물. aI 자리·크기, aJ 몸의 방향, aK 자세 두 장과 섞는 정도·주황, aC 옷 색·받는 빛
const BONES = `in vec3 aP; in vec3 aL; in vec3 aN; in vec4 aI; in vec4 aJ; in vec4 aK; in vec4 aC; uniform highp isampler2D pose; uniform int row; uniform float lod;
vec3 rot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
void bone(float f,float b,inout vec3 p,inout vec3 n){ ivec2 c=ivec2(int(b+.5)*2,row+int(f+.5)); vec4 q=vec4(texelFetch(pose,c,0))/32767.; p=rot(q,p)+vec3(texelFetch(pose,c+ivec2(1,0),0).xyz)/8192.; n=rot(q,n); }
void both(float f,inout vec3 p,inout vec3 n){ vec3 a=p,b=n; bone(f,aL.x,p,n); if(lod<1.5&&aL.z<254.){ bone(f,aL.y,a,b); p=mix(a,p,aL.z/255.); n=mix(b,n,aL.z/255.); } }
vec3 body(inout vec3 n){ vec3 p=aP*3.99988,a=p,b=n; both(aK.x,p,n); if(lod<.5&&aK.z>0.){ both(aK.y,a,b); p=mix(p,a,aK.z/255.); n=mix(n,b,aK.z/255.); } n=rot(aJ,n); return rot(aJ,p*aI.w); }
`;
const FOLK = prog(`${BONES} in vec2 aQ; out vec3 P,N; out vec2 U; out float Z; flat out vec4 T; flat out float hot; uniform sampler2D wear,mask; out vec4 Q; void main(){ N=aN; vec3 p=body(N); Q=lod>2.5?vec4(textureLod(wear,vec2(aQ.x,1.-aQ.y),2.).rgb,textureLod(mask,vec2(aQ.x,1.-aQ.y),2.).r):vec4(0.); Z=p.z*4.; P=up(aI.xyz)+p; U=vec2(aQ.x,1.-aQ.y); T=aC; hot=aK.w/255.; gl_Position=VP*vec4(P,1.); }`, `
in vec3 P,N; in vec2 U; in float Z; in vec4 Q; flat in vec4 T; flat in float hot; out vec4 o; uniform sampler2D wear,mask; uniform float top,lod;
void main(){ bool lo=lod>2.5; float al=lo?Q.a:texture(mask,U).r; if(lod<.5&&al<.24) discard; float cl=clamp((al-.52)*2.2,0.,1.); vec3 V=eye-P,n=normalize(N),a=lin(lo?Q.rgb:texture(wear,U).rgb); float d=length(V),l=clamp(dot(a,vec3(.2126,.7152,.0722))/top,.22,2.),E=T.a*T.a*2.56,far=smoothstep(45.,130.,d); V/=d; if(dot(n,V)<-.2) n=-n;
  vec3 t=lin(T.rgb),f=vec3(1.,.15,.008)*(.45+.55*l); if(T.r+T.g+T.b>.01) a=mix(a,t*(.25+.75*l),cl); a=mix(a,f,cl*hot); a=mix(a,f*.8,(1.-cl)*hot*far*.6);
  float k=dot(n,SUN),ao=mix(.45,1.,smoothstep(-.1,1.1,Z)),s=sunlit(P,vec3(0,0,1)); vec3 c=a*(E*vec3(.95,1.,1.07)*(.64+.36*n.z)*ao+vec3(.24,.21,.17)*(E*.5+s*.5)*max(-n.z*.5+.3,0.)*ao+SUNC*s*(max(k,0.)*.9+.1*smoothstep(-.45,.5,k)))+E*.05*pow(1.-max(dot(n,V),0.),3.); c=mix(c,f*.8,.3*hot*far);
  o=vec4(lit(c,P),1.); }`);
// 사람 그림자: 움직이는 몸을 해 반대쪽 땅에 눕힌다. 발밑은 그늘에서도 살짝 어둡게
const SHADE = prog(`${BONES} out vec3 P; void main(){ vec3 n=aN,p=body(n),g=up(aI.xyz); g.xy+=p.xy-SUN.xy/SUN.z*max(p.z,0.); g.z+=.018; P=g; gl_Position=VP*vec4(g,1.); gl_Position.z-=.0004*gl_Position.w; }`, `
in vec3 P; out vec4 o; void main(){ float A=.56*sunlit(P,vec3(0,0,1)); if(A<.01) discard; o=vec4(vec3(1.-A)*vec3(1.,1.03,1.1),1.); }`);
const FEET = prog(`in vec2 aP; in vec4 aI; out float A; void main(){ vec3 g=up(aI.xyz); g.xy+=aP*aI.w*.42; g.z+=.014; A=dot(aP,aP)<.1?.42*min(1.,aI.w*5.):0.; gl_Position=VP*vec4(g,1.); gl_Position.z-=.0003*gl_Position.w; }`, `
in float A; out vec4 o; void main(){ o=vec4(vec3(1.-A*A*2.),1.); }`);
// 달리는 것: 롤러코스터·리프트·모노레일. 자리와 방향만 매번 보낸다
const RIDE = prog(`in vec3 aP; in vec4 aC; in vec3 aN; in vec3 aI; in vec3 aJ; in vec4 aK; out vec3 P,C,N; out float D; void main(){ vec3 f=normalize(aJ),r=normalize(cross(vec3(0,0,1),f)),u=cross(f,r); P=aI+f*aP.x+r*aP.y+u*aP.z; P=up(P); N=f*aN.x+r*aN.y+u*aN.z; C=lin(aC.a>.5?aK.rgb:aC.rgb); D=aK.a; gl_Position=VP*vec4(P,1.); }`, `
in vec3 P,C,N; in float D; out vec4 o; void main(){ if(P.z<clipZ) discard; vec3 V=normalize(eye-P),n=normalize(N); if(dot(n,V)<-.05) n=-n; vec3 R=reflect(-V,n); float s=sunlit(P,n)*max(dot(n,SUN),0.),fr=pow(1.-max(dot(n,V),0.),5.); vec3 E=vec3(.40,.44,.50)*(.62+.38*n.z)*(D>.5?1.:.9); o=vec4(lit(C*(E+SUNC*s)+heaven(R)*(.05+.6*fr)*.55+vec3(1.,.94,.84)*s*2.*pow(max(dot(R,SUN),0.),90.),P),1.); }`);
// 그림자 지도에 넣기
const CAST = prog(`in vec3 aP; void main(){ vec4 q=M*vec4(aP/256.,1.); q.xyz=up(q.xyz); gl_Position=VP*q; }`, `void main(){}`), CASTLEAF = prog(`${SOW} out vec2 U; out float K; void main(){ vec3 n; vec3 p=plant(n); U=vec2(aQ.x,1.-aQ.y); K=aN.w*127.; gl_Position=VP*vec4(p,1.); }`, `in vec2 U; in float K; uniform sampler2D cutout; void main(){ if(K>60.&&texture(cutout,U).r<.42) discard; }`), CASTRIDE = prog(`in vec3 aP; in vec3 aI; in vec3 aJ; void main(){ vec3 f=normalize(aJ),r=normalize(cross(vec3(0,0,1),f)),u=cross(f,r); gl_Position=VP*vec4(aI+f*aP.x+r*aP.y+u*aP.z,1.); }`, `void main(){}`);
const FULL = `out vec2 uv; void main(){ uv=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; gl_Position=vec4(uv*2.-1.,1.,1.); }`;
// 바탕: 촬영대 위에 올려놓은 모형. 종이 바닥에 받침의 그림자
const PAPER = prog(FULL, `in vec2 uv; out vec4 o; uniform mat4 inv; uniform vec4 box; void main(){ vec4 a=inv*vec4(uv*2.-1.,-1.,1.),b=inv*vec4(uv*2.-1.,1.,1.); vec3 p=a.xyz/a.w,d=normalize(b.xyz/b.w-p); vec3 top=vec3(.925,.93,.935),c=top; float k=.5;
  if(d.z<-.001){ float t=(-3.62-p.z)/d.z; vec3 q=p+d*t; vec2 m=(box.xy+box.zw)*.5,h=(box.zw-box.xy)*.5,s=-SUN.xy/SUN.z*1.8,e=abs(q.xy-m-s)-h-abs(s)*.6,e2=abs(q.xy-m)-h; float ds=length(max(e,0.))+min(max(e.x,e.y),0.),da=length(max(e2,0.)); float sh=1.-smoothstep(-1.5,3.4,ds),ao=exp(-da*.16),fog=smoothstep(150.,520.,t); c=mix(vec3(.86,.866,.872)*(1.-.34*sh)*(1.-.24*ao),top,fog); }
  o=vec4(c,k); }`);
const DEEP = `uniform sampler2D depth; uniform vec2 near_; float far_(vec2 u){ float d=texture(depth,u).r; return d>=.99999?1e5:2.*near_.x*near_.y/(near_.x+near_.y-(d*2.-1.)*(near_.y-near_.x)); }
uniform vec2 dof; float coc(float z){ return z>9e4?0.:clamp((1.-dof.x/z)*dof.y,-1.,1.); }
`;
const HALF = prog(FULL, `in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 px; ${DEEP} void main(){ vec4 a=texture(src,uv+px*vec2(.5,.5)),b=texture(src,uv+px*vec2(-.5,.5)),c=texture(src,uv+px*vec2(.5,-.5)),d=texture(src,uv-px*.5); o=vec4((a+b+c+d).rgb*.25,coc(far_(uv))*.5+.5); }`);
const BLUR = prog(FULL, `in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float rad; void main(){ vec4 c=texture(src,uv); float r0=abs(c.a*2.-1.); vec3 s=c.rgb; float w=1.; for(int i=1;i<30;i++){ float r=sqrt(float(i)/30.),a=float(i)*2.39996; vec4 t=texture(src,uv+vec2(cos(a),sin(a))*r*rad*px); float rt=abs(t.a*2.-1.),k=smoothstep(r-.12,r+.06,t.a<c.a?rt:min(rt,r0+.04)); s+=t.rgb*k; w+=k; } o=vec4(s/w,c.a); }`);
// 구석 그늘: 가까이 있는 물체가 가리는 만큼 어둡게
const NOOK = prog(FULL, `in vec2 uv; out vec4 o; uniform vec2 ray,px; uniform float pxu; ${DEEP}
vec3 at(vec2 u,float z){ return vec3((u*2.-1.)*ray*z,-z); }
void main(){ float z=far_(uv); if(z>9e4){ o=vec4(1.); return; } vec3 p=at(uv,z),l=p-at(uv-vec2(px.x,0.),far_(uv-vec2(px.x,0.))),r=at(uv+vec2(px.x,0.),far_(uv+vec2(px.x,0.)))-p,b=p-at(uv-vec2(0.,px.y),far_(uv-vec2(0.,px.y))),t=at(uv+vec2(0.,px.y),far_(uv+vec2(0.,px.y)))-p; vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
  float R=clamp(z*.012,.18,1.),s=min(R*pxu/z,60.),a0=6.283*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))),sum=0.; if(s<1.){ o=vec4(1.); return; } for(int i=0;i<12;i++){ float k=(float(i)+.5)/12.,a=a0+float(i)*2.39996; vec2 u=uv+vec2(cos(a),sin(a))*k*s*px; vec3 v=at(u,far_(u))-p; float d=dot(v,v); sum+=max(dot(v,n)-.012*z*.05-.01,0.)/(d+.02*R)*smoothstep(R*R,R*R*.2,d); }
  o=vec4(clamp(1.-sum*R*.115,0.,1.)); }`);
const LAST = prog(FULL, `in vec2 uv; out vec4 o; uniform sampler2D src,blur,nook; uniform vec2 px; uniform float shade; ${DEEP}
void main(){ vec4 a=texture(src,uv),b=texture(blur,uv); float z=far_(uv),k=smoothstep(.12,.5,max(abs(coc(z)),abs(b.a*2.-1.)*.75)); if(shade>0.){ float s=0.,w=0.; for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++){ vec2 u=uv+(vec2(x,y)-.5)*px*2.; float g=exp(-abs(far_(u)-z)/(z*.01+.05)*2.)+1e-4; s+=texture(nook,u).r*g; w+=g; } s=mix(1.,s/w,shade); a.rgb*=mix(vec3(s),vec3(1.),.35*a.g*a.g); b.rgb*=mix(vec3(s),vec3(1.),.35*a.g*a.g); }
  vec3 c=mix(a.rgb,b.rgb,k); c=mix(c,c*c*(3.-2.*c),.14); c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; o=vec4(c,1.); }`);

/* ── 버퍼와 그림 ── */
const buf = (data, kind = gl.ARRAY_BUFFER, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(kind, b); gl.bufferData(kind, data, use); return b; };
const vao = (list, index) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); for (const [b, loc, n, type, norm, stride, off, div] of list) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, norm, stride, off); if (div) gl.vertexAttribDivisor(loc, 1); } if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bindVertexArray(null); return v; };
const {FLOAT, SHORT, BYTE, UNSIGNED_BYTE:U8, UNSIGNED_SHORT:U16, UNSIGNED_INT:U32} = gl, aniso = gl.getExtension('EXT_texture_filter_anisotropic');
async function unzip(s) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
async function picture(src, max) { const i = new Image(); i.src = src; await i.decode(); const w = Math.min(i.width, max), b = await createImageBitmap(i, {imageOrientation:'flipY', ...(w < i.width ? {resizeWidth:w, resizeHeight:Math.round(i.height * w / i.width), resizeQuality:'high'} : {})}), t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, U8, b); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); b.close(); return t; }

// 달리는 것의 모양: 둥글게 이어 만든 몸통과 돌려 만든 것. 색이 없으면 그때 받는 색
const hull = (list, c, o = {}) => { const v = [], n = o.n || 14, e = o.e || 3.2, P = list.map(([x, w, a, b]) => Array.from({length:n + 1}, (_, i) => { const t = i / n * TAU, s = q => Math.sign(q) * Math.abs(q) ** (2 / e); return [x, w * s(Math.cos(t)), (a + b) / 2 + (b - a) / 2 * s(Math.sin(t))]; })), at = (i, j) => { const u = P[Math.min(P.length - 1, i + 1)][j].map((q, k) => q - P[Math.max(0, i - 1)][j][k]), w = P[i][(j + 1) % n].map((q, k) => q - P[i][(j + n - 1) % n][k]), m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...m) || 1; return m.map(q => -q / l * (o.flip ? -1 : 1)); }, put = (p, m) => v.push(...p, ...m, ...(c || [1, 1, 1]), c ? 0 : 1);
  for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < n; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) put(P[i + a][j + b], at(i + a, j + b)); for (const [i, s] of [[0, -1], [P.length - 1, 1]]) { const m = [P[i][0][0], 0, (list[i][2] + list[i][3]) / 2]; for (let j = 0; j < n; j++) for (const p of [m, P[i][j], P[i][j + 1]]) put(p, [s, 0, 0]); } return v; };
const spun = (prof, c, n = 16, cz = 0, cx = 0, cy = 0) => { const v = []; for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < n; j++) { const col = typeof c === 'function' ? c(j, i) : c; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const [r, z] = prof[i + a], t = (j + b) / n * TAU, d = [prof[Math.min(prof.length - 1, i + a + 1)], prof[Math.max(0, i + a - 1)]], dr = d[0][0] - d[1][0], dz = d[0][1] - d[1][1], l = Math.hypot(dr, dz) || 1; v.push(cx + r * Math.cos(t), cy + r * Math.sin(t), cz + z, dz / l * Math.cos(t), dz / l * Math.sin(t), -dr / l, ...(col || [1, 1, 1]), col ? 0 : 1); } } return v; };
const cube = list => { const v = []; for (const [cx, cy, cz, sx, sy, sz, c] of list) for (const [n, u, w] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]], [[0, 1, 0], [-1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) v.push(...[0, 1, 2].map(i => [cx, cy, cz][i] + [sx, sy, sz][i] / 2 * (n[i] + a * u[i] + b * w[i])), ...n, ...(c || [1, 1, 1]), c ? 0 : 1); return v; };
const DARK = [.09, .1, .11], STEEL = [.62, .64, .66], made = (...a) => { const v = a.flat(); return {b:buf(new Float32Array(v)), n:v.length / 10}; }, ball = (r, n, f = 1) => Array.from({length:n + 1}, (_, i) => { const t = i / n * Math.PI; return [r * Math.sin(t), -r * f * Math.cos(t)]; });
const SHAPE = {
  car:made(hull([[-.29, .11, .05, .16], [-.27, .15, .03, .2], [-.1, .165, .02, .185], [.12, .165, .02, .18], [.24, .15, .03, .2], [.29, .10, .06, .15]], 0), cube([[-.22, .085, .24, .045, .13, .2, DARK], [-.22, -.085, .24, .045, .13, .2, DARK], [-.01, .085, .23, .045, .13, .18, DARK], [-.01, -.085, .23, .045, .13, .18, DARK], [.19, 0, .215, .02, .27, .02, STEEL], [-.03, 0, .2, .02, .27, .02, STEEL]]), ...[-.17, .17].flatMap(x => [-.15, .15].map(y => hull([[x - .04, .02, -.05, .03], [x + .04, .02, -.05, .03]], DARK, {n:8}).map((q, i) => i % 10 === 1 ? q + y : q)))),
  chair:made(cube([[0, 0, -.42, .022, .022, .84, STEEL], [0, 0, -.845, .13, .6, .018, [.75, .74, .7]], [-.075, 0, -.74, .016, .6, .17], [.1, 0, -.7, .014, .6, .014, STEEL], [.02, -.29, -.76, .2, .014, .014, STEEL], [.02, .29, -.76, .2, .014, .014, STEEL], [-.03, .29, -.42, .014, .014, .84, STEEL], [-.03, -.29, -.42, .014, .014, .84, STEEL], [-.03, 0, -.01, .02, .6, .02, STEEL]])),
  cabin:made(hull([[-.47, .15, .1, .5], [-.44, .2, .06, .56], [0, .215, .05, .58], [.44, .2, .06, .56], [.47, .15, .1, .5]], 0, {e:4}), hull([[-.45, .204, .27, .47], [0, .2185, .27, .47], [.45, .204, .27, .47]], [.05, .06, .07], {e:9}), cube([[0, 0, .03, .6, .16, .1, DARK], ...[-.3, -.1, .1, .3].map(x => [x, 0, .37, .022, .441, .22])])),
  basket:made(cube([[0, 0, -1.45, .26, .26, .2, [.36, .24, .14]], [0, 0, -1.345, .29, .29, .03, [.22, .14, .08]], ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * .12, y * .12, -1.1, .012, .012, .5, DARK])]), spun([[.12, -.93], [.2, -.86], [.34, -.7], [.46, -.5], [.52, -.28], [.525, -.12], [.47, .04], [.36, .17], [.2, .26], [0, .29]], (j, i) => j % 4 < 2 ? 0 : [.92, .89, .82], 24)),
};
const RIDES = buf(16384, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW), rideVao = Object.fromEntries(Object.entries(SHAPE).map(([k, s]) => [k, vao([[s.b, 0, 3, FLOAT, false, 40, 0], [s.b, 3, 3, FLOAT, false, 40, 12], [s.b, 1, 4, FLOAT, false, 40, 24], [RIDES, 4, 3, FLOAT, false, 40, 0, 1], [RIDES, 5, 3, FLOAT, false, 40, 12, 1], [RIDES, 6, 4, FLOAT, false, 40, 24, 1]])]));
// 길을 따라 도는 시간표. 오르막은 체인으로 천천히, 꼭대기부터는 떨어진 만큼 빨라진다
function rail(pts, o = {}) { const n = pts.length, S = [0]; let top = 0; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(...[0, 1, 2].map(k => pts[i][k] - pts[i - 1][k]))); if (!o.even) pts.forEach((p, i) => { if (p[2] > pts[top][2]) top = i; }); const T = [0]; for (let i = 1; i < n; i++) { const v = o.even || (i <= top ? o.lift || 1.3 : Math.sqrt((o.slow || 1.1) ** 2 + 2 * (o.g || 1.5) * Math.max(0, pts[top][2] - (pts[i][2] + pts[i - 1][2]) / 2))); T.push(T[i - 1] + (S[i] - S[i - 1]) / v); }
  const find = (A, v) => { let a = 0, b = n - 1; while (b - a > 1) { const m = a + b >> 1; A[m] <= v ? a = m : b = m; } return [a, (v - A[a]) / (A[a + 1] - A[a] || 1)]; }; return {len:S[n - 1], T:T[n - 1], when(t) { const [i, f] = find(T, mod(t, T[n - 1])); return mix(S[i], S[i + 1], f); }, at(s) { const [i, f] = find(S, mod(s, S[n - 1])), p = pts[i], q = pts[i + 1], r = pts[i + 2 < n ? i + 2 : 1], o_ = pts[i ? i - 1 : n - 2], d = [0, 1, 2].map(k => mix(q[k] - o_[k], r[k] - p[k], f)); return [[0, 1, 2].map(k => mix(p[k], q[k], f)), d]; }}; }

/* ── 재질과 그림자 지도 ── */
const S_ = {};
async function skins() {
  await script('geo/skin.js'); const n = SKINS.size.length; S_.size = new Float32Array(17).fill(1); S_.size.set(SKINS.size);
  const stack = async src => { const i = new Image(); i.src = src; await i.decode(); const t = gl.createTexture(), q = small ? 256 : 512; gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(q) + 1, gl.RGBA8, q, q, n); for (let k = 0; k < n; k++) { const b = await createImageBitmap(i, 0, k * 512, 512, 512, {resizeWidth:q, resizeHeight:q, resizeQuality:'high'}); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, q, q, 1, gl.RGBA, U8, b); b.close(); } gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; };
  [S_.matC, S_.matN, S_.leaf, S_.cut] = await Promise.all([stack(SKINS.color), stack(SKINS.bump), picture(SKINS.leaf, 4096), picture(SKINS.cut, 4096)]); for (const k of [S_.leaf, S_.cut]) { gl.bindTexture(gl.TEXTURE_2D, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 6); } for (const k of ['color', 'bump', 'leaf', 'cut']) SKINS[k] = 0;
}
const mapOf = w => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, w); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); return {t, f, w}; };
const lite = Math.min(screen.width, screen.height) < 600, MAPS = {far:mapOf(lite ? 1024 : 2048), near:mapOf(lite ? 2048 : 4096), move:mapOf(lite ? 1024 : 2048)};
const LX = (l => [-SUN[1] / l, SUN[0] / l, 0])(Math.hypot(SUN[0], SUN[1])), LY = [SUN[1] * LX[2] - SUN[2] * LX[1], SUN[2] * LX[0] - SUN[0] * LX[2], SUN[0] * LX[1] - SUN[1] * LX[0]], dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sunBox = (c, R, w) => { const D = 120, t = 2 * R / w, x = Math.round(dot3(c, LX) / t) * t, y = Math.round(dot3(c, LY) / t) * t; return new Float32Array([LX[0] / R, LY[0] / R, -SUN[0] / D, 0, LX[1] / R, LY[1] / R, -SUN[1] / D, 0, LX[2] / R, LY[2] / R, -SUN[2] / D, 0, -x / R, -y / R, 0, 1]); };
const STILL = ['ext', 'int', 'ice', 'ground'], STEPS = [7, 10, 15, 22, 33, 50, 82]; let farOf = '', nearOf = '', reach = 82;
function castShadows(A, mats, cars) {
  const want = clamp(view.dist * view.fit * .55, 7, 82), go = STEPS.find(r => r >= want) || 82; if (want > reach || go < reach && want < go * .92) reach = go; const step_ = reach * .16, c = reach > 60 ? [0, 2, 2] : view.at.map(v => Math.round(v / step_) * step_), SF = sunBox([0, 2, 2], 82, MAPS.far.w), SN = sunBox(c, reach, MAPS.near.w), rising = grow < 1;
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 2.5); const on = m => { gl.bindFramebuffer(gl.FRAMEBUFFER, m.f); gl.viewport(0, 0, m.w, m.w); gl.clear(gl.DEPTH_BUFFER_BIT); };
  const still = (m, S, fine) => { on(m); const Q = {VP:S, eye:[0, 0, 0], dir:[0, 0, 1], clip:-99}; use(CAST, Q); gl.bindVertexArray(A.hard); for (const k of STILL) part(A, k); use(CASTLEAF, Q); gl.disable(gl.CULL_FACE); grove(A, fine ? 0 : 1); };
  const a = A.key + rising * grow, b = a + SN.join(); if (reach < 60 && farOf !== a) { still(MAPS.far, SF); farOf = a; } if (nearOf !== b) { still(MAPS.near, SN, reach < 40); nearOf = b; }
  on(MAPS.move); const Q = {VP:SN, eye:[0, 0, 0], dir:[0, 0, 1], clip:-99}, u = use(CAST, Q); gl.bindVertexArray(A.hard); for (const k in mats) { gl.uniformMatrix4fv(u.M, false, mats[k]); part(A, k); } use(CASTRIDE, Q); for (const k in cars) rideDraw(k, cars[k]);
  gl.disable(gl.POLYGON_OFFSET_FILL); return {SF, SN};
}
function rideDraw(k, L) { const n = L.length / 10; if (!n) return; gl.bindBuffer(gl.ARRAY_BUFFER, RIDES); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(L)); gl.bindVertexArray(rideVao[k]); gl.drawArraysInstanced(gl.TRIANGLES, 0, SHAPE[k].n, n); }

/* ── 공원 하나를 그래픽 카드에 올린다 ── */
const small = Math.min(screen.width, screen.height) < 600, parks = {};
const TALL = {tree:2.1, maple:2.1, ball:1, tall:2.7, palm:2.3, bed:.24, lamp:1.35, umb:.66, car:.6};
// 화면에 들어오는 나무만 골라, 크게 보이면 자세한 것·작게 보이면 가벼운 것으로 나눈다
function sow(A, M) {
  const big = (small ? 90 : 62) * (2 * Math.tan(FOV / 2)) / FB.h; for (const p of A.plants) { const c = p.cnt; c[0] = c[1] = 0; const {at, W, pick, tall} = p; for (let i = 0, o = 0; i < p.n; i++, o += 7) { const x = at[o], y = at[o + 1], z = at[o + 2], h = at[o + 3] * tall, w = M[3] * x + M[7] * y + M[11] * z + M[15], m = h * 1.1; if (w < -m || Math.abs(M[0] * x + M[4] * y + M[8] * z + M[12]) > w + m * M_x + .5 || Math.abs(M[1] * x + M[5] * y + M[9] * z + M[13]) > w + m * M_y * 1.3 + .5) continue; const l = h / Math.max(w, .1) > big ? 0 : 1, d = pick[l], e = c[l]++ * 7; for (let j = 0; j < 7; j++) d[e + j] = W[o + j]; }
    for (const l of [0, 1]) if (c[l]) { gl.bindBuffer(gl.ARRAY_BUFFER, p.live[l]); gl.bufferData(gl.ARRAY_BUFFER, p.n * 28, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pick[l], 0, c[l] * 7); } }
}
const grove = (A, how) => { for (const p of A.plants) for (const l of how === 'seen' ? [0, 1] : [how]) { const n = how === 'seen' ? p.cnt[l] : p.n, m = l ? p.far : p.near; if (!n) continue; gl.bindVertexArray(how === 'seen' ? p.seen[l] : p.whole[l]); gl.drawElementsInstanced(gl.TRIANGLES, m.count, U16, 0, n); stats += m.count / 3 * n; } };
async function build(key) {
  const J = PARK[key], A = {J, key, tags:J.tags, box:J.box}, raw = await unzip(J.geo), n = J.nv, m = J.ni, V = new ArrayBuffer(n * 24), s = new Int16Array(V), b = new Uint8Array(V);
  [0, 1, 2, 4, 5].forEach((at, k) => { const a = new Int16Array(raw, k * n * 2, n); for (let i = 0; i < n; i++) s[i * 12 + at] = a[i]; }); [12, 13, 14, 16, 17, 18, 6, 7, 20, 21, 22].forEach((at, k) => { const a = new Uint8Array(raw, n * (10 + k), n); for (let i = 0; i < n; i++) b[i * 24 + at] = a[i]; });
  const d = [0, 1, 2, 3].map(k => new Uint8Array(raw, n * 21 + k * m, m)), I = new Uint32Array(m); for (let i = 0, q = 0; i < m; i++) I[i] = q = q + (d[0][i] | d[1][i] << 8 | d[2][i] << 16 | d[3][i] << 24) | 0;
  const vb = buf(V), ib = buf(I, gl.ELEMENT_ARRAY_BUFFER); A.hard = vao([[vb, 0, 3, SHORT, false, 24, 0], [vb, 6, 2, U8, false, 24, 6], [vb, 7, 2, SHORT, false, 24, 8], [vb, 3, 3, BYTE, true, 24, 12], [vb, 1, 3, U8, true, 24, 16], [vb, 2, 3, U8, true, 24, 20]], ib);
  [A.color, A.light, A.kind] = await Promise.all([picture(J.color, small ? 2048 : 4096), picture(J.light, 4096), picture(J.kind, 4096)]); gl.bindTexture(gl.TEXTURE_2D, A.kind); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  A.plants = [];
  const shape = async p => { const r = await unzip(p.d), n = p.n, f = new Uint8Array(r), D = new Uint8Array(n * 20), copy = (from, size, to) => { for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) D[i * 20 + to + j] = f[n * from + i * size + j]; }; copy(0, 6, 0); copy(6, 4, 6); copy(10, 3, 10); copy(13, 3, 14); copy(16, 1, 17); for (let i = 0; i < n; i++) { const m = f[n * 17 + i]; D[i * 20 + 13] = m > 200 ? 129 : m; } return {g:buf(D), x:buf(new Uint16Array(r.slice(n * 18)), gl.ELEMENT_ARRAY_BUFFER), count:p.t}; };
  for (const k in J.inst) {
    const t = J.inst[k], N = t.n, q = new Uint8Array(await unzip(t.d)), W_ = new Uint32Array(N * 7), B = new Uint8Array(W_.buffer), at = new Float32Array(W_.buffer), tall = TALL[k] || 1; for (let i = 0; i < N; i++) { for (let j = 0; j < 20; j++) B[i * 28 + j] = q[i * 20 + j]; for (let j = 0; j < 3; j++) { B[i * 28 + 20 + j] = q[N * 20 + i * 3 + j]; B[i * 28 + 24 + j] = q[N * 23 + i * 3 + j]; } }
    const near = await shape(J.protos[k]), far = J.protos[k + '_'] ? await shape(J.protos[k + '_']) : near, set = (m, b) => vao([[m.g, 0, 3, SHORT, true, 20, 0], [m.g, 7, 2, U16, true, 20, 6], [m.g, 3, 4, BYTE, true, 20, 10], [m.g, 1, 4, U8, true, 20, 14], [b, 4, 4, FLOAT, false, 28, 0, 1], [b, 5, 1, FLOAT, false, 28, 16, 1], [b, 6, 3, U8, true, 28, 20, 1], [b, 2, 3, U8, true, 28, 24, 1]], m.x), all = buf(W_), live = [0, 1].map(() => buf(N * 28, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW));
    A.plants.push({n:N, W:W_, at, tall, pick:[new Uint32Array(N * 7), new Uint32Array(N * 7)], live, near, far, whole:[set(near, all), set(far, all)], seen:[set(near, live[0]), set(far, live[1])], cnt:[0, 0]});
  }
  { const c = J.crowd, r = await unzip(c.d), P = new Int16Array(r, 0, c.n * 6), a = new Uint8Array(r, c.n * 12, c.n), b = new Uint8Array(r, c.n * 13, c.n); A.crowd = cast(c.n, i => [...[0, 1, 2, 3, 4, 5].map(k => P[i * 6 + k] / 256), a[i], b[i], i / c.n, -1], key.length); }
  { const c = J.counted, r = await unzip(c.d), f = new Float32Array(r, 0, c.n * 4), g = new Uint8Array(r, c.n * 16, c.n), l = new Uint8Array(r, c.n * 17, c.n); A.counted = cast(c.n, i => { const [x, y, z, h] = f.subarray(i * 4, i * 4 + 4); return [x, y, z, x + .045 * Math.cos(h), y + .045 * Math.sin(h), z, l[i], l[i], 0, g[i]]; }, 77); }
  A.roads = Object.fromEntries(Object.entries(J.routes).filter(([, v]) => v.length > 1).map(([k, v]) => [k, rail(v, {tx:{lift:1.6, g:2.2, slow:1.4}, x:{lift:1.2, g:1.7}, comet:{lift:2, slow:2}, revo:{lift:1.1, g:1.5}, atl:{lift:1.2, g:1.6}, lift:{even:.62}, mono:{even:.9}, balloon:{even:.42}, bus:{even:.8}, lane:{even:.34}}[k])]));
  PARK[key] = null; delete A.J; A.routes = J.routes; A.skate = J.skate; return parks[key] = A;
}

/* ── 움직이는 것 ── */
const CYCLE = {   // 태그마다 지금의 자리
  lotte:t => ({spin:about([17.9, -10.4, 0], turn(2, t * 1.4)), drop:move(0, 0, 13.3 * (k => k < .5 ? io(k / .5) : k < .66 ? 1 : k < .72 ? 1 - ((k - .66) / .06) ** 2 * .86 : k < .8 ? .14 * (1 - io((k - .72) / .08)) : 0)(mod(t, 19) / 19)), bungee:move(0, 0, 3.4 + 3.3 * Math.sin(t * .9) * (.6 + .4 * Math.sin(t * .23))), swing:mul(about([-9.4, -21.8, 7.02], turn(0, Math.sin(t * 1.05) * 1.15 * (.55 + .45 * Math.sin(t * .13)))), about([-9.4, -21.8, 0], turn(2, t * .9))), boat:move(.12 * Math.sin(t * .31), .08 * Math.cos(t * .24), .02 * Math.sin(t * 1.2)), mill:about([-24.6, 20, 3.3], turn(1, t * .5)), carousel:about([-27.8, 28.5, 0], turn(2, t * .42)), viking:about([-33, 23, 3.3], turn(1, .72 * Math.sin(t * 1.35)))}),
  ever:(t, A) => { const ride = (s, r, e = .9) => { const [p] = A.roads[r].at(s), [f] = A.roads[r].at(s + e), [b] = A.roads[r].at(s - e); return mul(move(...p), turn(2, Math.atan2(f[1] - b[1], f[0] - b[0]))); }, v = A.routes.viking[0], k = A.routes.rock[0], b = A.roads.bus, l = A.roads.lane; return {carousel:about([9.6, -8.2, 0], turn(2, t * .42)), mill:about(A.routes.mill[0], turn(1, t * .5)), viking:about(v, turn(1, .8 * Math.sin(t * 1.15))), rock:about(k, turn(0, Math.sin(t * .5) * 3.1)), float1:ride(t * .34, 'lane'), float2:ride(t * .34 + l.len / 2, 'lane'), ...Object.fromEntries([0, 1, 2].map(i => ['bus' + i, ride(t * .8 + i * b.len / 3, 'bus')]))}; },
};
const TRAINS = {   // 길 이름: [모양, 줄 수, 한 줄의 칸 수, 칸 사이, 높이, 색들, 바깥인지]
  lotte:{comet:['car', 2, 5, .62, .1, [[.62, .16, .15]], 1], atl:['car', 2, 3, .62, .1, [[.78, .72, .6]], 1], revo:['car', 1, 6, .62, .1, [[.2, .32, .5]], 0], mono:['cabin', 2, 3, .98, .1, [[.86, .85, .8], [.3, .5, .52]], 0], balloon:['basket', 7, 1, 1, -.05, [[.72, .24, .2], [.24, .42, .6], [.84, .64, .22], [.3, .5, .36]], 0]},
  ever:{tx:['car', 2, 8, .62, .1, [[.52, .13, .1]], 1], x:['car', 1, 6, .62, .1, [[.2, .3, .5]], 1], lift:['chair', 32, 1, 1, 0, [[.72, .7, .66]], 1]},
};
function trains(A, t) { const out = {}; for (const k in TRAINS[A.key]) { const r = A.roads[k], [shape, rows, cars, gap, h, col, day] = TRAINS[A.key][k], D = out[shape] ||= []; if (!r) continue; for (let i = 0; i < rows; i++) for (let j = 0, s = r.when(t + i * r.T / rows); j < cars; j++) { const [p, d] = r.at(s - j * gap); if (shape !== 'car') d[2] = 0; D.push(p[0], p[1], p[2] + h, ...d, ...col[(i + (shape === 'cabin' ? j % 2 : 0)) % col.length], day); } } return out; }
// 스케이트 타는 사람: 트랙을 따라 돈다 → [x, y, 보는 쪽, 달리는지]
function skate(A, t) { const [cx, cy, l, r0] = [-9.5, 28.5, 5, 4.3]; return A.skate.map(([u, k, v]) => { const r = r0 * k - .16, L = 4 * l + TAU * r; let q = mod(u * L + (reduce ? 0 : t * v * .62), L), x, y, h; if (q < 2 * l) { x = q - l; y = -r; h = 0; } else if ((q -= 2 * l) < Math.PI * r) { const a = q / r - Math.PI / 2; x = l + r * Math.cos(a); y = r * Math.sin(a); h = a + Math.PI / 2; } else if ((q -= Math.PI * r) < 2 * l) { x = l - q; y = r; h = Math.PI; } else { const a = (q - 2 * l) / r + Math.PI / 2; x = -l + r * Math.cos(a); y = r * Math.sin(a); h = a + Math.PI / 2; } if (!v) h += Math.PI / 2 + Math.sin(u * 90) * .8; else h += Math.sin(t * 2.6 + u * 50) * .16; return [x + cx, y + cy, h, v]; }); }

/* ── 사람 ── */
const F_ = {}, CAP = 16384;   // 인물 24명의 모양·자세·옷. 두 공원이 함께 쓴다
async function dress() {
  await script('geo/folk.js'); const J = FOLKS, n = J.nv, m = J.ni, r = await unzip(J.geo), D = new ArrayBuffer(n * 16), v16 = new Int16Array(D), v8 = new Uint8Array(D), from = new Uint8Array(r);
  for (let k = 0; k < 3; k++) { const a = new Int16Array(r, k * n * 2, n), b = n * (6 + k), w = n * (13 + k); for (let i = 0; i < n; i++) { v16[i * 8 + k] = a[i]; v8[i * 16 + 10 + k] = from[b + i]; v8[i * 16 + 13 + k] = from[w + i]; } }
  for (let k = 0; k < 2; k++) for (let i = 0, a = n * (9 + k * 2); i < n; i++) { v8[i * 16 + 6 + k * 2] = from[a + i * 2]; v8[i * 16 + 7 + k * 2] = from[a + i * 2 + 1]; }
  const d = [0, 1, 2, 3].map(k => new Uint8Array(r, n * 16 + k * m, m)), I = new Uint32Array(m); for (let i = 0, q = 0; i < m; i++) I[i] = q = q + (d[0][i] | d[1][i] << 8 | d[2][i] << 16 | d[3][i] << 24) | 0;
  const p = await unzip(J.pose), K = J.n * J.poses * 22, q4 = new Int16Array(p, 0, K * 4), t3 = new Int16Array(p, K * 8, K * 3), T = new Int16Array(K * 8); for (let i = 0; i < K; i++) { for (let k = 0; k < 4; k++) T[i * 8 + k] = q4[k * K + i]; for (let k = 0; k < 3; k++) T[i * 8 + 4 + k] = t3[k * K + i]; }
  F_.pose = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, F_.pose); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16I, 44, J.n * J.poses, 0, gl.RGBA_INTEGER, SHORT, T); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  [F_.wear, F_.mask] = await Promise.all([picture(J.skin, 4096), picture(J.mask, small ? 1024 : 4096)]); for (const k of [F_.wear, F_.mask]) { gl.bindTexture(gl.TEXTURE_2D, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 5); }
  const g = buf(D), ib = buf(I, gl.ELEMENT_ARRAY_BUFFER), o = [0, 0]; for (let i = 0; i <= 12; i++) o.push(Math.cos(i * TAU / 12), Math.sin(i * TAU / 12)); F_.inst = buf(CAP * 32, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
  F_.vao = vao([[g, 0, 3, SHORT, true, 16, 0], [g, 7, 2, U16, true, 16, 6], [g, 3, 3, BYTE, true, 16, 10], [g, 2, 3, U8, false, 16, 13]], ib); F_.feet = vao([[buf(new Float32Array(o)), 0, 2, FLOAT, false, 0, 0], [F_.inst, 4, 4, FLOAT, false, 32, 0, 1]]);
  for (const k of ['n', 'poses', 'mesh', 'clips', 'stride', 'sec', 'sex', 'tall', 'top']) F_[k] = J[k]; for (const k of ['geo', 'pose', 'skin', 'mask']) J[k] = 0;
}
// 사람마다 겉모습과 버릇을 정한다. 자리와 수는 자료 그대로
const LOOKS = [2, 1.4, 3, 1.5, 3, 1, 3, 2, 1, .7, 1.5, 2, 1, 1.5, 2, 3.5, 3.5, .5, 1, .7, 1.5, 1.5, 1.5, .6], DYE = [[.93, .92, .89], [.16, .17, .2], [.72, .73, .74], [.2, .27, .4], [.84, .78, .67], [.45, .5, .44], [.62, .7, .8], [.8, .68, .68], [.32, .3, .3], [.55, .42, .33], [.9, .87, .74], [.36, .45, .55]].map(c => c.map(v => v * 255 | 0));
const chance = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const IDLE = ['idle_neutral_01', 'idle_neutral_01', 'idle_look_around_01', 'wait', 'idle_look_around_01'];
function person(r) { let k = r() * LOOKS.reduce((a, b) => a + b), who = 0; while ((k -= LOOKS[who]) > 0) who++; const sex = F_.sex[who], q = {who, sex, size:.25 * (.95 + .09 * r()), h:r(), dye:r() < .5 || who === 23 ? DYE[r() * DYE.length | 0] : [0, 0, 0], idle:IDLE[r() * IDLE.length | 0], off:r() * 60}; return q; }
function cast(n, get, seed) {
  const r = chance(seed), all = []; for (let i = 0; i < n; i++) { const [ax, ay, az, bx, by, bz, la, lb, rank, place] = get(i), q = person(r), L = Math.hypot(bx - ax, by - ay); Object.assign(q, {ax, ay, az, bx, by, bz, la:la / 255, lb:lb / 255, rank, place, L, yaw:L > .001 ? Math.atan2(bx - ax, ay - by) : r() * TAU, sp:.2 + .13 * r(), rest:2.4 + 6 * r()}); q.gait = q.sp * 4 < 1.02 ? 'stroll' : 'walk'; q.step = F_.stride[q.sex][q.gait === 'walk' ? 0 : 1] * F_.tall[q.who] / (q.sex ? 1.735 : 1.815) * q.size; q.T = 2 * (L / q.sp + q.rest); q.off *= 3; all.push(q); }
  // 서 있는 두 사람이 가까우면 마주 보고 이야기한다
  const still = all.filter(q => q.L < .01), near = new Map(), of = (x, y) => Math.floor(x * 2.5) * 4096 + Math.floor(y * 2.5); for (const q of still) { const k = of(q.ax, q.ay); near.has(k) ? near.get(k).push(q) : near.set(k, [q]); }
  for (const q of still) if (!q.with) { let best = null, bd = .4; for (const i of [-.4, 0, .4]) for (const j of [-.4, 0, .4]) for (const o of near.get(of(q.ax + i, q.ay + j)) || []) { const d = Math.hypot(o.ax - q.ax, o.ay - q.ay); if (o !== q && !o.with && d < bd && Math.abs(o.az - q.az) < .1) { bd = d; best = o; } } if (best) { q.with = best; best.with = q; for (const [a, b] of [[q, best], [best, q]]) { a.yaw = Math.atan2(b.ax - a.ax, a.ay - b.ay) + (r() - .5) * .5; if (r() < .6) a.idle = 'talk'; } } }
  const cell = q => Math.floor((q.ax + 62) / 8) * 100 + Math.floor((q.ay + 46) / 8), cells = []; all.sort((a, b) => cell(a) - cell(b));
  all.forEach((q, i) => { const c = cell(q); if (!cells.length || cells.at(-1).c !== c) cells.push({c, at:i, n:0, lo:[q.ax, q.ay, q.az], hi:[q.ax, q.ay, q.az]}); const o = cells.at(-1); o.n++; [q.ax, q.ay, q.az].forEach((v, k) => { o.lo[k] = Math.min(o.lo[k], v); o.hi[k] = Math.max(o.hi[k], v); }); }); for (const q of cells) { q.mid = q.lo.map((v, k) => (v + q.hi[k]) / 2); q.r = Math.hypot(...q.lo.map((v, k) => q.hi[k] - v)) / 2 + 3.8; } return {n, all, cells};
}
// 매 장: 보이는 사람만 골라 지금 자리와 자세를 정하고, 인물·자세한 정도끼리 모아 한꺼번에 그린다
const tmp = new ArrayBuffer(CAP * 32), tF = new Float32Array(tmp), tS = new Int16Array(tmp), tB = new Uint8Array(tmp), tW = new Uint32Array(tmp), outW = new Uint32Array(CAP * 8), kindOf = new Uint8Array(CAP); let nF = 0, eyeM = null, pxAt = 0, near2 = 1;
function stand(who, x, y, z, k, q0, q1, q2, q3, fa, fb, m, hot, dye, E) {
  if (nF >= CAP) return; const M = eyeM, w = M[3] * x + M[7] * y + M[11] * z + M[15], X = M[0] * x + M[4] * y + M[8] * z + M[12], Y = M[1] * x + M[5] * y + M[9] * z + M[13], pad = 1.3; if (w < .2 || Math.abs(X) > w + pad * M_x || Y > w + .3 * M_y || Y < -w - pad * M_y) return;
  const px = pxAt / w, l = px > 74 * near2 ? 0 : px > 26 * near2 ? 1 : px > 12.5 * near2 ? 2 : 3, i = nF++, f = i * 8, s = i * 16, b = i * 32; if (l && m > 127) fa = fb;
  tF[f] = x; tF[f + 1] = y; tF[f + 2] = z; tF[f + 3] = k; tS[s + 8] = q0 * 32767; tS[s + 9] = q1 * 32767; tS[s + 10] = q2 * 32767; tS[s + 11] = q3 * 32767; tB[b + 24] = fa; tB[b + 25] = fb; tB[b + 26] = m; tB[b + 27] = hot * 255; tB[b + 28] = dye[0]; tB[b + 29] = dye[1]; tB[b + 30] = dye[2]; tB[b + 31] = E * 255; kindOf[i] = who * 4 + l;
}
let M_x = 1, M_y = 1; const fr = [0, 0, 0], frame = (clip, u) => { const [a, n] = F_.clips[clip]; u = (u - Math.floor(u)) * n; const i = Math.floor(u) % n; fr[0] = a + i; fr[1] = a + (i + 1) % n; fr[2] = (u - Math.floor(u)) * 255; };
const SEC = {walk:0, stroll:1, idle_neutral_01:2, idle_look_around_01:3, talk:4, wait:6, sit:7};
function crowdNow(C, t, counted) {
  const grown = counted ? clamp(filled * 1.6 - .5) : 0;
  for (const c of C.cells) { const m = c.mid, M = eyeM, w = M[3] * m[0] + M[7] * m[1] + M[11] * m[2] + M[15], X = M[0] * m[0] + M[4] * m[1] + M[8] * m[2] + M[12], Y = M[1] * m[0] + M[5] * m[1] + M[9] * m[2] + M[13]; if (w < -c.r || Math.abs(X) > w + c.r * M_x || Math.abs(Y) > w + c.r * M_y) continue;
    for (let i = c.at; i < c.at + c.n; i++) { const p = C.all[i]; let g = counted ? grown : clamp((filled * 1.1 - p.rank) * 12); if (g <= 0) continue; g = 1 - (1 - g) ** 3; let x = p.ax, y = p.ay, z = p.az, yaw = p.yaw, E = p.la; const sec = F_.sec[p.sex];
      if (p.L >= .06) { let u = mod(t + p.off, p.T), back = u >= p.T / 2; if (back) u -= p.T / 2; const go = p.L / p.sp; let k = 1; if (back) yaw += Math.PI;
        if (u < go) { k = u / go; frame(p.gait, u * p.sp / p.step + p.h); const edge = Math.min(u, go - u); if (edge < .28) { const f = fr[2] > 127 ? fr[1] : fr[0]; frame(p.idle, (t + p.off) / sec[SEC[p.idle]]); fr[1] = fr[0]; fr[0] = f; fr[2] = (1 - edge / .28) * 255; } }
        else { const left = p.T / 2 - u; frame(p.idle, (t + p.off) / sec[SEC[p.idle]]); if (left < .9) yaw += Math.PI * io(1 - left / .9); }
        if (back) k = 1 - k; x += (p.bx - x) * k; y += (p.by - y) * k; z += (p.bz - z) * k; E += (p.lb - E) * k; }
      else frame(p.idle, (t + p.off) / sec[SEC[p.idle]]);
      stand(p.who, x, y, z, p.size * g, 0, 0, Math.sin(yaw / 2), Math.cos(yaw / 2), fr[0], fr[1], fr[2], counted ? heat[p.place] : 0, p.dye, E); } }
}
const quatOf = (X, Y, Z) => { const t = X[0] + Y[1] + Z[2]; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4]; } else if (X[0] > Y[1] && X[0] > Z[2]) { const s = Math.sqrt(1 + X[0] - Y[1] - Z[2]) * 2; q = [s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; } else if (Y[1] > Z[2]) { const s = Math.sqrt(1 + Y[1] - X[0] - Z[2]) * 2; q = [(Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]; } else { const s = Math.sqrt(1 + Z[2] - X[0] - Y[1]) * 2; q = [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s]; } return q; };
const SEATS = {car:[[.1, .085, .035], [.1, -.085, .035], [-.11, .085, .035], [-.11, -.085, .035]], chair:[[.03, -.16, -.955], [.03, .14, -.955]]}, RIDERS = [];
function riders(cars, t) { let id = 0; for (const k in SEATS) { const c = cars[k] || []; for (let i = 0; i < c.length; i += 10) { const P = [c[i], c[i + 1], c[i + 2]], l = Math.hypot(c[i + 3], c[i + 4], c[i + 5]) || 1, f = [c[i + 3] / l, c[i + 4] / l, c[i + 5] / l], n = Math.hypot(f[0], f[1]) || 1, r = [-f[1] / n, f[0] / n, 0], u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]], q = quatOf(r, f.map(v => -v), u);
  for (const [a, b, h] of SEATS[k]) { const p = RIDERS[id] ||= person(chance(id * 77 + 5)); id++; frame('sit', (t + p.off) / 5); stand(p.who, ...[0, 1, 2].map(j => P[j] + f[j] * a + r[j] * b + u[j] * h), p.size * grow, ...q, fr[0], fr[1], fr[2], 0, p.dye, .4); } } } }
function skaters(A, t) { const g = clamp(filled * 1.6 - .5); if (g <= 0) return; A.dancers ||= A.skate.map((_, i) => person(chance(i * 31 + 9))); skate(A, t).forEach(([x, y, h, v], i) => { const p = A.dancers[i], yaw = h + Math.PI / 2, a = v ? .16 : 0, c = Math.cos(yaw / 2), s = Math.sin(yaw / 2), e = Math.sin(a / 2), d = Math.cos(a / 2); v ? frame('stroll', t * .42 * v + p.h) : frame(p.idle, t / 4 + p.h); stand(p.who, x, y, -2.95, p.size * g, e * c, e * s, d * s, d * c, fr[0], fr[1], fr[2], heat[0], p.dye, .4); }); }
function people(A, P, cars) {
  nF = 0; eyeM = P.VP; const tan = Math.tan(FOV / 2); M_y = 1 / tan; M_x = M_y * H / W; pxAt = FB.h / (2 * tan) * .44; near2 = small ? 1.5 : 1; crowdNow(A.counted, clock, 1); crowdNow(A.crowd, clock, 0); if (A.skate.length) skaters(A, clock); riders(cars, clock); if (!nF) return;
  const N = F_.n * 4, at = new Int32Array(N + 1); for (let i = 0; i < nF; i++) at[kindOf[i] + 1]++; for (let i = 0; i < N; i++) at[i + 1] += at[i]; const put = at.slice(); for (let i = 0; i < nF; i++) { let o = put[kindOf[i]]++ * 8, f = i * 8; for (let k = 0; k < 8; k++) outW[o + k] = tW[f + k]; }
  gl.bindBuffer(gl.ARRAY_BUFFER, F_.inst); gl.bufferData(gl.ARRAY_BUFFER, CAP * 32, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, outW, 0, nF * 8);
  const each = (u, down) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, F_.pose); gl.uniform1i(u.pose, 0); gl.bindVertexArray(F_.vao); gl.bindBuffer(gl.ARRAY_BUFFER, F_.inst); for (let k = 0; k < N; k++) { const n = at[k + 1] - at[k]; if (!n) continue; const who = k >> 2, l = Math.min(3, (k & 3) + down), [i, c] = F_.mesh[k - (k & 3) + l], o = at[k] * 32; gl.uniform1i(u.row, who * F_.poses); gl.uniform1f(u.lod, l); u.top && gl.uniform1f(u.top, F_.top[who]);
    for (const [loc, size, type, norm, off] of [[4, 4, FLOAT, false, 0], [5, 4, SHORT, true, 16], [6, 4, U8, false, 24], [1, 4, U8, true, 28]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, norm, 32, o + off); gl.vertexAttribDivisor(loc, 1); } gl.drawElementsInstanced(gl.TRIANGLES, c, U32, i * 4, n); stats += c / 3 * n; } };
  let u = use(FOLK, P); bind(1, F_.wear); bind(2, F_.mask); gl.uniform1i(u.wear, 1); gl.uniform1i(u.mask, 2); each(u, 0);
  gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFuncSeparate(gl.ZERO, gl.SRC_COLOR, gl.ZERO, gl.ONE); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); each(use(SHADE, P), 1); gl.disable(gl.STENCIL_TEST);
  use(FEET, P); gl.bindVertexArray(F_.feet); gl.drawArraysInstanced(gl.TRIANGLE_FAN, 0, 14, nF); gl.disable(gl.BLEND); gl.depthMask(true);
}

/* ── 화면 크기에 맞춘 그림판 ── */
let W = 1, H = 1, dpr = 1, FB = null, quality = 1, wide = true;
const MS = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
function target(w, h, ms, depth) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); const o = {f, w, h, junk:[]}, rb = fmt => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, fmt, w, h); o.junk.push(r); return r; }; if (ms) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb(gl.RGBA8)); else { o.t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0); } if (depth === 2) { o.d = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o.d); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH24_STENCIL8, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.TEXTURE_2D, o.d, 0); return o; } if (depth) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, rb(gl.DEPTH24_STENCIL8)); return o; }
function size() { const b = stage.getBoundingClientRect(); W = Math.max(1, b.width); H = Math.max(1, b.height); wide = innerWidth > 820; dpr = Math.min(devicePixelRatio || 1, 2) * quality; const w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr)); if (FB && FB.w === w && FB.h === h) return; if (FB) for (const o of Object.values(FB.all)) { gl.deleteFramebuffer(o.f); o.t && gl.deleteTexture(o.t); o.d && gl.deleteTexture(o.d); o.junk.forEach(r => gl.deleteRenderbuffer(r)); } cv.width = w; cv.height = h; const w2 = w >> 1, h2 = h >> 1; FB = {w, h, all:{main:target(w, h, MS, 1), flat:target(w, h, 0, 2), nook:target(w2, h2, 0), mirror:target(w2, h2, 0, 1), half:target(w2, h2, 0), blur:target(w2, h2, 0)}}; }

/* ── 카메라 ── */
const FOV = 26 * Math.PI / 180; let view = {at:[0, 0, 0], yaw:0, pitch:35, dist:180}, flight = null, open = 0, wantOpen = 0, key = 'lotte', chosen = -1;
const fit = () => { const a = W / H; return a > 1.35 ? 1 : a > 1 ? 1.35 / a : 1.35 / Math.sqrt(a); };
const eyeOf = v => { const y = v.yaw * Math.PI / 180, p = v.pitch * Math.PI / 180, d = v.dist * v.fit; return [v.at[0] + d * Math.sin(y) * Math.cos(p), v.at[1] - d * Math.cos(y) * Math.cos(p), v.at[2] + d * Math.sin(p)]; };
const near180 = (a, b) => b - Math.round((b - a) / 360) * 360;
function fly(to, o = 0, sec = 3) { const d = to.view; wantOpen = o; flight = {t:0, sec:reduce ? 0 : sec, a:{...view, at:[...view.at]}, b:{at:[...to.at], yaw:near180(view.yaw, d[0]), pitch:d[1], dist:d[2]}, high:Math.hypot(...[0, 1].map(i => to.at[i] - view.at[i]))}; }

/* ── 그리기 ── */
const heat = [1, 1, 1];   // 장소마다 주황의 세기
let clock = 0, grow = 0, filled = 0, shownPeople = 0, last = 0, stats = 0, lagN = 0, lagS = 0, fixed = false, VP, EYE, INV;
const use = (p, P) => { gl.useProgram(p.p); const u = p.u; u.VP && gl.uniformMatrix4fv(u.VP, false, P.VP); u.M && gl.uniformMatrix4fv(u.M, false, ID); u.eye && gl.uniform3fv(u.eye, P.eye); u.cam && gl.uniform4f(u.cam, ...P.dir, 0); u.time && gl.uniform1f(u.time, clock); u.grow && gl.uniform1f(u.grow, grow); u.clipZ && gl.uniform1f(u.clipZ, P.clip); u.dof && gl.uniform2f(u.dof, P.focus, P.dof); for (const k in UNIT) u[k] && gl.uniform1i(u[k], UNIT[k]); u.SF && gl.uniformMatrix4fv(u.SF, false, P.SF); u.SN && gl.uniformMatrix4fv(u.SN, false, P.SN); u['size[0]'] && gl.uniform1fv(u['size[0]'], S_.size); return u; }, UNIT = {sunFar:4, sunNear:5, sunMove:6, matC:7, matN:8, leaf:9, cutout:10};
const bind = (i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }, part = (A, k) => { const r = A.tags[k]; if (r) { gl.drawElements(gl.TRIANGLES, r[1], U32, r[0] * 4); stats += r[1] / 3; } };
function solid(A, P, mats, cars, mirror) {
  const roofX = open > .001 ? mix(-62, 40, io(open)) : 0, indoor = !mirror && A.key === 'lotte';
  let u = use(HARD, P); gl.bindVertexArray(A.hard); gl.uniform1f(u.slide, 0); gl.uniform1f(u.glass, 0); for (const k of indoor ? ['ext', 'int', 'ice'] : ['ext']) part(A, k);
  if (A.tags.roof) { gl.uniform1f(u.slide, open > .001 ? roofX : 0); if (open < .999) part(A, 'roof'); gl.uniform1f(u.slide, 0); }
  for (const k in mats) if (indoor || !['mill', 'carousel', 'viking'].includes(k) || A.key === 'ever') { gl.uniformMatrix4fv(u.M, false, mats[k]); part(A, k); }
  if (!mirror) { u = use(SOIL, P); gl.uniform4f(u.box, ...A.box); bind(0, A.color); bind(1, A.light); bind(2, A.kind); gl.uniform1i(u.color, 0); gl.uniform1i(u.light, 1); gl.uniform1i(u.kind, 2); gl.bindVertexArray(A.hard); part(A, 'ground'); }
  use(PLANT, P); mirror || gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); grove(A, mirror ? 1 : 'seen'); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  use(RIDE, P); for (const k in cars) if (!mirror || k === 'car') rideDraw(k, cars[k]);
}
const full = (p, f, w, h, set) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.useProgram(p.p); set(p.u); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); };
function paint() {
  const A = parks[key]; if (!A || !FB) return; stats = 0; view.fit = fit(); const eye = eyeOf(view), d = view.dist * view.fit, V = look(eye, view.at), dir = [V[2], V[6], V[10]], P = {eye, dir, focus:d, dof:clamp(.5 + (d - 60) / 400, .5, .75), clip:-999, near:Math.max(1, d * .06), far:d + 330, VP:mul(persp(FOV, W / H, Math.max(1, d * .06), d + 330, 0, 0), V)};
  VP = P.VP; EYE = eye; const mats = CYCLE[key](clock, A), cars = trains(A, clock), {main, flat, mirror, half, blur, nook} = FB.all; M_y = 1 / Math.tan(FOV / 2); M_x = M_y * H / W; sow(A, P.VP); Object.assign(P, castShadows(A, mats, cars)); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, S_.matC); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D_ARRAY, S_.matN); bind(4, MAPS.far.t); bind(5, MAPS.near.t); bind(6, MAPS.move.t); bind(9, S_.leaf); bind(10, S_.cut);
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
  const lake = A.tags.water && open < .6, Z = -1.15;
  if (lake) {   // 물에 비친 모습: 물 높이에서 뒤집어 한 번 더
    const F = new Float32Array(ID); F[10] = -1; F[14] = 2 * Z; const Q = {...P, eye:[eye[0], eye[1], 2 * Z - eye[2]], clip:Z + .02, VP:mul(P.VP, F), dof:0}; gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.f); gl.viewport(0, 0, mirror.w, mirror.h); gl.clearColor(.80, .87, .94, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); solid(A, Q, mats, cars, 1);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, main.f); gl.viewport(0, 0, main.w, main.h); gl.clear(gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
  { const u = use(PAPER, P); gl.disable(gl.DEPTH_TEST); gl.uniformMatrix4fv(u.inv, false, invert(P.VP)); gl.uniform4f(u.box, ...A.box); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); }
  solid(A, P, mats, cars, 0);
  if (A.tags.water) { const u = use(LAKE, P); bind(0, mirror.t); gl.uniform1i(u.mirror, 0); gl.uniform2f(u.px, 1 / main.w, 1 / main.h); gl.bindVertexArray(A.hard); part(A, 'water'); }
  // 사람과 그림자. 채울 때는 저마다 정해진 차례에 나타난다
  if (filled > 0) people(A, P, cars);
  if (A.tags.glass && open < .999) { gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); const u = use(HARD, P); gl.uniform1f(u.glass, 1); gl.uniform1f(u.slide, open > .001 ? mix(-62, 40, io(open)) : 0); gl.bindVertexArray(A.hard); part(A, 'glass'); }
  gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, main.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat.f); gl.blitFramebuffer(0, 0, main.w, main.h, 0, 0, main.w, main.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  gl.activeTexture(gl.TEXTURE0); const tex = (u, n, t, i) => { bind(i, t); gl.uniform1i(u[n], i); };
  const deep = u => { tex(u, 'depth', flat.d, 3); gl.uniform2f(u.near_, P.near, P.far); u.dof && gl.uniform2f(u.dof, P.focus, P.dof); }, tan = Math.tan(FOV / 2);
  full(HALF, half.f, half.w, half.h, u => { tex(u, 'src', flat.t, 0); deep(u); gl.uniform2f(u.px, 1 / main.w, 1 / main.h); }); full(BLUR, blur.f, blur.w, blur.h, u => { tex(u, 'src', half.t, 0); gl.uniform2f(u.px, 1 / half.w, 1 / half.h); gl.uniform1f(u.rad, half.h * .0125); });
  if (!lite) full(NOOK, nook.f, nook.w, nook.h, u => { deep(u); gl.uniform2f(u.ray, tan * W / H, tan); gl.uniform2f(u.px, 1 / nook.w, 1 / nook.h); gl.uniform1f(u.pxu, nook.h / (2 * tan)); });
  full(LAST, null, main.w, main.h, u => { tex(u, 'src', flat.t, 0); tex(u, 'blur', blur.t, 1); tex(u, 'nook', nook.t, 2); deep(u); gl.uniform2f(u.px, 1 / main.w, 1 / main.h); gl.uniform1f(u.shade, lite ? 0 : 1); });
  pins(A);
}
function invert(m) { const r = new Float32Array(16), a = [...m], b = [...ID]; for (let i = 0; i < 4; i++) { let p = i; for (let j = i + 1; j < 4; j++) if (Math.abs(a[i * 1 + j * 4]) > Math.abs(a[i + p * 4])) p = j; for (let k = 0; k < 4; k++) { [a[k + i * 4], a[k + p * 4]] = [a[k + p * 4], a[k + i * 4]]; [b[k + i * 4], b[k + p * 4]] = [b[k + p * 4], b[k + i * 4]]; } const d = a[i + i * 4]; for (let k = 0; k < 4; k++) { a[k + i * 4] /= d; b[k + i * 4] /= d; } for (let j = 0; j < 4; j++) if (j !== i) { const f = a[i + j * 4]; for (let k = 0; k < 4; k++) { a[k + j * 4] -= f * a[k + i * 4]; b[k + j * 4] -= f * b[k + i * 4]; } } } r.set(b); return r; }

/* ── 모형 위의 수 표 ── */
const pinBox = $('#pins');
function pins(A) { const put = []; [...pinBox.children].forEach((e, i) => { const p = PARKS[key].places[i]; if (!p) return; const z = p.at[2] + 1.2, q = [0, 1, 3].map(r => VP[r] * p.at[0] + VP[4 + r] * p.at[1] + VP[8 + r] * z + VP[12 + r]), x = (q[0] / q[2] * .5 + .5) * W, y = (.5 - q[1] / q[2] * .5) * H, d = Math.hypot(...p.at.map((v, k) => v - EYE[k])), on = grow > .9 && filled > .75 && chosen !== i && q[2] > 0 && x > 30 && x < W - 150 && y > 110 && y < H - 10 && (view.dist > 110 || (d < view.dist * view.fit * 1.7 && (!p.open || open > .8))); e.classList.toggle('on', on); e.tabIndex = on ? 0 : -1; if (on) put.push({e, x, y, s:44}); });
  put.sort((a, b) => b.y - a.y).forEach((a, i) => { for (const b of put.slice(0, i)) if (Math.abs(a.x - b.x) < 150 && Math.abs(a.y - a.s - b.y + b.s) < 42) a.s = a.y - b.y + b.s + 42; a.e.style.zIndex = put.length - i; a.e.style.setProperty('--s', a.s.toFixed(1) + 'px'); a.e.style.transform = `translate(${a.x.toFixed(1)}px,${a.y.toFixed(1)}px)`; }); }

/* ── 왼쪽 글 ── */
const num = $('#num'), rows = $('#places'); let said = -2, from = 0, to = 0, roll = 1;
const fmt = n => Math.round(n).toLocaleString('ko-KR');
function tell(i, quick) { const p = PARKS[key], q = i < 0 ? {n:p.total, name:p.label, text:p.text, link:p.link} : p.places[i]; chosen = i; from = quick ? 0 : from + (to - from) * io(roll); to = q.n; roll = quick === 'hold' || reduce ? 1 : 0; $('#panel').classList.toggle('seen', i >= 0); $('#what').textContent = q.name; $('#text').textContent = q.text; $('#src').textContent = q.link[0]; $('#src').href = q.link[1]; [...rows.children].forEach((r, k) => k - 1 === i ? r.firstChild.setAttribute('aria-current', 'true') : r.firstChild.removeAttribute('aria-current')); }
function list() { const p = PARKS[key]; rows.replaceChildren(...[{n:p.total, name:'공원 전체'}, ...p.places].map((q, i) => { const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'); n.textContent = fmt(q.n); s.textContent = q.name; b.append(n, s); b.onclick = () => { rest(); go(i - 1); }; li.append(b); return li; })); pinBox.replaceChildren(...p.places.map((q, i) => { const b = document.createElement('button'), t = document.createElement('span'), n = document.createElement('b'); n.textContent = fmt(q.n); t.append(n, q.name); b.append(t); b.onclick = () => { rest(); go(i); }; return b; })); $$('#parks button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === key)); }
function go(i, sec) { const p = PARKS[key], q = i < 0 ? p.home : p.places[i]; if (i !== chosen) tell(i); fly(q, q.open || 0, sec); }

/* ── 저절로 둘러보기: 전체 → 명소와 센 곳을 번갈아. 손을 대면 잠시 쉰다 ── */
let auto = !reduce, leg = 0, hold = 0, stop = -1;
const rest = () => { hold = 14; };
function next() { const p = PARKS[key]; stop = (stop + 1) % (p.tour.length + 1); const q = stop === p.tour.length ? -1 : p.tour[stop]; if (typeof q === 'number') go(q, 4.2); else { if (chosen !== -1) tell(-1); fly(q, q.open || 0, 4.6); } hold = 9.5; }

/* ── 공원 바꾸기 ── */
let swap = null;
async function enter(k, first) { if (!first && (k === key || swap)) return; swap = k; if (!first && parks[key]) { for (let t = performance.now(); grow > 0 && !reduce;) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); grow = Math.max(0, grow - (n - t) / 620); filled = Math.max(0, filled - (n - t) / 380); t = n; } } if (!parks[k]) { $('#boot').classList.remove('done'); await load(k); $('#boot').classList.add('done'); } key = k; list(); said = -2; chosen = -9; const p = PARKS[k]; open = wantOpen = 0; flight = null; view = {at:[...p.home.at], yaw:p.home.view[0] - 16, pitch:p.home.view[1] + 9, dist:p.home.view[2] * 1.16}; grow = filled = reduce ? 1 : 0; stop = -1; tell(-1, reduce ? 'hold' : 1); if (reduce) from = to; fly(p.home, 0, 4.6); hold = 10; swap = null; }
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.body.append(s); }), loads = {};
let dressed; const load = k => loads[k] ||= Promise.all([script(`geo/${k}.js`), dressed ||= Promise.all([dress(), skins()])]).then(() => build(k));

/* ── 매 장 ── */
function step(dt) {
  if (!reduce) clock += dt; if (!swap) { grow = Math.min(1, grow + dt / 2.6); if (grow > .62) filled = Math.min(1, filled + dt / 2.6); }
  if (flight) { flight.t += flight.sec ? dt / flight.sec : 1; const f = flight, q = clamp(f.t), k = q < .5 ? 4 * q ** 3 : 1 - (2 - 2 * q) ** 3 / 2, hop = Math.sin(q * Math.PI) * Math.min(26, f.high * .35); view = {at:f.a.at.map((v, i) => mix(v, f.b.at[i], k)), yaw:mix(f.a.yaw, f.b.yaw, k), pitch:mix(f.a.pitch, f.b.pitch, k), dist:Math.exp(mix(Math.log(f.a.dist), Math.log(f.b.dist), k)) + hop}; if (q >= 1) flight = null; }
  else if (auto && !drag && !reduce) view.yaw += dt * .8;
  heat.forEach((v, i) => heat[i] = clamp(v + (chosen < 0 || chosen === i ? 1 : -1) * (reduce ? 1 : dt / .7)));
  open += clamp(wantOpen - open, -dt / 1.7, dt / 1.7); if (reduce) open = wantOpen;
  if (auto && !drag && !swap && !document.hidden && (hold -= dt) < 0) next();
  if (roll < 1) roll = Math.min(1, roll + dt / (chosen < 0 && filled < 1 ? 4.2 : .9)); const n = fmt(from + (to - from) * io(roll)); if (num.textContent !== n) num.textContent = n;
}
function loop(t) { requestAnimationFrame(loop); const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; if (document.hidden || held) return; step(dt); paint();
  if (fixed) return; lagS += dt; if (++lagN >= 45) { const v = lagS / lagN; if (v > .0215 && quality > .5) { quality *= .85; size(); } else if (v < .0175) lagOk++; if (lagOk > 6) fixed = true; lagN = lagS = 0; } }
let held = false, lagOk = 0;

/* ── 손으로 보기: 끌어서 돌리고, 휠·두 손가락으로 다가간다 ── */
let drag = null; const fingers = new Map();
cv.addEventListener('pointerdown', e => { fingers.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); flight = null; drag = {}; cv.classList.add('grab'); rest(); });
cv.addEventListener('pointermove', e => { const o = fingers.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; if (fingers.size === 1 && !e.shiftKey && e.buttons !== 2) { view.yaw -= dx * .28; view.pitch = clamp(view.pitch + dy * .2, 6, 84); } else { const [a, b] = [...fingers.values()], n = fingers.size > 1; if (n) { const d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); fingers.set(e.pointerId, [e.clientX, e.clientY]); const [c, d] = [...fingers.values()]; zoom(d0 / Math.hypot(c[0] - d[0], c[1] - d[1])); } pan(dx / (n ? 2 : 1), dy / (n ? 2 : 1)); } fingers.set(e.pointerId, [e.clientX, e.clientY]); rest(); });
const lift = e => { fingers.delete(e.pointerId); if (!fingers.size) { drag = null; cv.classList.remove('grab'); } }; cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift); cv.addEventListener('contextmenu', e => e.preventDefault());
const zoom = k => { view.dist = clamp(view.dist * k, 9, 240); }, pan = (dx, dy) => { const s = view.dist * view.fit * 2 * Math.tan(FOV / 2) / H, y = view.yaw * Math.PI / 180, v = dy * s / Math.max(.35, Math.sin(view.pitch * Math.PI / 180)); view.at[0] = clamp(view.at[0] - dx * s * Math.cos(y) - v * Math.sin(y), -60, 60); view.at[1] = clamp(view.at[1] - dx * s * Math.sin(y) + v * Math.cos(y), -44, 48); };
cv.addEventListener('wheel', e => { e.preventDefault(); flight = null; zoom(Math.exp(clamp(e.deltaY, -160, 160) * .0014)); rest(); }, {passive:false});
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('a')) return; const k = e.key, p = PARKS[key].places.length; if (k >= '0' && k <= String(p)) go(k - 1); else if (k === 'Escape') go(-1); else if (e.target.closest('button')) return; else if (k === ' ') play(!auto); else if (k.startsWith('Arrow')) { flight = null; k === 'ArrowLeft' ? view.yaw += 8 : k === 'ArrowRight' ? view.yaw -= 8 : view.pitch = clamp(view.pitch + (k === 'ArrowUp' ? 5 : -5), 6, 84); } else if (k === '+' || k === '=') zoom(.86); else if (k === '-') zoom(1.16); else return; rest(); e.preventDefault(); });
const play = v => { auto = v; hold = v ? 0 : 1e9; $('#auto').setAttribute('aria-pressed', v); $('#auto').lastChild.textContent = v ? '둘러보기 멈추기' : '저절로 둘러보기'; };
$('#auto').onclick = () => play(!auto); $$('#parks button').forEach(b => b.onclick = () => enter(b.dataset.k)); new ResizeObserver(() => { size(); paint(); }).observe(stage); document.addEventListener('visibilitychange', () => last = performance.now());

(async () => { size(); play(auto); hold = 10; const h = location.hash.slice(1).split('-'); if (PARKS[h[0]]) key = h[0]; list(); tell(-1, 'hold'); num.textContent = '0'; await Promise.all([load(key), compiled()]); await enter(key, 1); if (h[1]) go(h[1] - 1, .01); paint(); $('#boot').classList.add('done'); document.body.classList.add('ready'); requestAnimationFrame(loop); setTimeout(() => load(key === 'lotte' ? 'ever' : 'lotte').catch(() => {}), 6000); })().catch(e => { $('#boot').textContent = '이 브라우저에서는 3D 화면을 열 수 없습니다.'; console.error(e); });
window.__park = {get view() { return view; }, set view(v) { Object.assign(view, v); flight = null; }, hold(v = true) { held = v; }, step(dt) { step(dt); paint(); }, paint, go, enter, get key() { return key; }, get stats() { return Math.round(stats); }, get scale() { return quality; }, set fix(v) { fixed = v; }, skip() { grow = filled = 1; roll = 1; if (flight) flight.t = 1; hold = 1e9; }, set open(v) { open = wantOpen = v; }, get state() { return {key, chosen, open, grow, filled, clock, auto, hold, stop}; }, size() { size(); }};
