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
precision highp float; precision highp int;
uniform mat4 VP,M; uniform vec3 eye; uniform vec4 cam; uniform float time,grow,cut,clipZ; uniform vec2 dof;
const vec3 SUN=vec3(${SUN.map(v => v.toFixed(5))});
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
vec3 sky(vec3 d){ vec3 c=mix(vec3(.96,.95,.93),vec3(.50,.68,.95),pow(clamp(d.z,0.,1.),.7)); return c*mix(1.,.55,clamp(-d.z*2.,0.,1.)); }
vec3 tone(vec3 c){ c*=.7; c=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.); return pow(c,vec3(1./2.2)); }
float hash(float n){ return fract(sin(n*91.3458)*47453.5453); }
float hash3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;
// 처음에 가운데부터 솟아오른다. z 가 0 보다 낮은 땅은 그대로
const RISE = `float rise(vec2 p){ float t=clamp(grow*1.75-length(p-vec2(0.,-4.))/92.,0.,1.); return 1.-pow(1.-t,3.)*cos(t*7.5); } vec3 up(vec3 p){ if(p.z>0.) p.z*=rise(p.xy); return p; }
`;
// 초점: 가까운 곳과 먼 곳이 흐려지는 정도를 알파에 담아 둔다
const FOCUS = `float coc(float d){ return clamp((1.-dof.x/d)*dof.y,-1.,1.)*.5+.5; }
vec3 lit(vec3 alb,vec3 E,vec3 P){ float h=clamp((length(eye-P)-dof.x)/520.,0.,.2); return tone(mix(alb*E,vec3(.93,.97,1.02),h)); }
`;
// 셰이더는 한꺼번에 맡겨 두고(나란히 준비됨) 처음 쓸 때 확인한다. 그래야 여는 동안 화면이 멎지 않는다
const PROGS = [], sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
const prog = (vs, fs) => { const p = gl.createProgram(), S = [sh(gl.VERTEX_SHADER, COMMON + RISE + vs), sh(gl.FRAGMENT_SHADER, COMMON + FOCUS + fs)]; S.forEach(s => gl.attachShader(p, s)); 'aP aC aL aN aI aJ aK aQ'.split(' ').forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); PROGS.push(p); let u;
  return {p, get u() { if (u) return u; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error([gl.getProgramInfoLog(p), ...S.map(s => gl.getShaderInfoLog(s))].join('\n')); u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return u; }}; };
const compiled = async () => { const x = gl.getExtension('KHR_parallel_shader_compile'); while (x && !PROGS.every(p => gl.getProgramParameter(p, x.COMPLETION_STATUS_KHR))) await new Promise(r => requestAnimationFrame(r)); };

const HARD = prog(`in vec4 aP; in vec4 aC; in vec3 aL; out vec3 P,C,L; flat out float K; void main(){ vec4 q=M*vec4(aP.xyz/256.,1.); q.xyz=up(q.xyz); P=q.xyz; C=aC.rgb; L=aL; K=aP.w; gl_Position=VP*q; }`, `
in vec3 P,C,L; flat in float K; out vec4 o; uniform float slide,glass; uniform vec2 px;
void main(){
  if(P.z<clipZ) discard; if(slide>0.&&P.x-P.y*.25<slide) discard;
  vec3 V=normalize(eye-P),N=normalize(cross(dFdx(P),dFdy(P))); if(dot(N,V)<0.) N=-N; float nv=max(dot(N,V),0.),fr=pow(1.-nv,5.),w=length(fwidth(P)); vec3 R=reflect(-V,N),E=L*L*2.56,a=lin(C);
  if(glass>0.){ float f=.09+.8*fr; vec3 s=sky(R)*1.15+vec3(1.,.95,.85)*7.*pow(max(dot(R,SUN),0.),260.); o=vec4(tone(s),clamp(f*1.5+.07+.3*pow(max(dot(R,SUN),0.),260.),0.,1.)); return; }
  a*=.93+.1*noise(P*2.3)+.07*noise(P*11.)*clamp(.12/w,0.,1.);                                        // 고르지 않은 칠
  if(K>2.5&&K<4.){ float s=fract(P.z*4.2),k=clamp(.05/w,0.,1.); a*=1.-k*.3*smoothstep(.72,.95,s); vec2 g=abs(N.x)>abs(N.y)?P.yx:P.xy; a*=1.-k*.12*smoothstep(.7,.95,fract(g.x*4.)); }      // 기와
  vec3 c=a*E; float vis=clamp(dot(E,vec3(.4)),0.,1.); c+=sky(R)*vis*(K>.5&&K<1.5?.08+.75*fr:.018+.2*fr);
  if(K>.5&&K<1.5) c+=vec3(1.,.93,.8)*vis*5.*pow(max(dot(R,SUN),0.),90.);
  o=vec4(lit(c,vec3(1),P),coc(dot(eye-P,cam.xyz)));
}`);
const SOIL = prog(`in vec4 aP; out vec3 P; out vec2 U; uniform vec4 box; void main(){ vec3 q=aP.xyz/256.; U=(q.xy-box.xy)/(box.zw-box.xy); P=up(q); gl_Position=VP*vec4(P,1.); }`, `
in vec3 P; in vec2 U; out vec4 o; uniform sampler2D color,light;
void main(){ if(P.z<clipZ) discard; float w=length(fwidth(P)); vec3 a=lin(texture(color,U).rgb),l=texture(light,U).rgb,E=l*l*2.56; a*=.9+.1*noise(P*1.7)+.12*noise(P*9.)*clamp(.16/w,0.,1.)+.1*(noise(P*34.)-.5)*clamp(.03/w,0.,1.); o=vec4(lit(a,E,P),coc(dot(eye-P,cam.xyz))); }`);
const LAKE = prog(`in vec4 aP; in vec3 aL; out vec3 P,L; void main(){ P=aP.xyz/256.; L=aL; gl_Position=VP*vec4(P,1.); }`, `
in vec3 P,L; out vec4 o; uniform sampler2D mirror; uniform vec2 size;
void main(){ vec3 q=vec3(P.xy*1.5,time*.28); vec2 n=vec2(noise(q)-.5,noise(q+31.)-.5)+.6*vec2(noise(q*2.7+7.)-.5,noise(q*2.7+19.)-.5); float far=clamp(38./length(eye-P),.25,1.6); vec3 V=normalize(eye-P),N=normalize(vec3(n*.075,1.)); float f=.055+.95*pow(1.-max(dot(N,V),0.),4.2);
  vec2 uv=gl_FragCoord.xy/size+n*vec2(.012,.03)*far; vec3 r=pow(texture(mirror,uv).rgb,vec3(2.2)); r=r/(1.12-r*.7)*.9; vec3 E=L*L*2.56,deep=mix(vec3(.010,.042,.034),vec3(.022,.062,.046),noise(P*.22)); vec3 c=deep*E*1.1+r*min(f*1.25,1.)+vec3(1.,.93,.8)*3.5*smoothstep(.4,1.2,E.r)*pow(max(dot(reflect(-V,normalize(vec3(n*.3,1.))),SUN),0.),190.);
  o=vec4(lit(c,vec3(1),P),coc(dot(eye-P,cam.xyz))); }`);
