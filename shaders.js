// GLSL for the black hole view. Units: the horizon radius r_s = 1, c = 1.
const GLSL = {};

GLSL.head = `#version 300 es
precision highp float; precision highp int;
precision highp sampler2D; precision highp samplerCube; precision highp sampler2DArray;
const float PI=3.14159265359, TAU=6.28318530718;`;

GLSL.noise = `
uvec3 pcg(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 h3(ivec3 p){return vec3(pcg(uvec3(p+ivec3(32768)))>>8u)/16777215.;}
float vn(vec3 p){ivec3 i=ivec3(floor(p));vec3 f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 #define H(a,b,c) h3(i+ivec3(a,b,c)).x
 return mix(mix(mix(H(0,0,0),H(1,0,0),f.x),mix(H(0,1,0),H(1,1,0),f.x),f.y),mix(mix(H(0,0,1),H(1,0,1),f.x),mix(H(0,1,1),H(1,1,1),f.x),f.y),f.z);}
float fbm(vec3 p,int n){float a=.5,s=0.,w=0.;for(int i=0;i<n;i++){s+=a*vn(p);w+=a;a*=.52;p=p.yzx*2.03+vec3(17.3,9.1,4.7);}return s/w;}
float ridge(vec3 p,int n){float a=.5,s=0.,w=0.;for(int i=0;i<n;i++){float v=1.-abs(2.*vn(p)-1.);s+=a*v*v;w+=a;a*=.52;p=p.yzx*2.07+vec3(7.3,19.1,2.7);}return s/w;}`;

GLSL.planck = `
// Planck's law sampled at red, green and blue, white at 6500 K
vec3 bb(float T){vec3 l=vec3(.61,.55,.465);vec3 x=(exp(14.388/(l*6.5))-1.)/(exp(14.388/(l*max(T,.6)))-1.);return x/max(dot(x,vec3(.3,.55,.15)),1e-9);}`;

GLSL.quadVS = `#version 300 es
in vec2 p; out vec2 q; void main(){q=p;gl_Position=vec4(p,0,1);}`;

// Gaia star counts -> cube map, with fine structure added below the 14' data resolution
GLSL.milkyFS = GLSL.head + GLSL.noise + `
in vec2 q; out vec4 o; uniform sampler2D uMap; uniform int uFace;
vec3 fd(int f,vec2 u){return normalize(f==0?vec3(1,-u.y,-u.x):f==1?vec3(-1,-u.y,u.x):f==2?vec3(u.x,1,u.y):f==3?vec3(u.x,-1,-u.y):f==4?vec3(u.x,-u.y,1):vec3(-u.x,-u.y,-1));}
void main(){vec3 n=fd(uFace,q);float l=atan(n.y,n.x),b=asin(clamp(n.z,-1.,1.));
 b=clamp(b,-1.54,1.54);
 vec2 uv=vec2(.5-l/TAU,.5-b/PI);
 float w1=ridge(n*46.,5),w2=fbm(n*150.,4);
 vec2 off=(vec2(vn(n*160.),vn(n*160.+50.))-.5)*vec2(.0012,.0024);
 vec3 c=pow(textureLod(uMap,uv+off,0.).rgb,vec3(2.2))*1.3;
 c=max(c-vec3(.0052),0.);
 float I=dot(c,vec3(.33)),k=smoothstep(.02,.3,I);
 float lane=smoothstep(.45,.95,w1)*k*fbm(n*11.,3);
 c*=mix(1.,.5+w2,.3+.5*k);
 c*=exp(-lane*vec3(.35,.46,.6));
 float g=h3(ivec3(gl_FragCoord.xy,uFace)).x;
 c*=.72+.5*g+2.4*pow(g,40.);
 o=vec4(sqrt(c/2.),1);}`;

// 32 galaxy portraits, one per array layer
GLSL.galaxyFS = GLSL.head + GLSL.noise + `
in vec2 q; out vec4 o; uniform int uId;
vec3 disk(vec2 p,float seed,float m,float pitch,float bar,float gas,out float dust){
 float r=length(p),a=atan(p.y,p.x);vec3 s=vec3(p,seed);
 float wr=fbm(s*3.+seed,4)-.5,fine=fbm(s*16.,5),fil=ridge(s*9.+3.,5);
 float ph=m*(a-log(r+.015)/pitch)+wr*3.6;
 float c=.5+.5*cos(ph),arm=pow(c,2.6);
 float spur=pow(.5+.5*cos(ph*2.+1.7+wr*5.),4.)*.4;
 float on=smoothstep(bar*.75,bar*1.15+.06,r);
 float ex=exp(-r*4.6)*1.35;
 float lum=ex*(.24+on*(arm*1.55+spur)*(.35+1.3*fine));
 vec3 col=mix(vec3(1.,.80,.58),vec3(.60,.76,1.),smoothstep(.05,.42,r)*(.45+.55*arm))*lum;
 // star clusters and hydrogen clouds strung along the arms
 float kn=smoothstep(.66,.86,vn(s*vec3(38,38,1)))*arm*on*exp(-r*3.);
 float hk=smoothstep(.70,.88,vn(s*vec3(27,27,1)+9.))*arm*on*exp(-r*2.8);
 col+=gas*(kn*vec3(.55,.75,1.25)*.75+hk*vec3(1.25,.30,.42)*.75);
 float lane=pow(.5+.5*cos(ph+1.05),5.);
 dust=(lane*1.25+smoothstep(.45,.95,fil)*.75)*on*exp(-r*2.)*gas;
 col*=exp(-dust*vec3(1.1,1.55,2.1));
 if(bar>0.){float ba=.4,ca=cos(ba),sa=sin(ba);vec2 b=mat2(ca,-sa,sa,ca)*p;
  float B=exp(-pow(abs(b.x)/bar,2.6)*1.6-pow(abs(b.y)/(bar*.22),1.7));
  col+=vec3(1.,.80,.56)*B*.55*(1.-.55*smoothstep(.3,.8,fil)*smoothstep(0.,.05,abs(b.y)));}
 return col;}
vec3 bulge(vec2 p,float s,float a){float r=length(p)/s;return vec3(1.,.82,.60)*a*exp(-3.4*(pow(r+.004,.42)-.35));}
void main(){vec2 p=q;vec3 h=h3(ivec3(uId,7,3)),h2=h3(ivec3(uId,2,11));float sd=h.x*40.+float(uId);vec3 c=vec3(0);float d;
 if(uId<16){ // spirals, from face-on to steeply inclined
  float inc=mix(1.,.30,h.y*h.y*1.0+(uId%4==3?.45:0.)*.8);inc=max(inc,.24);
  vec2 g=vec2(p.x,p.y/inc);float m=uId%3==2?3.:2.;if(uId==13)m=5.;
  float bar=uId%4==1?.17+.1*h2.x:0.;
  c=disk(g,sd,m,mix(.20,.42,h2.y),bar,mix(.6,1.25,h2.z),d);
  c/=mix(1.,inc,.35);
  float nearSide=smoothstep(.02,-.05,p.y)*(1.-inc);
  c+=bulge(vec2(p.x,p.y/mix(1.,inc,.35)),.055+.05*h.z,.30)*exp(-d*nearSide*vec3(1.5,2.,2.6));
 }else if(uId<21){ // edge-on disks with a dust lane
  float w=(fbm(vec3(p.x*5.,sd,0.),3)-.5)*.02+p.x*p.x*(h.z-.5)*.06;float y=p.y-w,x=abs(p.x);
  float th=.022+.022*x;
  float cl=fbm(vec3(p.x*22.,p.y*70.,sd),4);
  c=mix(vec3(1.,.78,.54),vec3(.62,.76,1.),smoothstep(.08,.6,x))*exp(-abs(y)/th)*exp(-x*4.2)*(.5+1.1*cl)*1.3;
  c+=bulge(vec2(p.x,p.y*1.5),.07+.05*h.y,.33);
  float ln=exp(-pow(abs(y+.004)/(.0085+.004*cl),2.))*smoothstep(.85,.5,x);
  float wisp=smoothstep(.5,.85,ridge(vec3(p.x*13.,p.y*32.,sd),5))*exp(-abs(y)/.02)*smoothstep(.8,.3,x);
  c*=exp(-(ln*2.6+wisp*1.2)*vec3(.8,1.15,1.6));
 }else if(uId<26){ // ellipticals and lenticulars, with a swarm of globular clusters
  vec2 g=vec2(p.x,p.y/mix(.55,1.,h.y));c=bulge(g,.17,.27)*mix(vec3(1),vec3(1.,.93,.82),h.z);
  float gc=step(.985,h3(ivec3(floor((p+2.)*150.),uId)).x)*exp(-length(p)*4.);c+=gc*vec3(1.,.85,.65)*.12;
  if(uId==25){float r=length(vec2(p.x,(p.y)/.22));c*=exp(-1.7*exp(-pow((r-.23)/.05,2.))*step(p.y,0.06)*vec3(.8,1.1,1.5));}
 }else if(uId<29){ // irregulars
  vec2 g=p+.22*(vec2(fbm(vec3(p*3.,sd),4),fbm(vec3(p*3.,sd+9.),4))-.5);float r=length(vec2(g.x,g.y*1.7));
  float n=fbm(vec3(g*8.,sd),6),k=smoothstep(.62,.88,vn(vec3(p*34.,sd)));
  c=vec3(.66,.78,1.)*exp(-r*5.)*(.15+2.2*n*n)+vec3(1.,.8,.6)*exp(-pow(length(g*vec2(1.6,5.)),2.)*14.)*.3;
  c+=exp(-r*3.8)*k*vec3(.7,.75,1.2)*.9+exp(-r*3.4)*smoothstep(.70,.9,vn(vec3(p*21.,sd+4.)))*vec3(1.3,.32,.45)*.9;
  c*=exp(-smoothstep(.55,.9,ridge(vec3(p*7.,sd),5))*vec3(.7,.9,1.2));
 }else if(uId<31){ // interacting pairs with tidal tails
  vec2 a=p-vec2(-.17,-.05),b=p-vec2(.21,.12);float d2;
  c=disk(vec2(a.x,a.y/.75)*1.45,sd,2.,.55,0.,1.2,d)+bulge(a,.045,.28);
  mat2 R=mat2(.6,.8,-.8,.6);vec2 b2=R*b;c+=(disk(vec2(b2.x,b2.y/.45)*2.1,sd+5.,2.,-.5,0.,1.,d2)+bulge(b,.035,.28));
  float t=atan(p.y,p.x),r=length(p);float tail=exp(-pow((r-(.30+.13*t))/(.035+.03*r),2.))*smoothstep(-1.2,.5,t)*smoothstep(3.,1.2,t);
  c+=tail*vec3(.62,.74,1.)*.16*(.4+1.3*fbm(vec3(p*12.,sd),4));
 }else{ // ring galaxy
  vec2 g=vec2(p.x,p.y/.82);float r=length(g),n=fbm(vec3(g*14.,sd),5);
  c=bulge(g,.06,.3)+vec3(.55,.72,1.1)*exp(-pow((r-.47)/.065,2.))*(.12+1.1*n*n)*1.1;
  c+=exp(-pow((r-.47)/.05,2.))*smoothstep(.68,.88,vn(vec3(p*30.,sd)))*vec3(1.2,.45,.6)*.6;
  c+=vec3(.7,.8,1.)*.03*exp(-r*3.)*(1.+2.*n);
 }
 c*=smoothstep(1.,.62,length(q));c=max(c-.0022,0.);
 o=vec4(sqrt(clamp(c/1.6,0.,1.)),1);}`;