const PLANT = prog(`in vec3 aP; in vec4 aC; in vec3 aN; in vec4 aI; in float aJ; in vec3 aK; in vec3 aL; in vec3 aQ; out vec3 P,C; void main(){
  float c=cos(aJ),s=sin(aJ); mat2 r=mat2(c,s,-s,c); vec3 p=aP*16.*aI.w; float w=aC.a>.5?p.z*p.z*.006:0.; p.xy=r*p.xy+w*vec2(sin(time*1.5+aI.x*.6+p.z*2.),cos(time*1.1+aI.y*.7)); vec3 n=normalize(vec3(r*aN.xy,aN.z)),g=up(vec3(aI.xy,max(aI.z,.001))); float k=aI.z>.02?rise(aI.xy):smoothstep(.35,1.,rise(aI.xy)); P=vec3(aI.xy,aI.z>0.?g.z:aI.z)+p*k;
  vec3 E=aL*aL*2.56,S=aQ*aQ*2.56,D=max(E-S,vec3(0))/SUN.z; float d=dot(n,SUN),back=pow(max(dot(normalize(eye-P),-SUN),0.),2.); vec3 a=lin(aC.rgb*1.5); if(aC.a>.5) a*=lin(aK); C=a*(S*(.42+.58*(n.z*.5+.5))+D*(max(d*.82+.16,0.)+(aC.a>.5?.12*back:0.))); gl_Position=VP*vec4(P,1.); }`, `
in vec3 P,C; out vec4 o; void main(){ if(P.z<clipZ) discard; o=vec4(lit(C,vec3(1),P),coc(dot(eye-P,cam.xyz))); }`);
// 사람: 두 점 사이를 오가거나 서 있는다. who.y 0 = 채워 넣은 사람, 1 = 직접 센 사람(주황), 2 = 직접 센 스케이트 타는 사람
const WALK = `in vec3 aI; in vec3 aJ; in vec4 aK; uniform vec4 who;
vec3 spot(out vec2 dir,out float E,out float gait,out float h){ vec3 a=aI/256.,b=aJ/256.; h=hash(a.x*3.1+a.y*7.7+aK.w*255.); float L=distance(a.xy,b.xy); gait=0.; E=aK.x*aK.x*2.56;
  if(L<.06){ dir=normalize(b.xy-a.xy+vec2(1e-5)); if(who.y>1.5){ h=aK.w; gait=aK.z; } else if(L<.01) dir=vec2(cos(h*6.283),sin(h*6.283)); return a; }
  float sp=.2+.13*h,rest=1.5+5.*hash(h*91.7),T=2.*(L/sp+rest),t=mod(time+hash(h*17.3)*T,T),g=t<T*.5?0.:1.; t-=g*T*.5; float k=clamp(t*sp/L,0.,1.); gait=k<1.&&k>0.?1.+k*L/.17*3.1416:0.; k=mix(k,1.-k,g); dir=normalize(b.xy-a.xy)*(1.-2.*g); E=mix(aK.x,aK.y,k); E=E*E*2.56; return mix(a,b,k); }
float pop(){ float q=who.y>.5?who.x:clamp((who.x-aK.z)*12.,0.,1.); return 1.-pow(1.-q,3.); }
`;
const FOLK = prog(`in vec3 aP; in vec4 aC; in vec3 aN; out vec3 P,C; uniform vec3 heat; ${WALK}
vec3 cloth(float h){ float k=fract(h*7.31); vec3 c=h<.3?vec3(.035,.037,.042):h<.46?vec3(.075,.085,.12):h<.62?vec3(.17,.175,.18):h<.8?vec3(.62,.61,.58):h<.9?vec3(.36,.29,.2):vec3(.16,.21,.28); return c*(.7+.6*k); }
vec3 pants(float h){ float k=fract(h*5.3); return (k<.45?vec3(.03,.032,.038):k<.75?vec3(.06,.085,.14):k<.9?vec3(.15,.15,.15):vec3(.4,.35,.27))*(.8+.5*fract(h*11.)); }
void main(){ vec2 d; float E,gait,h; vec3 g=spot(d,E,gait,h); float q=pop(),near=who.z,s=(who.y>.5?1.:.92)+.2*h; vec3 p=aP*16.,n=aN;
  if(gait>0.){ bool leg=p.z<.205&&abs(p.x)<.062,arm=abs(p.x)>.0535&&p.z<.33; float slide=step(1.5,who.y),w=slide>.5?sin(time*2.6+h*50.)*.4:sin(gait+h*6.)*.5; if(near>.5&&(leg||arm)){ float o=leg?.2:.32,a=w*sign(p.x)*(leg?1.:-.8),c=cos(a),e=sin(a); p.yz=vec2(p.y*c+(o-p.z)*e,o-(o-p.z)*c+p.y*e); } p.z+=slide>.5?0.:abs(cos(gait+h*6.))*.008; if(slide>.5){ p.y+=p.z*.16; p.x+=p.z*w*.22; } }
  bool hair=near>.5&&aC.a<.3&&p.z>.36&&aC.r<.2; if(hair&&fract(h*13.7)<.55&&p.z<.4) p.xy*=.78;
  p*=s*vec3(.5+.5*q,.5+.5*q,q); if(q<=0.) p=vec3(0); mat2 r=mat2(d.y,-d.x,d.x,d.y); p.xy=r*p.xy; n.xy=r*n.xy; P=up(g)+p; float S=min(E,.42),D=max(E-.42,0.)/SUN.z,hot=who.y<.5?0.:who.y>1.5?heat.x:heat[int(aK.z*255.+.5)]; vec3 o=vec3(1.,.17,.012)*(.78+.34*fract(h*9.7)),a=aC.a>.8?mix(cloth(h),o,hot):aC.a>.5?mix(pants(h),o*.62,hot*(1.-near)):lin(aC.rgb*1.5)*(hair?mix(vec3(1.),vec3(3.2,2.4,1.7),step(.72,fract(h*23.1))):vec3(1.));
  C=a*(S*vec3(.92,1.,1.14)*(.5+.5*(n.z*.5+.5))+D*vec3(1.,.96,.88)*max(dot(n,SUN)*.85+.18,0.)); if(near<.5&&aC.a>.5&&hot<.5&&p.z<.19) C*=.55; if(aC.a>(near>.5?.8:.5)) C=mix(C,a*.75,.35*hot); gl_Position=VP*vec4(P,1.); }`, `
in vec3 P,C; out vec4 o; void main(){ o=vec4(lit(C,vec3(1),P),coc(dot(eye-P,cam.xyz))); }`);
// 사람 그림자: 해 쪽에서 본 윤곽을 땅에 눕힌다. 발밑은 어느 곳이든 살짝 어둡게
const SHADE = prog(`in vec3 aP; out float A; ${WALK} void main(){ vec2 d; float E,gait,h; vec3 g=spot(d,E,gait,h),p=aP; g=up(g); float q=pop(),s=smoothstep(.45,.95,E); vec2 f=normalize(SUN.xy),x=vec2(-f.y,f.x); if(aP.y>=0.){ p.y*=1.05; g.xy+=x*p.x*q-SUN.xy/SUN.z*p.y*q; A=.52*s; } else { g.xy+=vec2(cos(p.x),sin(p.x))*(aP.y+2.)*.13*q; A=aP.y<-1.5?.45:0.; } g.z+=.02; gl_Position=VP*vec4(g,1.); gl_Position.z-=.0004*gl_Position.w; }`, `
in float A; out vec4 o; void main(){ o=vec4(vec3(1.-A)*vec3(1.,1.02,1.06),1.); }`);
// 달리는 것: 롤러코스터·리프트·모노레일. 자리와 방향만 매번 보낸다
const RIDE = prog(`in vec3 aP; in vec4 aC; in vec3 aN; in vec3 aI; in vec3 aJ; in vec4 aK; out vec3 P,C; out float S; void main(){ vec3 f=normalize(aJ),r=normalize(cross(vec3(0,0,1),f)),u=cross(f,r); P=aI+f*aP.x+r*aP.y+u*aP.z; P=up(P); vec3 n=f*aN.x+r*aN.y+u*aN.z; vec3 a=lin(aC.a>.5?aK.rgb:aC.rgb); C=a*(aK.a>.5?vec3(.42,.47,.55)*(.55+.45*(n.z*.5+.5))+vec3(1.02,.96,.86)*1.25*max(dot(n,SUN),0.):vec3(.98)*(.62+.38*n.z)); S=aC.a; gl_Position=VP*vec4(P,1.); }`, `
in vec3 P,C; in float S; out vec4 o; void main(){ if(P.z<clipZ) discard; o=vec4(lit(C,vec3(1),P),coc(dot(eye-P,cam.xyz))); }`);
const FULL = `out vec2 uv; void main(){ uv=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; gl_Position=vec4(uv*2.-1.,1.,1.); }`;
// 바탕: 촬영대 위에 올려놓은 모형. 종이 바닥에 받침의 그림자
const PAPER = prog(FULL, `in vec2 uv; out vec4 o; uniform mat4 inv; uniform vec4 box; void main(){ vec4 a=inv*vec4(uv*2.-1.,-1.,1.),b=inv*vec4(uv*2.-1.,1.,1.); vec3 p=a.xyz/a.w,d=normalize(b.xyz/b.w-p); vec3 top=vec3(.925,.93,.935),c=top; float k=.5;
  if(d.z<-.001){ float t=(-3.62-p.z)/d.z; vec3 q=p+d*t; vec2 m=(box.xy+box.zw)*.5,h=(box.zw-box.xy)*.5,s=-SUN.xy/SUN.z*1.8,e=abs(q.xy-m-s)-h-abs(s)*.6,e2=abs(q.xy-m)-h; float ds=length(max(e,0.))+min(max(e.x,e.y),0.),da=length(max(e2,0.)); float sh=1.-smoothstep(-1.5,3.4,ds),ao=exp(-da*.16),fog=smoothstep(150.,520.,t); c=mix(vec3(.86,.866,.872)*(1.-.34*sh)*(1.-.24*ao),top,fog); k=coc(dot(eye-q,cam.xyz)); }
  o=vec4(c,k); }`);
const HALF = prog(FULL, `in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 px; void main(){ vec4 a=texture(src,uv+px*vec2(.5,.5)),b=texture(src,uv+px*vec2(-.5,.5)),c=texture(src,uv+px*vec2(.5,-.5)),d=texture(src,uv-px*.5); o=(a+b+c+d)*.25; }`);
const BLUR = prog(FULL, `in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float rad; void main(){ vec4 c=texture(src,uv); float r0=abs(c.a*2.-1.); vec3 s=c.rgb; float w=1.; for(int i=1;i<30;i++){ float r=sqrt(float(i)/30.),a=float(i)*2.39996; vec4 t=texture(src,uv+vec2(cos(a),sin(a))*r*rad*px); float rt=abs(t.a*2.-1.),k=smoothstep(r-.12,r+.06,t.a<c.a?rt:min(rt,r0+.04)); s+=t.rgb*k; w+=k; } o=vec4(s/w,c.a); }`);
const LAST = prog(FULL, `in vec2 uv; out vec4 o; uniform sampler2D src,blur; void main(){ vec4 a=texture(src,uv),b=texture(blur,uv); float k=smoothstep(.1,.42,max(abs(a.a*2.-1.),abs(b.a*2.-1.)*.75)); vec3 c=mix(a.rgb,b.rgb,k); c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; o=vec4(c,1.); }`);