// A small emission nebula: teal oxygen inside, rose hydrogen rim, violet haze, dark dust
GLSL.nebulaFS = GLSL.head + GLSL.noise + `
in vec2 q; out vec4 o;
void main(){vec2 p=q*1.05;vec3 s=vec3(p*1.7,4.3);
 vec2 w=vec2(fbm(s+3.,6),fbm(s+vec3(9.,2.,7.),6))-.5;vec2 g=p+w*.75;
 float r=length(g*vec2(1.,1.18)),a=atan(g.y,g.x);
 float n=fbm(vec3(g*3.2,1.7),8),f=ridge(vec3(g*4.2+w,8.1),7),fine=ridge(vec3(g*11.+w*3.,2.2),6);
 float rim=exp(-pow((r-.47-.10*sin(a*3.+1.))/.15,2.)),core=exp(-r*r*7.),haze=exp(-r*r*3.4);
 vec3 c=vec3(.06,.62,.66)*core*(.35+1.7*n*n)*1.15;
 c+=vec3(.95,.13,.42)*rim*(.12+2.3*n*f)*.95;
 c+=vec3(.30,.20,.95)*haze*(.2+1.3*fbm(vec3(g*2.2,12.),5))*.42;
 c+=vec3(.75,.85,1.)*pow(fine,5.)*(core+.5*rim)*.9;
 c+=vec3(.20,.55,1.)*exp(-pow(length(p-vec2(-.34,.30))/.2,2.))*(.2+n)*.55;
 float dust=smoothstep(.50,.72,fbm(vec3(p*3.6+w*1.6,21.),7))*smoothstep(.75,.2,r);
 c*=exp(-dust*vec3(2.2,2.5,2.));
 for(int i=0;i<9;i++){vec3 h=h3(ivec3(i,5,2));float d=length(p-(h.xy-.5)*.42);c+=vec3(.75,.88,1.)*(exp(-d*d*(26000.-16000.*h.z))*2.+.0005/(d+.012)*h.z*exp(-d*9.));}
 c*=pow(smoothstep(1.,.25,length(q)+.35*(n-.5)),1.5);c=mix(c,c*c*1.1,.35);o=vec4(sqrt(clamp(c*.5,0.,1.)),1);}`;