/* ── 버퍼와 그림 ── */
const buf = (data, kind = gl.ARRAY_BUFFER, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(kind, b); gl.bufferData(kind, data, use); return b; };
const vao = (list, index) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); for (const [b, loc, n, type, norm, stride, off, div] of list) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, norm, stride, off); if (div) gl.vertexAttribDivisor(loc, 1); } if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bindVertexArray(null); return v; };
const {FLOAT, SHORT, BYTE, UNSIGNED_BYTE:U8, UNSIGNED_SHORT:U16, UNSIGNED_INT:U32} = gl, aniso = gl.getExtension('EXT_texture_filter_anisotropic');
async function unzip(s) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
async function picture(src, max) { const i = new Image(); i.src = src; await i.decode(); const w = Math.min(i.width, max), b = await createImageBitmap(i, {imageOrientation:'flipY', ...(w < i.width ? {resizeWidth:w, resizeHeight:Math.round(i.height * w / i.width), resizeQuality:'high'} : {})}), t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, U8, b); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); b.close(); return t; }

// 사람 그림자의 윤곽: (폭, 높이) 다섯 단 + 발밑 원
const SHADOW = (() => { const v = [], p = [[.045, 0], [.05, .13], [.078, .29], [.03, .365], [.042, .41], [.012, .46]]; for (let i = 0; i < 5; i++) { const [a, y] = p[i], [b, z] = p[i + 1]; v.push(-a, y, 0, a, y, 0, b, z, 0, -a, y, 0, b, z, 0, -b, z, 0); } for (let i = 0; i < 8; i++) { const a = i * TAU / 8, b = a + TAU / 8; v.push(0, -2, 0, a, -1, 0, b, -1, 0); } return {b:buf(new Float32Array(v)), n:v.length / 3}; })();
// 달리는 것의 모양: [가운데 x y z, 크기 x y z, 색(없으면 그때 받는 색)]
const boxes = list => { const v = []; for (const [cx, cy, cz, sx, sy, sz, c] of list) for (const [n, u, w] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]], [[0, 1, 0], [-1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) v.push(...[0, 1, 2].map(i => [cx, cy, cz][i] + [sx, sy, sz][i] / 2 * (n[i] + a * u[i] + b * w[i])), ...n, ...(c || [1, 1, 1]), c ? 0 : 1); return {b:buf(new Float32Array(v)), n:v.length / 10}; };
const DARK = [.1, .11, .12], SKIN = [.78, .6, .48], seat = (x, c) => [-1, 1].flatMap(s => [[x, s * .085, .2, .09, .1, .17, c[s > 0 ? 0 : 1]], [x, s * .085, .32, .07, .07, .08, SKIN]]), coats = [[.2, .22, .26], [.75, .73, .7], [.35, .28, .22], [.13, .14, .16]];
const SHAPE = {car:boxes([[0, 0, .07, .56, .32, .13], [.24, 0, .17, .08, .3, .1], [-.25, 0, .2, .06, .3, .16], [0, 0, .015, .4, .3, .05, DARK], ...seat(.09, [coats[0], coats[1]]), ...seat(-.12, [coats[2], coats[3]])]), chair:boxes([[0, 0, -.42, .03, .03, .84, DARK], [0, 0, -.86, .12, .62, .04], [-.07, 0, -.72, .03, .62, .22], ...[-.16, .14].flatMap((y, i) => [[.02, y, -.75, .1, .13, .2, coats[i + 1]], [.03, y, -.6, .08, .08, .09, SKIN], [.09, y, -.94, .05, .1, .16, DARK]])]), cabin:boxes([[0, 0, .3, .9, .42, .5], [0, 0, .34, .92, .44, .16, DARK], [0, 0, .57, .8, .36, .05, [.9, .9, .88]], [0, 0, .06, .5, .2, .1, DARK]]), basket:boxes([[0, 0, -1.45, .3, .3, .24, [.42, .3, .2]], ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * .13, y * .13, -1.15, .015, .015, .5, DARK]), ...(() => { const o = []; for (let i = 0; i < 9; i++) { const z = -.92 + i * .1, r = [.2, .34, .44, .5, .52, .5, .44, .33, .18][i]; o.push([0, 0, z, r * 2, r * 1.1, .1, i % 3 === 1 ? [.93, .9, .84] : 0], [0, 0, z, r * 1.1, r * 2, .1, i % 3 === 1 ? [.93, .9, .84] : 0], [0, 0, z, r * 1.62, r * 1.62, .1, i % 3 === 1 ? [.93, .9, .84] : 0]); } return o; })()])};
const RIDES = buf(16384, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW), rideVao = Object.fromEntries(Object.entries(SHAPE).map(([k, s]) => [k, vao([[s.b, 0, 3, FLOAT, false, 40, 0], [s.b, 3, 3, FLOAT, false, 40, 12], [s.b, 1, 4, FLOAT, false, 40, 24], [RIDES, 4, 3, FLOAT, false, 40, 0, 1], [RIDES, 5, 3, FLOAT, false, 40, 12, 1], [RIDES, 6, 4, FLOAT, false, 40, 24, 1]])]));
// 길을 따라 도는 시간표. 오르막은 체인으로 천천히, 꼭대기부터는 떨어진 만큼 빨라진다
function rail(pts, o = {}) { const n = pts.length, S = [0]; let top = 0; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(...[0, 1, 2].map(k => pts[i][k] - pts[i - 1][k]))); if (!o.even) pts.forEach((p, i) => { if (p[2] > pts[top][2]) top = i; }); const T = [0]; for (let i = 1; i < n; i++) { const v = o.even || (i <= top ? o.lift || 1.3 : Math.sqrt((o.slow || 1.1) ** 2 + 2 * (o.g || 1.5) * Math.max(0, pts[top][2] - (pts[i][2] + pts[i - 1][2]) / 2))); T.push(T[i - 1] + (S[i] - S[i - 1]) / v); }
  const find = (A, v) => { let a = 0, b = n - 1; while (b - a > 1) { const m = a + b >> 1; A[m] <= v ? a = m : b = m; } return [a, (v - A[a]) / (A[a + 1] - A[a] || 1)]; }; return {len:S[n - 1], T:T[n - 1], when(t) { const [i, f] = find(T, mod(t, T[n - 1])); return mix(S[i], S[i + 1], f); }, at(s) { const [i, f] = find(S, mod(s, S[n - 1])), p = pts[i], q = pts[i + 1], r = pts[i + 2 < n ? i + 2 : 1], o_ = pts[i ? i - 1 : n - 2], d = [0, 1, 2].map(k => mix(q[k] - o_[k], r[k] - p[k], f)); return [[0, 1, 2].map(k => mix(p[k], q[k], f)), d]; }}; }

/* ── 공원 하나를 그래픽 카드에 올린다 ── */
const small = Math.min(screen.width, screen.height) < 600, parks = {};
async function build(key) {
  const J = PARK[key], A = {J, key, tags:J.tags, box:J.box}, raw = await unzip(J.geo), n = J.nv, pos = [0, 1, 2].map(i => new Int16Array(raw, i * n * 2, n)), by = (i, len = n, at = n * 6) => new Uint8Array(raw, at + i * n, len), V = new ArrayBuffer(n * 16), v16 = new Int16Array(V), v8 = new Uint8Array(V), cols = [0, 1, 2, 3, 4, 5, 6].map(i => by(i));
  for (let i = 0; i < n; i++) { v16[i * 8] = pos[0][i]; v16[i * 8 + 1] = pos[1][i]; v16[i * 8 + 2] = pos[2][i]; v16[i * 8 + 3] = cols[3][i]; for (let k = 0; k < 3; k++) { v8[i * 16 + 8 + k] = cols[k][i]; v8[i * 16 + 12 + k] = cols[4 + k][i]; } }
  const m = J.ni, d = [0, 1, 2, 3].map(k => new Uint8Array(raw, n * 13 + k * m, m)), I = new Uint32Array(m); let q = 0; for (let i = 0; i < m; i++) I[i] = q = q + (d[0][i] | d[1][i] << 8 | d[2][i] << 16 | d[3][i] << 24) | 0;
  const vb = buf(V), ib = buf(I, gl.ELEMENT_ARRAY_BUFFER); A.hard = vao([[vb, 0, 4, SHORT, false, 16, 0], [vb, 1, 4, U8, true, 16, 8], [vb, 2, 3, U8, true, 16, 12]], ib);
  [A.color, A.light] = await Promise.all([picture(J.color, small ? 2048 : 4096), picture(J.light, 4096)]);
  A.plants = []; const folk = {};
  for (const k in J.protos) { const p = J.protos[k], r = await unzip(p.d), pb = buf(r.slice(0, p.n * 13)), px = buf(new Uint16Array(r.slice(p.n * 13)), gl.ELEMENT_ARRAY_BUFFER), base = [[pb, 0, 3, SHORT, true, 0, 0], [pb, 3, 3, BYTE, true, 0, p.n * 6], [pb, 1, 3, U8, true, 0, p.n * 9]]; base.mask = p.n * 12; p.pb = pb; p.px = px;
    // 색 셋과 '심을 때 색' 표시를 한 줄로 묶는다
    const c = new Uint8Array(p.n * 4), s = new Uint8Array(r); for (let i = 0; i < p.n; i++) { for (let j = 0; j < 3; j++) c[i * 4 + j] = s[p.n * 9 + i * 3 + j]; c[i * 4 + 3] = s[p.n * 12 + i]; } const cb = buf(c); p.list = [[pb, 0, 3, SHORT, true, 0, 0], [pb, 3, 3, BYTE, true, 0, p.n * 6], [cb, 1, 4, U8, true, 0, 0]]; if (k === 'person' || k === 'near') folk[k] = p;
    const t = J.inst[k]; if (!t) continue; const b = buf(await unzip(t.d)), N = t.n; A.plants.push({n:N, count:p.t, v:vao([...p.list, [b, 4, 4, FLOAT, false, 20, 0, 1], [b, 5, 1, FLOAT, false, 20, 16, 1], [b, 6, 3, U8, true, 0, N * 20, 1], [b, 2, 3, U8, true, 0, N * 23, 1], [b, 7, 3, U8, true, 0, N * 26, 1]], px)}); }
  // 사람을 12칸짜리 네모로 나눠 묶는다. 보이는 네모만, 가까우면 자세한 모양으로 그린다
  const people = (n, P, L0, L1, rank, dyn) => { const D = new ArrayBuffer(n * 16), a = new Int16Array(D), b = new Uint8Array(D), of = i => dyn ? 0 : Math.floor((P[i * 6] / 256 + 62) / 12) * 100 + Math.floor((P[i * 6 + 1] / 256 + 46) / 12), order = [...Array(n).keys()].sort((x, y) => of(x) - of(y)), cells = [];
    order.forEach((i, j) => { const c = of(i), x = P[i * 6] / 256, y = P[i * 6 + 1] / 256, z = P[i * 6 + 2] / 256; if (!cells.length || cells.at(-1).c !== c) cells.push({c, at:j, n:0, lo:[x, y, z], hi:[x, y, z]}); const q = cells.at(-1); q.n++; [x, y, z].forEach((v, k) => { q.lo[k] = Math.min(q.lo[k], v); q.hi[k] = Math.max(q.hi[k], v); }); for (let k = 0; k < 6; k++) a[j * 8 + k] = P[i * 6 + k]; b.set([L0[i], L1[i], rank(i) * 255, (i * 97) % 256], j * 16 + 12); });
    const g = buf(D, gl.ARRAY_BUFFER, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW), l = o => [[g, 4, 3, SHORT, false, 16, o, 1], [g, 5, 3, SHORT, false, 16, o + 6, 1], [g, 6, 4, U8, true, 16, o + 12, 1]]; if (dyn) Object.assign(cells[0], {lo:[-19, 24, -3], hi:[0, 33, -3]});
    for (const q of cells) { const o = q.at * 16; q.far = vao([...folk.person.list, ...l(o)], folk.person.px); q.near = vao([...folk.near.list, ...l(o)], folk.near.px); q.shade = vao([[SHADOW.b, 0, 3, FLOAT, false, 0, 0], ...l(o)]); q.mid = q.lo.map((v, k) => (v + q.hi[k]) / 2); q.r = Math.hypot(...q.lo.map((v, k) => q.hi[k] - v)) / 2 + 3.6; } return {n, a, g, cells}; };
  A.tri = [folk.person.t, folk.near.t]; { const c = J.crowd, r = await unzip(c.d); A.crowd = people(c.n, new Int16Array(r, 0, c.n * 6), new Uint8Array(r, c.n * 12, c.n), new Uint8Array(r, c.n * 13, c.n), i => i / c.n); }
  { const c = J.counted, r = await unzip(c.d), f = new Float32Array(r, 0, c.n * 4), l = new Uint8Array(r, c.n * 17, c.n), P = new Int16Array(c.n * 6); for (let i = 0; i < c.n; i++) { const [x, y, z, h] = f.subarray(i * 4); P.set([x, y, z, x + .045 * Math.cos(h), y + .045 * Math.sin(h), z].map(v => Math.round(v * 256)), i * 6); } const g = new Uint8Array(r, c.n * 16, c.n); A.counted = people(c.n, P, l, l, i => g[i] / 255); }
  if (J.skate.length) { const n = J.skate.length, w = new Uint8Array(n).fill(150); A.skaters = people(n, new Int16Array(n * 6), w, w, i => J.skate[i][2] ? 1 : 0, 1); }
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
function skate(A, t) { const s = A.skaters, [cx, cy, l, r0] = [-9.5, 28.5, 5, 4.3]; A.skate.forEach(([u, k, v], i) => { const r = r0 * k - .16, L = 4 * l + TAU * r; let q = mod(u * L + (reduce ? 0 : t * v * .62), L), x, y, h; if (q < 2 * l) { x = q - l; y = -r; h = 0; } else if ((q -= 2 * l) < Math.PI * r) { const a = q / r - Math.PI / 2; x = l + r * Math.cos(a); y = r * Math.sin(a); h = a + Math.PI / 2; } else if ((q -= Math.PI * r) < 2 * l) { x = l - q; y = r; h = Math.PI; } else { const a = (q - 2 * l) / r + Math.PI / 2; x = -l + r * Math.cos(a); y = r * Math.sin(a); h = a + Math.PI / 2; } if (!v) h += Math.PI / 2 + Math.sin(u * 90) * .8; else { const w = Math.sin(t * 2.6 + u * 50) * .22; h += w; } x += cx; y += cy; s.a.set([x, y, -2.96, x + .045 * Math.cos(h), y + .045 * Math.sin(h), -2.96].map(f => Math.round(f * 256)), i * 8); }); gl.bindBuffer(gl.ARRAY_BUFFER, s.g); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.a); }