GLSL.sceneFS = GLSL.head + GLSL.noise + GLSL.planck + `
#define NO 10
in vec2 q; out vec4 o;
uniform vec3 uX,uF,uR,uU; uniform vec2 uTan,uShift; uniform float uPix,uRc,uAc,uMass,uTime,uSpin,uGain,uVoid;
uniform mat3 uSky; uniform sampler2D uLut,uEsc,uTrail; uniform samplerCube uMilky; uniform sampler2DArray uGal;
uniform vec4 uAmt; // stars, milky way, galaxies, nebula
uniform sampler2D uNeb; uniform mat3 uNebM; // nebula axes in the scene frame
uniform float uDop; uniform int uN; uniform float uPaths;
uniform vec4 uOp[NO],uOv[NO],uOn[NO],uOu[NO],uOs[NO]; uniform vec4 uLight;
uniform vec4 uDisk; // on, outer radius, peak temperature (kK), brightness
const float K=10.,E=22025.4658,HP=.05;
float A,sA,u0; int ix; float fx; vec3 X,e;

// u=1/r and du/dphi along this pixel's light path, from the geodesic table
vec2 uAt(float ph){float y=clamp(ph/HP,0.,254.999);int j=int(y);float f=y-float(j);
 float a=mix(texelFetch(uLut,ivec2(ix,j),0).r,texelFetch(uLut,ivec2(ix+1,j),0).r,fx);
 float b=mix(texelFetch(uLut,ivec2(ix,j+1),0).r,texelFetch(uLut,ivec2(ix+1,j+1),0).r,fx);
 return vec2(u0*sin(A+ph)+mix(a,b,f),u0*cos(A+ph)+(b-a)/HP)/sA;}
float esc(float t){ // smooth (Catmull-Rom) lookup of the total bending angle
 int i=int(t);float f=t-float(i);
 #define G(k) texelFetch(uEsc,ivec2(clamp(i+k,256,1023),0),0).r
 float a=G(-1),b=G(0),c=G(1),d=G(2);if(i==256)a=2.*b-c;
 return b+.5*f*(c-a+f*(2.*a-5.*b+4.*c-d+f*(3.*(b-c)+d-a)));}
// Doppler and gravitational shift; L is the local ray direction, traced backwards
float shift(float r,vec3 v,float ut,vec3 L){float f=max(1.-uMass/r,1e-4);
 float gam=1./sqrt(max(1.-dot(v,v),1e-4));return mix(1.,sqrt(f/max(1.-uMass/uRc,1e-3))/(gam*(1.+dot(v,L))),uDop);}
vec3 tint(vec3 c,float g){g=clamp(g,0.,2.2);return c*pow(vec3(g),vec3(2.3,3.,3.8));}

vec3 fd(int f,vec2 u){return normalize(f==0?vec3(1,u):f==1?vec3(-1,u):f==2?vec3(u.x,1,u.y):f==3?vec3(u.x,-1,u.y):f==4?vec3(u,1):vec3(u,-1));}
vec3 galaxies(vec3 n,vec3 dx,vec3 dy,float N,float smax,float occ,float bright,int seed){
 vec3 a=abs(n);int f;vec2 u;
 if(a.x>=a.y&&a.x>=a.z){f=n.x>0.?0:1;u=n.yz/a.x;}else if(a.y>=a.z){f=n.y>0.?2:3;u=n.xz/a.y;}else{f=n.z>0.?4:5;u=n.xy/a.z;}
 vec2 g=(atan(u)*4./PI*.5+.5)*N;ivec2 c=ivec2(min(floor(g),N-1.));
 float foot=max(length(dx),length(dy)),cell=PI*.5/N;
 float vis=smoothstep(.25,.08,foot/cell);if(vis<=0.)return vec3(0);
 vec3 h=h3(ivec3(c,f*31+seed)),k=h3(ivec3(c.yx,f*17+seed+500));
 vec2 cu=(vec2(c)+.5+(h.xy-.5)*.5)/N;vec3 C=fd(f,tan((cu*2.-1.)*PI/4.));
 // galaxies gather in clusters and leave voids between them
 float web=.5+.5*sin(C.x*7.+2.*sin(C.y*5.+1.))*sin(C.y*8.+2.*sin(C.z*6.))*sin(C.z*7.+1.5*sin(C.x*6.)+.6);
 if(h.z>occ*(.35+1.5*web))return vec3(0);
 float s=smax*cell*mix(.3,1.,k.x*k.x),se=max(s,foot*1.1);
 vec3 T=normalize(cross(C,abs(C.z)<.8?vec3(0,0,1):vec3(1,0,0))),B=cross(C,T);
 float r=k.y*TAU,cr=cos(r),sr=sin(r);vec3 P=(cr*T+sr*B)/se,Q=(cr*B-sr*T)/se;
 vec2 p=vec2(dot(n,P),dot(n,Q));if(dot(p,p)>1.||dot(n,C)<0.)return vec3(0);
 int id=int(h3(ivec3(c,seed+f*7+90)).x*31.99);
 vec3 t=textureGrad(uGal,vec3(p*.5+.5,float(id)),vec2(dot(dx,P),dot(dx,Q))*.5,vec2(dot(dy,P),dot(dy,Q))*.5).rgb;t*=t*1.6;
 float red=k.z*k.z; // more distant ones are redder
 return t*mix(vec3(1),vec3(1.1,.78,.52),red*.8)*bright*mix(.45,1.15,k.z)*(s*s)/(se*se)*vis;}

vec3 nebula(vec3 n,vec3 dx,vec3 dy){vec3 a=n*uNebM;if(a.z<.3)return vec3(0);
 const float s=.17;vec2 p=a.xy/a.z/s;if(dot(p,p)>1.)return vec3(0);vec3 x=dx*uNebM/(a.z*s),y=dy*uNebM/(a.z*s);
 vec3 c=textureGrad(uNeb,p*.5+.5,x.xy*.5,y.xy*.5).rgb;return c*c*.62;}
vec3 sky(vec3 n,vec3 dx,vec3 dy){vec3 neb=uAmt.w>0.?nebula(n,dx,dy)*uAmt.w:vec3(0);n=uSky*n;dx=uSky*dx;dy=uSky*dy;
 vec3 m=textureGrad(uMilky,n,dx,dy).rgb;m*=m*2.;float ml=dot(m,vec3(.33));m=pow(mix(vec3(ml),m,.62),vec3(1.35))*vec3(.074,.082,.108);
 vec3 c=vec3(0);
 if(uAmt.z>0.){float oc=uAmt.z;
  c+=galaxies(n,dx,dy,6.,.17,.15*oc,.9,1);
  c+=galaxies(n,dx,dy,16.,.18,.13*oc,.7,2);
  c+=galaxies(n,dx,dy,44.,.18,.10*oc,.6,3);
  c*=exp(-30.*dot(m,vec3(.33)))*(.35+.55*min(oc,1.));}
 // empty space is a near-black blue, so the hole is the only true black
 return c+m*uAmt.y+neb+vec3(.0061,.0071,.0098)*uVoid;}

// lumpy, cratered rock: surface radius along direction n
float rock(vec3 n,float sd){float r=.82+.46*(fbm(n*1.35+sd,3)-.5)+.05*(vn(n*9.+sd)-.5);
 for(int k=0;k<2;k++){float z=2.1+2.7*float(k);vec3 g=n*z+sd,ce=floor(g);vec3 f=ce+.5+(h3(ivec3(ce)+k*7)-.5)*.5;float dd=length(g-f);r-=.16/z*smoothstep(.40,.08,dd)-.03/z*smoothstep(.12,.0,abs(dd-.42));}
 return r;}
vec4 body(int i,vec3 P,vec3 T,vec3 L,float w){ // straight-line hit against object i, near its position
 vec3 O=uOp[i].xyz;float R=uOp[i].w,r0=length(O);int kind=int(uOv[i].w);
 float s=dot(O-P,T);vec3 C=P+T*s-O;float d=length(C);
 float s0=uOs[i].w;vec3 ax=normalize(vec3(.30+.28*sin(s0*2.),1.,.22*cos(s0*3.))*(kind>10?vec3(.45,1,.45):vec3(1)));vec4 res=vec4(0);bool gas=kind==1||kind==10;
 vec3 ld=uLight.w>.5?uLight.xyz-O:uLight.xyz;ld=normalize(ld);
 float hs=1e9;
 if(kind==7||kind==8){ // asteroid or comet nucleus: march to the lumpy surface
  float sd=s0,sp=uSpin*.10+s0;vec3 t1=normalize(cross(ax,vec3(0,0,1))),t2=cross(ax,t1);t1=cos(sp)*t1+sin(sp)*t2;t2=cross(ax,t1);
  mat3 B=mat3(t1,ax,t2);vec3 el=vec3(1.,.66+.12*sin(sd),.72);vec3 q=((P+T*s-O)*B)/R/el,v=(T*B)/el;float vl=length(v);v/=vl;
  float tb=dot(q,v);vec3 qc=q-v*tb;float dd=length(qc),t=-sqrt(max(1.21-dd*dd,0.)),mn=1e9;bool hit=false;
  float ww=w/R;if(dd<1.1+ww){for(int k=0;k<22;k++){vec3 x=qc+v*t;float l=length(x),g=l-rock(x/l,sd);mn=min(mn,g);if(g<.004){hit=true;break;}t+=max(g*.7,.006);if(t>1.1)break;}
   float cov=hit?1.:smoothstep(ww,-ww*.2,mn);if(ww>.5)cov=max(cov,smoothstep(ww*1.6,0.,dd));
   if(cov>0.){vec3 x=qc+v*t,n=normalize(x);vec3 a1=normalize(cross(n,vec3(.3,.8,.5))),a2=cross(n,a1);float h0=rock(n,sd),e=.045;
    vec3 nn=normalize(n*h0-a1*(rock(normalize(n+a1*e),sd)-h0)/e-a2*(rock(normalize(n+a2*e),sd)-h0)/e);vec3 Nw=normalize(B*(nn/el));
    float al=.55+.8*fbm(n*9.+sd,4);vec3 c=uOs[i].rgb*(kind==8?vec3(.30,.27,.26):vec3(.46))*al;
    res=vec4(c*(max(dot(Nw,ld),0.)*1.7+.10+.34*max(-dot(Nw,T),0.)),cov);}}
  if(kind==8){float a=.42*exp(-max(d/R-.55,0.)*2.1)*(.55+.9*fbm(vec3(C/R*1.3+sd),3))*smoothstep(2.4,1.2,d/R)*(1.-res.a);vec3 cg=vec3(.55,.85,1.)*.9;
   res.rgb=(res.rgb*res.a+cg*a)/max(res.a+a,1e-4);res.a+=a;}
  if(res.a>0.)res.rgb=tint(res.rgb,shift(r0,uOv[i].xyz,1.,L));return res;}
 if(kind>=11){ // flat systems: planets' orbits, a planet-forming disk, a dust ring
  float qn=dot(T,ax);float sr=dot(O-P,ax)/(abs(qn)<1e-4?1e-4:qn);vec3 g=P+T*sr-O;float rr=length(g)/R,fw=max(w/R/max(abs(qn),.15),1e-4);vec3 t1=normalize(cross(ax,vec3(0,0,1))),t2=cross(ax,t1);
  float an=atan(dot(g,t2),dot(g,t1));vec3 em=vec3(0);float a=0.;
  if(rr<1.+fw){
   if(kind==11){float rad4[4]=float[4](.173,.319,.638,1.-1.5*fw);vec3 cc[4]=vec3[4](vec3(1.,.74,.5),vec3(1.,.86,.6),vec3(.6,.95,1.),vec3(.42,.58,1.));
    for(int k=0;k<4;k++){float l=smoothstep(fw*1.5+.004,fw*.4,abs(rr-rad4[k]))*.75;float pa=uSpin*.05/pow(rad4[k],1.5)*.2+float(k)*2.1+s0;vec2 pp=rad4[k]*vec2(cos(pa),sin(pa))-rr*vec2(cos(an),sin(an));
     float dt=smoothstep(fw+.03,fw*.5+.016,length(pp));em+=(cc[k]*l*.8+cc[k]*dt*2.2)*(1.-a*.5);a=max(a,max(l,dt));}
    em/=max(a,1e-3);em*=a;
   }else if(kind==12){float gp=1.;gp-=.8*smoothstep(.035,.012,abs(rr-.13))+.75*smoothstep(.045,.015,abs(rr-.33))+.45*smoothstep(.03,.01,abs(rr-.50))+.7*smoothstep(.06,.03,abs(rr-.65))+.65*smoothstep(.045,.02,abs(rr-.78));
    float n=.75+.5*fbm(vec3(rr*30.,cos(an)*2.+s0,sin(an)*2.),4);a=smoothstep(1.,.86,rr)*mix(.30,.94,clamp(gp,0.,1.));
    em=mix(vec3(1.25,.72,.36),vec3(.95,.30,.13),smoothstep(.05,.85,rr))*exp(-rr*1.1)*1.7*n*max(gp,.12)*a;
   }else{float n=.7+.6*fbm(vec3(cos(an)*9.,sin(an)*9.,rr*24.+s0),5);float l=smoothstep(.885-fw,.925,rr)*smoothstep(1.+fw,.965,rr);a=l*.9+.10*exp(-pow((rr-.3)/.3,2.));
    em=vec3(.74,.86,1.15)*(l*1.15*n*(1.+.5*cos(an+s0))+.06*exp(-pow((rr-.3)/.3,2.)));}}
  float gl=exp(-pow(d/(R*.035+w),2.))+.25*exp(-d/(R*.07+w));vec3 sc=kind==12?vec3(1.3,.85,.5):kind==13?vec3(.85,.95,1.25):vec3(1.25,1.08,.8);
  if(d>R*1.02)gl=0.;em+=sc*gl*3.;a=max(a,min(gl,1.));
  if(a>.003){res=vec4(em/a,a);res.rgb=tint(res.rgb,shift(r0,uOv[i].xyz,1.,L));}return res;}
 if(d<R+w){float hh=sqrt(max(R*R-d*d,0.));hs=s-hh;vec3 N=normalize(C-T*hh);
  float sp=uSpin*.12+float(i);vec3 t1=normalize(cross(ax,vec3(0,0,1))),t2=cross(ax,t1);
  vec3 b=vec3(dot(N,t1),dot(N,ax),dot(N,t2));b.xz=mat2(cos(sp),sin(sp),-sin(sp),cos(sp))*b.xz;
  vec3 c;float dif=max(dot(N,ld),0.),emit=0.,sd=uOs[i].w;vec3 em=vec3(0);
  if(kind==0){float n=fbm(b*2.1+sd,7),l=smoothstep(.50,.525,n);
   vec3 land=mix(vec3(.10,.20,.06),vec3(.42,.32,.18),smoothstep(.52,.68,n+.12*abs(b.y)));
   c=mix(vec3(.012,.05,.14)+.05*smoothstep(.44,.5,n)*vec3(.1,.6,.7),land,l);
   c=mix(c,vec3(.85),smoothstep(.80,.90,abs(b.y)+.12*(n-.5)));
   vec3 H=normalize(ld-T);c+=(1.-l)*pow(max(dot(N,H),0.),60.)*.8;
   float cl=fbm(b*vec3(3.,6.,3.)+vec3(fbm(b*4.,3))*1.6+sd+uSpin*.01,6);c=mix(c,vec3(.9),smoothstep(.50,.72,cl)*.9);
   em=vec3(.25,.5,1.)*pow(1.-max(-dot(N,T),0.),3.)*(dif+.06)*.9;
  }else if(gas||kind==6){float y=b.y,wv=fbm(b*vec3(3.,9.,3.)+sd,5)-.5;
   float bd=fbm(vec3(sd,y*8.+wv*1.1,1.),5),b2=fbm(vec3(sd+7.,y*30.+wv*3.,2.),3);
   c=kind==10?mix(vec3(.82,.72,.58),vec3(.46,.25,.14),smoothstep(.34,.66,bd))*(.72+.55*b2):kind==1?mix(vec3(.72,.56,.33),vec3(.50,.35,.18),smoothstep(.3,.7,bd))*(.85+.3*b2):uOs[i].rgb*mix(.62,1.,smoothstep(.25,.75,bd))*(.9+.2*b2);
   vec2 sv=vec2(atan(b.z,b.x)-1.,(y+.32)*2.6);if(kind==10)c=mix(c,vec3(.62,.20,.10),.8*smoothstep(.34,.2,length(sv)));
   if(kind==1){float ry=dot(ld,ax);vec3 hp=N*R;float tt=-dot(hp,ax)/ry;float rr=length(hp+ld*tt)/R;if(tt>0.&&rr>1.25&&rr<2.25)dif*=.45;}
  }else if(kind==2){float n=fbm(b*3.+sd,6);c=vec3(.40,.39,.37)*(.45+.9*n);
   for(int k=0;k<3;k++){float z=3.+float(k)*4.5;vec3 g=b*z+sd,ce=floor(g);vec3 f=ce+.5+(h3(ivec3(ce)+k)-.5)*.5;float dd=length(g-f);c*=1.-.45*smoothstep(.34,.26,dd)+.5*smoothstep(.05,0.,abs(dd-.33));}
  }else if(kind==3){float n=ridge(b*2.6+sd,6);c=vec3(.05,.045,.045)*(.6+n);
   float cr=smoothstep(.66,.93,n);em=vec3(1.9,.42,.06)*cr*cr*2.2+vec3(1.6,.2,.02)*.1*smoothstep(.4,.8,n);
  }else if(kind==9){float n=fbm(b*2.4+sd,7),n2=fbm(b*7.+sd,4);c=mix(vec3(.62,.27,.12),vec3(.24,.11,.07),smoothstep(.48,.64,n))*(.75+.5*n2);c=mix(c,vec3(.88),smoothstep(.90,.94,abs(b.y)+.05*(n2-.5)));
   em=vec3(.9,.5,.3)*pow(1.-max(-dot(N,T),0.),4.)*dif*.25;
  }else if(kind==4){float n=fbm(b*7.+uSpin*.03,5),n2=ridge(b*16.+uSpin*.05,3);float mu=max(-dot(N,T),0.);
   c=vec3(0);dif=0.;em=pow(bb(uOs[i].x),vec3(mix(1.7,1.3,smoothstep(3.,6.,uOs[i].x))))*mix(vec3(.92,.40,.30),vec3(1),smoothstep(3.,5.2,uOs[i].x))*(1.+1.7*n+.7*n2)*(.28+.72*mu)*mix(.62,.32,smoothstep(3.,40.,R/w));em*=1.-.75*smoothstep(.70,.80,fbm(b*3.+40.,4));
  }
  if(uOn[i].w>0.){vec3 hue=.55+.75*(.5+.5*cos(TAU*(uOn[i].w+vec3(0.,.33,.67))));c*=hue;if(kind==3)em=dot(em,vec3(.5))*hue*hue;}
  c=c*(dif*1.55+.055+.05*max(-dot(N,T),0.))+em;
  res=vec4(c,smoothstep(R+w,R-w,d));}
 if(kind==1){float qn=dot(T,ax);float sr=dot(O-P,ax)/(abs(qn)<1e-4?1e-4:qn);vec3 g=P+T*sr-O;float rr=length(g)/R;
  if(rr>1.25&&rr<2.25){float n=vn(vec3(rr*42.,3.,1.))*.5+vn(vec3(rr*13.,9.,1.))*.5;
   float a=smoothstep(1.25,1.35,rr)*smoothstep(2.25,2.18,rr)*(.25+.85*n)*(1.-.92*smoothstep(.035,.015,abs(rr-1.93)));
   float ps=dot(g,ld);float sh=ps<0.&&length(g-ld*ps)<R?.12:1.;
   vec4 rc=vec4(vec3(.78,.68,.54)*(.55+.6*n)*sh*1.1,a);
   if(sr<hs){res.rgb=mix(res.rgb*res.a,rc.rgb,rc.a);res.a=res.a+rc.a-res.a*rc.a;res.rgb/=max(res.a,1e-4);}
   else{float ra=rc.a*(1.-res.a);res.rgb=(res.rgb*res.a+rc.rgb*ra)/max(res.a+ra,1e-4);res.a+=ra;}}}
 if(res.a>0.){float g=shift(r0,uOv[i].xyz,1.,L);res.rgb=tint(res.rgb,g);}
 return res;}

vec4 diskAt(vec3 p,float r,float cosi,vec3 L){
 float inr=3.,outr=uDisk.y;float a=atan(p.z,p.x);
 float om=sqrt(.5/(r*r*r));float P=90.;vec2 acc=vec2(0);
 for(int k=0;k<2;k++){float t=mod(uTime+float(k)*P*.5,P),w=1.-abs(2.*t/P-1.);float b=a+om*(t-P*.5);
  vec3 s=vec3(cos(b)*r*.55,sin(b)*r*.55,r*2.6+float(k)*31.);
  float n=fbm(s*vec3(1.,1.,1.),5),m=ridge(vec3(cos(b)*r*1.3,sin(b)*r*1.3,r*4.5+float(k)*9.),4);acc+=vec2(n*.6+m*.4,1.)*w;}
 float n=smoothstep(.22,.78,acc.x/acc.y);
 float ed=smoothstep(inr,inr*1.08,r)*smoothstep(outr,outr*.72,r);
 float F=pow(inr/r,3.)*(1.-.985*sqrt(inr/r))/.0585;
 float v=sqrt(.5/(r-1.));vec3 vv=v*normalize(vec3(p.z,0,-p.x));
 float g=shift(r,vv,1.,L);float T=uDisk.z*pow(max(F,.0004),.25)*g;
 vec3 c=bb(T)*pow(max(F,0.),.8)*pow(g,3.6)*(.25+1.6*n*n)*uDisk.w*.95;
 float al=1.-exp(-ed*(.35+3.2*n)*1.5/max(cosi,.12));
 return vec4(c,al);}

void main(){
 vec2 v=(q-uShift)*uTan;vec3 d=normalize(uF+v.x*uR+v.y*uU);X=uX;
 float ca=-dot(d,X);vec3 pr=d+ca*X;float lp=length(pr);e=lp>1e-7?pr/lp:uR;
 A=atan(lp,ca);sA=max(sin(A),2e-4);u0=1./uRc;
 float t=A>uAc?256.+log(1.+(A-uAc)/(PI-uAc)*E)/K*767.:255.-log(1.+(uAc-A)/uAc*E)/K*255.;
 t=clamp(t,0.,1023.);ix=A>uAc?clamp(int(t),256,1022):clamp(int(t),0,254);fx=clamp(t-float(ix),0.,1.);
 float S=PI-A+esc(max(t,256.));
 vec3 n=cos(S)*X+sin(S)*e;vec3 dx=dFdx(n),dy=dFdy(n);
 vec3 bg=vec3(0);float edge=smoothstep(-.7,.7,(A-uAc)/uPix);
 if(edge>0.){float lim=.6;dx*=min(1.,lim/max(length(dx),1e-6));dy*=min(1.,lim/max(length(dy),1e-6));
  bg=sky(n,dx,dy)*edge*uGain;float g=mix(1.,1./sqrt(max(1.-uMass/uRc,.02)),uDop);bg*=pow(vec3(min(g,2.6)),vec3(1.6,2.2,3.));}
 vec3 col=vec3(0);float Tr=1.;
 // objects: nearest hit along the path
 float Sm=A>uAc?S:12.7;vec4 ob=vec4(0);float op=1e9;
 for(int i=0;i<uN;i++){vec3 O=uOp[i].xyz;float R=uOp[i].w*(uOv[i].w==1.?2.3:uOv[i].w==8.?2.4:uOv[i].w==7.?1.12:1.05)+uPix*uRc;
  vec3 N=cross(X,e);if(abs(dot(O,N))>R)continue;
  float r0=length(O),p0=atan(dot(O,e),dot(O,X));
  for(int k=0;k<2;k++){float ph=p0+(k==1?TAU:0.);
   if(k==0&&ph<0.){if(ph>-.7&&uRc>r0*.5)ph=0.;else{ph+=TAU;k=1;}}
   if(ph>Sm+.8)continue;ph=min(ph,max(Sm-.03,0.));
   vec3 P,Tt,rad,tan_;vec2 u;bool ok=true;
   for(int m=0;m<6;m++){u=uAt(ph);
    if(m<3){float ur=u.x*r0;if(ur<.55||ur>1.7){ph=max(ph+clamp((1./r0-u.x)/(abs(u.y)<1e-5?1e-5:u.y),-1.,1.),0.);continue;}}
    if(u.x<=1e-4||u.x>=1.){ok=false;break;}
    rad=cos(ph)*X+sin(ph)*e;tan_=cos(ph)*e-sin(ph)*X;P=rad/u.x;Tt=normalize(-u.y/u.x*rad+tan_);
    if(m==5)break;
    vec3 C=P+Tt*dot(O-P,Tt);ph=max(ph+clamp(atan(dot(C,tan_),dot(C,rad)),-.6,.6),0.);}
   if(!ok||ph>op||ph>Sm)continue;
   if(length(P-O)>R*4.+1.)continue;
   float f=sqrt(max(1.-uMass*u.x,1e-3));vec3 L=normalize(-u.y/u.x/f*rad+tan_);
   if(ph<1e-4&&dot(O-P,Tt)<0.)continue;
   vec4 h=body(i,P,Tt,L,uPix*length(P-uRc*X)*.8+1e-5);
   if(h.a>0.){ob=ob.a>0.&&h.a<1.?vec4(mix(ob.rgb,h.rgb,h.a),max(h.a,ob.a)):h;op=ph;}
  }}
 // disk: every crossing of its plane, front to back
 bool done=ob.a<=0.;
 if(uDisk.x>.5){float p0=atan(-X.y,e.y);if(p0<0.)p0+=PI;if(p0>=PI)p0-=PI;
  for(int k=0;k<4;k++){float ph=p0+float(k)*PI;if(ph>12.6)break;vec2 u=uAt(ph);
   if(!done&&ph>op){col+=Tr*ob.a*ob.rgb;Tr*=1.-ob.a;done=true;}
   if(u.x>=1.||(k>0&&u.x<=0.))break;if(u.x<=0.)continue;
   float r=1./u.x;if(r<3.||r>uDisk.y)continue;
   vec3 rad=cos(ph)*X+sin(ph)*e,ta=cos(ph)*e-sin(ph)*X;float f=sqrt(max(1.-uMass*u.x,1e-3));
   vec3 L=normalize(-u.y/u.x/f*rad+ta);vec4 c=diskAt(rad*r,r,abs(L.y),L);col+=Tr*c.a*c.rgb;Tr*=1.-c.a;}}
 if(!done){col+=Tr*ob.a*ob.rgb;Tr*=1.-ob.a;}
 // orbit paths, drawn where light from them really arrives
 if(uPaths>0.)for(int i=0;i<uN;i++){vec3 N=uOn[i].xyz;float p0=atan(-dot(X,N),dot(e,N));if(p0<0.)p0+=PI;
  for(int k=0;k<2;k++){float ph=p0+float(k)*PI;if(ph>op)break;vec2 u=uAt(ph);if(u.x>=1.||u.x<=.002)break;
   vec3 rad=cos(ph)*X+sin(ph)*e,ta=cos(ph)*e-sin(ph)*X;float r=1./u.x;vec3 U=uOu[i].xyz,V=cross(N,U);
   float bh=fract((uOu[i].w-atan(dot(rad,V),dot(rad,U)))/TAU);
   float y=bh*127.;int j=int(y);float r1=texelFetch(uTrail,ivec2(j,i),0).r,r2=texelFetch(uTrail,ivec2(min(j+1,127),i),0).r;
   if(r1<=0.||r2<=0.)continue;float rt=mix(r1,r2,y-float(j));
   vec3 Tt=normalize(-u.y/u.x*rad+ta);float w=uPix*length(rad*r-uRc*X)/max(abs(dot(Tt,N)),.16)*.65;
   float a=smoothstep(w*1.6,w*.4,abs(r-rt))*pow(1.-bh,1.4)*uPaths*Tr;
   col+=a*uOs[i].rgb*(uOv[i].w==4.?.0:1.)+a*(uOv[i].w==4.?bb(uOs[i].x):vec3(0));}}
 col+=Tr*bg;o=vec4(min(col,vec3(60)),1.-Tr);}`;