/* ── 화면 크기에 맞춘 그림판 ── */
let W = 1, H = 1, dpr = 1, FB = null, quality = 1, wide = true;
const MS = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
function target(w, h, ms, depth) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); const o = {f, w, h, junk:[]}, rb = fmt => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, fmt, w, h); o.junk.push(r); return r; }; if (ms) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb(gl.RGBA8)); else { o.t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0); } if (depth) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb(gl.DEPTH_COMPONENT24)); return o; }
function size() { const b = stage.getBoundingClientRect(); W = Math.max(1, b.width); H = Math.max(1, b.height); wide = innerWidth > 820; dpr = Math.min(devicePixelRatio || 1, 2) * quality; const w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr)); if (FB && FB.w === w && FB.h === h) return; if (FB) for (const o of Object.values(FB.all)) { gl.deleteFramebuffer(o.f); o.t && gl.deleteTexture(o.t); o.junk.forEach(r => gl.deleteRenderbuffer(r)); } cv.width = w; cv.height = h; const w2 = w >> 1, h2 = h >> 1; FB = {w, h, all:{main:target(w, h, MS, 1), flat:target(w, h, 0), mirror:target(w2, h2, 0, 1), half:target(w2, h2, 0), blur:target(w2, h2, 0)}}; }

/* ── 카메라 ── */
const FOV = 26 * Math.PI / 180; let view = {at:[0, 0, 0], yaw:0, pitch:35, dist:180}, flight = null, open = 0, wantOpen = 0, key = 'lotte', chosen = -1;
const fit = () => { const a = W / H; return a > 1.35 ? 1 : a > 1 ? 1.35 / a : 1.35 / Math.sqrt(a); };
const eyeOf = v => { const y = v.yaw * Math.PI / 180, p = v.pitch * Math.PI / 180, d = v.dist * v.fit; return [v.at[0] + d * Math.sin(y) * Math.cos(p), v.at[1] - d * Math.cos(y) * Math.cos(p), v.at[2] + d * Math.sin(p)]; };
const near180 = (a, b) => b - Math.round((b - a) / 360) * 360;
function fly(to, o = 0, sec = 3) { const d = to.view; wantOpen = o; flight = {t:0, sec:reduce ? 0 : sec, a:{...view, at:[...view.at]}, b:{at:[...to.at], yaw:near180(view.yaw, d[0]), pitch:d[1], dist:d[2]}, high:Math.hypot(...[0, 1].map(i => to.at[i] - view.at[i]))}; }

/* ── 그리기 ── */
const heat = [1, 1, 1];   // 장소마다 주황의 세기
let clock = 0, grow = 0, filled = 0, shownPeople = 0, last = 0, stats = 0, lagN = 0, lagS = 0, fixed = false, VP, EYE, INV;
const use = (p, P) => { gl.useProgram(p.p); const u = p.u; u.VP && gl.uniformMatrix4fv(u.VP, false, P.VP); u.M && gl.uniformMatrix4fv(u.M, false, ID); u.eye && gl.uniform3fv(u.eye, P.eye); u.cam && gl.uniform4f(u.cam, ...P.dir, 0); u.time && gl.uniform1f(u.time, clock); u.grow && gl.uniform1f(u.grow, grow); u.clipZ && gl.uniform1f(u.clipZ, P.clip); u.dof && gl.uniform2f(u.dof, P.focus, P.dof); return u; };
const bind = (i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }, part = (A, k) => { const r = A.tags[k]; if (r) { gl.drawElements(gl.TRIANGLES, r[1], U32, r[0] * 4); stats += r[1] / 3; } };
function solid(A, P, mats, cars, mirror) {
  const roofX = open > .001 ? mix(-62, 40, io(open)) : 0, indoor = !mirror && A.key === 'lotte';
  let u = use(HARD, P); gl.bindVertexArray(A.hard); gl.uniform1f(u.slide, 0); gl.uniform1f(u.glass, 0); for (const k of indoor ? ['ext', 'int', 'ice'] : ['ext']) part(A, k);
  if (A.tags.roof) { gl.uniform1f(u.slide, open > .001 ? roofX : 0); if (open < .999) part(A, 'roof'); gl.uniform1f(u.slide, 0); }
  for (const k in mats) if (indoor || !['mill', 'carousel', 'viking'].includes(k) || A.key === 'ever') { gl.uniformMatrix4fv(u.M, false, mats[k]); part(A, k); }
  if (!mirror) { u = use(SOIL, P); gl.uniform4f(u.box, ...A.box); bind(0, A.color); bind(1, A.light); gl.uniform1i(u.color, 0); gl.uniform1i(u.light, 1); gl.bindVertexArray(A.hard); part(A, 'ground'); }
  use(PLANT, P); for (const p of A.plants) { gl.bindVertexArray(p.v); gl.drawElementsInstanced(gl.TRIANGLES, p.count, U16, 0, p.n); stats += p.count / 3 * p.n; }
  use(RIDE, P); for (const k in cars) { const n = cars[k].length / 10; if (!n || (mirror && k !== 'car')) continue; gl.bindBuffer(gl.ARRAY_BUFFER, RIDES); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(cars[k])); gl.bindVertexArray(rideVao[k]); gl.drawArraysInstanced(gl.TRIANGLES, 0, SHAPE[k].n, n); }
}
const full = (p, f, w, h, set) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.useProgram(p.p); set(p.u); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); };
function paint() {
  const A = parks[key]; if (!A || !FB) return; stats = 0; view.fit = fit(); const eye = eyeOf(view), d = view.dist * view.fit, V = look(eye, view.at), dir = [V[2], V[6], V[10]], P = {eye, dir, focus:d, dof:clamp(1.05 + (d - 60) / 300, 1.05, 1.5), clip:-999, VP:mul(persp(FOV, W / H, Math.max(1, d * .06), d + 330, 0, 0), V)};
  VP = P.VP; EYE = eye; const mats = CYCLE[key](clock, A), cars = trains(A, clock), {main, flat, mirror, half, blur} = FB.all; if (A.skaters) skate(A, clock);
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
  const lake = A.tags.water && open < .6, Z = -1.15;
  if (lake) {   // 물에 비친 모습: 물 높이에서 뒤집어 한 번 더
    const F = new Float32Array(ID); F[10] = -1; F[14] = 2 * Z; const Q = {...P, eye:[eye[0], eye[1], 2 * Z - eye[2]], clip:Z + .02, VP:mul(P.VP, F), dof:0}; gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.f); gl.viewport(0, 0, mirror.w, mirror.h); gl.clearColor(.80, .87, .94, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); solid(A, Q, mats, cars, 1);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, main.f); gl.viewport(0, 0, main.w, main.h); gl.clear(gl.DEPTH_BUFFER_BIT);
  { const u = use(PAPER, P); gl.disable(gl.DEPTH_TEST); gl.uniformMatrix4fv(u.inv, false, invert(P.VP)); gl.uniform4f(u.box, ...A.box); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); }
  solid(A, P, mats, cars, 0);
  if (A.tags.water) { const u = use(LAKE, P); bind(0, mirror.t); gl.uniform1i(u.mirror, 0); gl.uniform2f(u.size, main.w, main.h); gl.bindVertexArray(A.hard); part(A, 'water'); }
  // 사람과 그림자. 채울 때는 저마다 정해진 차례에 나타난다
  if (filled > 0) { const draw = [], m = P.VP, tan = Math.tan(FOV / 2); [[A.crowd, 0], [A.counted, 1], [A.skaters, 2]].forEach(([c, kind]) => { if (c) for (const q of c.cells) { const v = q.mid.map((x, k) => x - eye[k]), z = -(v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]), w = m[3] * q.mid[0] + m[7] * q.mid[1] + m[11] * q.mid[2] + m[15], X = m[0] * q.mid[0] + m[4] * q.mid[1] + m[8] * q.mid[2] + m[12], Y = m[1] * q.mid[0] + m[5] * q.mid[1] + m[9] * q.mid[2] + m[13]; if (z < -q.r || Math.abs(X) > w + q.r * 1.05 / tan * Math.max(1, H / W) || Math.abs(Y) > w + q.r * 1.05 / tan) continue; draw.push([q, kind, z - q.r < (kind ? 120 : 62) ? 1 : 0]); } });
    const who = (u, kind, near) => gl.uniform4f(u.who, kind ? clamp(filled * 1.6 - .5) : filled * 1.1, kind, near, 0); let u = use(FOLK, P); gl.uniform3fv(u.heat, heat); for (const [q, kind, near] of draw) { who(u, kind, near); gl.bindVertexArray(near ? q.near : q.far); gl.drawElementsInstanced(gl.TRIANGLES, A.tri[near], U16, 0, q.n); stats += A.tri[near] / 3 * q.n; }
    gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFuncSeparate(gl.ZERO, gl.SRC_COLOR, gl.ZERO, gl.ONE); u = use(SHADE, P); for (const [q, kind] of draw) { who(u, kind, 0); gl.bindVertexArray(q.shade); gl.drawArraysInstanced(gl.TRIANGLES, 0, SHADOW.n, q.n); } }
  if (A.tags.glass && open < .999) { gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); const u = use(HARD, P); gl.uniform1f(u.glass, 1); gl.uniform1f(u.slide, open > .001 ? mix(-62, 40, io(open)) : 0); gl.bindVertexArray(A.hard); part(A, 'glass'); }
  gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, main.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat.f); gl.blitFramebuffer(0, 0, main.w, main.h, 0, 0, main.w, main.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.activeTexture(gl.TEXTURE0); const tex = (u, n, t, i) => { bind(i, t); gl.uniform1i(u[n], i); };
  full(HALF, half.f, half.w, half.h, u => { tex(u, 'src', flat.t, 0); gl.uniform2f(u.px, 1 / main.w, 1 / main.h); }); full(BLUR, blur.f, blur.w, blur.h, u => { tex(u, 'src', half.t, 0); gl.uniform2f(u.px, 1 / half.w, 1 / half.h); gl.uniform1f(u.rad, half.h * .0125); }); full(LAST, null, main.w, main.h, u => { tex(u, 'src', flat.t, 0); tex(u, 'blur', blur.t, 1); });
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
const load = k => loads[k] ||= script(`geo/${k}.js`).then(() => build(k));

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