// Catalogue stars as points. Each is placed where its light reaches the camera,
// once for the direct image and once for the image wrapped round the far side.
GLSL.starVS = GLSL.head + GLSL.planck + `
in vec2 aP; in vec2 aM; out vec3 vC; out float vS;
uniform vec3 uX,uF,uR,uU; uniform vec2 uTan,uShift,uRes; uniform mat3 uSky; uniform sampler2D uInv;
uniform float uImg,uFlux,uPx,uG;
void main(){gl_Position=vec4(2,2,2,1);gl_PointSize=1.;vC=vec3(0);vS=1.;
 vec2 f=aP*2.-1.;vec3 n=vec3(f,1.-abs(f.x)-abs(f.y));if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.);
 n=normalize(n)*uSky; // transpose: sky frame to scene frame
 float c=dot(n,uX);vec3 p=n-c*uX;float s=length(p);if(s<1e-6)return;vec3 e=p/s;float th=atan(s,c);
 float S=uImg<.5?th:TAU-th;if(uImg>.5)e=-e;
 float y=S/TAU*2047.;int i=min(int(y),2046);vec2 a=texelFetch(uInv,ivec2(i,0),0).rg,b=texelFetch(uInv,ivec2(i+1,0),0).rg;
 if(a.x<=0.||b.x<=0.)return;vec2 v=mix(a,b,y-float(i));
 float mu=clamp(abs(sin(v.x)/max(s,1e-4)*v.y),0.,60.);
 float mag=aM.x*255./16.-2.;float F=exp2(-1.3288*(mag-6.2))*mu*uFlux;if(F<.12)return;
 vec3 d=-uX*cos(v.x)+e*sin(v.x);float z=dot(d,uF);if(z<.02)return;
 vec2 q=vec2(dot(d,uR),dot(d,uU))/z/uTan+uShift;if(abs(q.x)>1.05||abs(q.y)>1.05)return;
 float ci=aM.y*2.4-.4;float T=4.6*(1./(.92*ci+1.7)+1./(.92*ci+.62))*uG;
 vec3 col=mix(vec3(1),bb(clamp(T,1.5,40.)),1.15);
 float I=pow(F,.60)*smoothstep(.12,.9,F);float sz=2.1+1.15*log2(1.+I*.35);
 gl_PointSize=min(sz*uPx,24.);vS=sz;vC=max(col,0.)*min(I*.85,14.);gl_Position=vec4(q,0,1);}`;
GLSL.starFS = GLSL.head + `
in vec3 vC; in float vS; out vec4 o;
void main(){vec2 p=(gl_PointCoord*2.-1.);float r2=dot(p,p);if(r2>1.)discard;float r=sqrt(r2)*vS*.5;
 float a=exp(-r*r*3.4)+.006/(.3+r*r)*(1.-r2);o=vec4(vC*a,0);}`;

GLSL.downFS = GLSL.head + `in vec2 q;out vec4 o;uniform sampler2D uT;uniform vec2 uTx;
void main(){vec2 u=q*.5+.5;vec3 c=vec3(0);for(int y=-1;y<=1;y+=2)for(int x=-1;x<=1;x+=2)c+=min(texture(uT,u+vec2(x,y)*uTx).rgb,vec3(12));
 c*=.25;float l=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(.55,1.6,l),1);}`;
// Glow: blur while shrinking step by step, then blur again while growing back, which leaves no pixel grid
GLSL.shrinkFS = GLSL.head + `in vec2 q;out vec4 o;uniform sampler2D uT;
void main(){vec2 u=q*.5+.5,t=1./vec2(textureSize(uT,0));vec3 c=texture(uT,u).rgb*4.;
 for(int y=-1;y<=1;y+=2)for(int x=-1;x<=1;x+=2)c+=texture(uT,u+vec2(x,y)*t).rgb;o=vec4(c/8.,1);}`;
GLSL.tent = `vec3 tent(sampler2D T,vec2 u){vec2 t=1./vec2(textureSize(T,0));vec3 c=vec3(0);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=texture(T,u+vec2(x,y)*t).rgb*float((2-abs(x))*(2-abs(y)));return c/16.;}`;
GLSL.growFS = GLSL.head + GLSL.tent + `in vec2 q;out vec4 o;uniform sampler2D uT;uniform float uK;void main(){o=vec4(tent(uT,q*.5+.5)*uK,1);}`;
GLSL.finalFS = GLSL.head + GLSL.tent + `in vec2 q;out vec4 o;uniform sampler2D uT,uB;uniform float uExp;
void main(){vec3 c=texture(uT,q*.5+.5).rgb;
 c+=tent(uB,q*.5+.5)*.10;c*=uExp;
 c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c=clamp(c,0.,1.);
 c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
 float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));o=vec4(c+(n-.5)/255.,1);}`;
