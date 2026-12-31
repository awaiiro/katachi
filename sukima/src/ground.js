// Ground, baked once on the GPU: height, colour and roughness of iron, rim, soil and litter at 0.2 mm, then slopes from the height
const NOISE = `
uvec3 pcg(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 h3(ivec2 p,int s){return vec3(pcg(uvec3(ivec3(p,s))))/4294967295.;}
float gn(vec2 p,int s){ivec2 i=ivec2(floor(p));vec2 f=p-floor(p),u=f*f*f*(f*(f*6.-15.)+10.);
 #define G(o) dot(normalize(h3(i+o,s).xy*2.-1.+1e-5),f-vec2(o))
 return 1.5*mix(mix(G(ivec2(0,0)),G(ivec2(1,0)),u.x),mix(G(ivec2(0,1)),G(ivec2(1,1)),u.x),u.y);}
float fbm(vec2 p,int o,int s){float a=.5,r=0.;for(int i=0;i<o;i++){r+=a*gn(p,s+i);p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.5;}return r;}
vec3 cell(vec2 p,int s){ivec2 i=ivec2(floor(p));vec2 f=p-floor(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 o=ivec2(x,y);vec3 h=h3(i+o,s);float d=length(vec2(o)+h.xy-f);if(d<a){b=a;a=d;id=h.z;}else b=min(b,d);}return vec3(a,b,id);}
`;
const GRATE = { P: 6.0, N: 7, SW: 2.02, SL: 12.4, SR: 1.35, HX: 25, HZ: 17.2, R: 1.7, T: 2.7, LIP: .3 };
const GRATE_GLSL = `
const vec2 HP=vec2(${GRATE.HX.toFixed(2)},${GRATE.HZ.toFixed(2)});
float rr2(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float slotSD(vec2 p){float k=${(GRATE.N / 2 - .5).toFixed(2)},i=clamp(floor(p.x/${GRATE.P.toFixed(2)}+${(GRATE.N % 2 / 2).toFixed(2)})+${(.5 - GRATE.N % 2 / 2).toFixed(2)},-k,k);p.x-=i*${GRATE.P.toFixed(2)};return rr2(p,vec2(${GRATE.SW.toFixed(2)},${GRATE.SL.toFixed(2)}),${GRATE.SR.toFixed(2)});}
`;
const BAKE_FS = `#version 300 es
precision highp float;precision highp int;in vec2 q;uniform float uHalf,uFine;uniform vec2 uOrg;uniform int uPit;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
${NOISE}${GRATE_GLSL}
// the skin of the casting: flat flakes, long and crooked, each a little higher or lower and tilted its own way. x: 0 in the groove .. 1 on the flake, y: height, z: which one
vec3 flake(vec2 p,int s){ivec2 i=ivec2(floor(p));vec2 f=p-floor(p);float a=9.,b=9.;vec3 k=vec3(0.);vec2 e0=vec2(0.);for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ivec2 o=ivec2(x,y);vec3 h=h3(i+o,s);vec2 d=vec2(o)+h.xy-f;float t=h.z*37.7;vec2 e=vec2(cos(t),sin(t));float l=length(vec2(dot(d,e)*.66,dot(d,vec2(-e.y,e.x))*1.30));if(l<a){b=a;a=l;k=h;e0=d;}else b=min(b,l);}
 float t=k.x*81.;return vec3(smoothstep(.02,.20,b-a),k.y-.5+.75*dot(e0,vec2(cos(t),sin(t))),k.z);}
void soil(vec2 p,out float h,out vec3 a){
 vec2 w=p+.5*vec2(fbm(p*.6,3,11),fbm(p*.6,3,12));float big=fbm(p*.13,3,20),mid=fbm(w*.9,5,21),cl=1.-smoothstep(0.,.75,cell(w*1.15,23).x),fine=fbm(p*7.,4,24),g=cell(p*8.5,25).x;
 h=big*.7+mid*.34+cl*.13+fine*.045+(.5-g)*.035;
 float damp=smoothstep(-.12,.25,-big-.3*mid);a=mix(vec3(.026,.0150,.0066),vec3(.050,.0300,.0135),smoothstep(-.35,.4,mid+fine*.6));a=mix(a,vec3(.017,.010,.005),damp*.75);a*=.82+.5*(cell(p*8.5,25).z-.2)*.6+.25*fine;
}
void iron(vec2 p,float e,float rusty,float dirt,inout float h,out vec3 a,out float ro,out float f0){
 vec2 w=p+.16*vec2(fbm(p*1.7,4,1),fbm(p*1.7,4,2));float big=fbm(p*.22,3,7),mid=fbm(p*.9,4,8),fine=fbm(p*13.,3,6);
 float calm=smoothstep(-.20,.30,mid*.8+big*.8); // some of the casting is smoother than the rest
 float rag=fbm(w*3.6,6,37);vec2 wf=w+.10*vec2(fbm(p*5.,3,66),fbm(p*5.,3,67));vec3 k1=flake(wf*2.1,3),k2=flake(wf*4.3+7.,4);float br1=smoothstep(-.30,.22,fbm(p*1.6+4.,3,68)),br2=smoothstep(-.10,.35,fbm(p*1.9+15.,3,69)),groove=max((1.-k1.x)*(.25+.75*br1),(1.-k2.x)*.62*br2);
 float worn=smoothstep(.60,.05,e)*(.75+.5*mid);float amp=mix(1.15,.42,calm)*(1.-.72*clamp(worn,0.,1.)); // smooth where feet pass and near the edges, coarse elsewhere
 float g=(.34+.62*k1.y+.30*k2.y*br2-1.10*groove+.24*rag)*amp+fine*mix(.16,.11,worn),top=(1.-groove)*smoothstep(-.9,.8,k1.y+.4*k2.y);
 vec3 pc=cell(p*.95,9);float pit=smoothstep(.22,.06,pc.x)*step(.80,pc.z)+.7*smoothstep(.12,.03,cell(p*3.1,10).x)*step(.86,cell(p*3.1,10).z);{float cl=smoothstep(.10,.42,fbm(p*.55+17.,3,42));vec3 q1=cell(p*2.2,43),q2=cell(p*5.2,44);pit+=cl*(smoothstep(.30,.08,q1.x)*step(.45,q1.z)+.6*smoothstep(.30,.10,q2.x)*step(.35,q2.z));}
 float edge=1.-smoothstep(.0,.42+.3*mid,e);
 h+=mix(.056,.040,uFine)*g+.060*big+.028*mid-.055*pit;float grit=0.;if(uFine>.5){float s1=cell(w*15.,48).x,s2=cell(p*29.+5.,49).x;grit=(.55-s1*s1*1.6)+.5*(.5-s2*s2*1.6)+.35*fbm(p*46.,3,47);h+=.0110*grit*mix(1.,.30,edge)*(1.-.35*calm);} // the sand of the mould, only in the near patch
 float wear=clamp(smoothstep(.15,.75,g+mid*.45)*.42*(1.-calm*.6)+edge*(.75+.5*mid)+.30*clamp(worn,0.,1.)-.4*pit,0.,1.);if(uFine>.5)wear=clamp(edge*(.85+.5*mid)+.16*clamp(worn,0.,1.)*smoothstep(.1,.8,grit)+.40*top*(.45+.55*amp)*(.45+.55*smoothstep(-.5,.5,grit))-.4*pit,0.,1.); // close up the edges shine, and a little the tops
 a=mix(vec3(.0165,.0132,.0106),vec3(.0125,.0102,.0085),calm)*(1.+.7*fine+.35*mid);a=mix(a,vec3(.0190,.0125,.0075),.55*groove);ro=mix(.74,.64,calm)+.1*fine+.08*uFine;f0=.028;a*=1.+uFine*(.15+.4*grit);
 a=mix(a,vec3(.024,.021,.018),wear*.8);ro=mix(ro,mix(.50,.42,uFine),wear);f0=mix(f0,mix(.050,.058,uFine),wear);
 float rs=smoothstep(.10,.50,fbm(p*vec2(.40,.33)+3.,6,30)+.16*fbm(p*2.3,4,31)-.20+rusty+.12*pit-.10*g);
 float spot=smoothstep(.16,.05,cell(p*1.7+20.,38).x+.10*fbm(p*8.,3,39))*step(.80,cell(p*1.7+20.,38).z);a=mix(a,vec3(.060,.052,.042),spot*.45);ro=mix(ro,.85,spot*.6); // dried drops
 vec3 rc=mix(vec3(.150,.062,.024),vec3(.070,.032,.018),smoothstep(-.25,.25,fbm(p*3.1,4,33)));rc=mix(rc,vec3(.26,.125,.045),smoothstep(.25,.55,fbm(p*6.,3,35)));
 a=mix(a,rc,rs*.85);ro=mix(ro,.90,rs);f0=mix(f0,.04,rs);h+=rs*(.014*fbm(p*9.,3,36)+.006);
 float du=smoothstep(-.05,-.50,g)*smoothstep(-.35,.35,fbm(p*.33+11.,4,40)+.05)+.30*smoothstep(.10,.55,fbm(p*.6+5.,5,41));du=clamp(du+.5*pit,0.,1.)*(1.-edge*.85);{float dd=dirt*smoothstep(-.35,.25,fbm(p*1.1+7.,4,45)-.3*g);du=max(du,dd);h+=.03*dd;}
 vec3 dc=vec3(.040,.026,.016)*(1.+.6*fine);a=mix(a,dc,du*mix(.36,.62,clamp(dirt,0.,1.)));ro=mix(ro,.93,du*.8);f0=mix(f0,.04,du*.8);
}
float seg(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));}
// cast mark, half worn away: T-2, raised letters, corners rounded by feet
float mark(vec2 p){p=(p-vec2(19.2,14.75))/1.35;p.y=-p.y;if(abs(p.x)>1.6||abs(p.y)>.8)return 0.;p+=.03*vec2(fbm(p*2.,3,65),fbm(p*2.,3,66));vec2 q=p+vec2(.80,0.);float d=min(seg(q,vec2(-.27,.36),vec2(.27,.36)),seg(q,vec2(0.,.36),vec2(0.,-.38)));d=min(d,seg(p,vec2(-.24,0.),vec2(.08,0.)));q=p-vec2(.72,0.);
 vec2 c=q-vec2(0.,.13);float a=atan(c.y,c.x),l=length(c);d=min(d,a>-.70&&a<2.95?abs(l-.235):min(length(c-.235*vec2(cos(-.70),sin(-.70))),length(c-.235*vec2(cos(2.95),sin(2.95)))));d=min(d,min(seg(q,vec2(.18,-.022),vec2(-.24,-.38)),seg(q,vec2(-.24,-.38),vec2(.27,-.38))));
 return smoothstep(.125,.045,d)*(.35+.65*smoothstep(-.40,.10,fbm(p*1.6+5.,4,64)));}
void main(){
 vec2 p=q*uHalf+uOrg;float hs;vec3 as;soil(p,hs,as);
 if(uPit==1){float m=smoothstep(2.,11.,p.y+2.*fbm(p*.2,2,60));float h=-7.6+hs*1.5+m*3.4;as*=.07;as=mix(as,vec3(.003,.002,.0015),.35);o0=vec4(h,1.,.003,1.);o1=vec4(sqrt(as),1.);return;}
 float sd=rr2(p,HP,${GRATE.R.toFixed(2)})+.05*fbm(p*.9,4,57),ds=slotSD(p),h,ro=.9,f0=.04,kind=1.;vec3 a;
 float wob=.05*fbm(p*.8,3,50);
 if(sd<=0.){ // plate
  float chip=smoothstep(.30,.62,fbm(p*1.15,4,58))*.34;float e=min(ds-chip*.5*smoothstep(.5,.0,ds),-sd-chip*.6),R=.20+.16*fbm(p*.5,3,51)+.09*fbm(p*2.6,3,52),t=clamp(1.-e/max(.09,R+chip*.5),0.,1.);h=-${GRATE.LIP.toFixed(2)}*(1.-sqrt(max(0.,1.-t*t)));
  float rg=(-sd-1.45+wob*.5)/.27,rb=sqrt(max(0.,1.-rg*rg));h+=.13*rb*(.75+.4*fbm(p*.6,3,46)); // cast ridge along the border
  float dirt=.95*smoothstep(1.,.0,abs(abs(rg)-1.25)/.9)*step(1.,abs(rg))+.55*smoothstep(.9,.0,length(max(abs(p)-HP+3.6,0.))*-1.+2.6)*smoothstep(3.6,1.8,-sd);e=min(e,mix(9.,.12,smoothstep(.35,.9,rb)));
  float rusty=.36*smoothstep(1.5,.1,-sd)*(.6+fbm(p*.3,2,53)*2.2)+.06*smoothstep(.8,.1,ds);h+=.095*mark(p);iron(p,e,rusty,dirt,h,a,ro,f0);kind=0.;
  float spl=smoothstep(4.5,.2,-sd)*smoothstep(-9.,12.,p.y+3.*fbm(p*.3,3,59))*smoothstep(-.30,.40,fbm(p*1.3,5,61)+.18*fbm(p*7.,3,62));a=mix(a,as*.62,spl*.62);ro=mix(ro,.95,spl);f0=mix(f0,.04,spl);h+=.018*spl*fbm(p*8.,3,63);
 }else if(sd<1.9){ // gap, then the frame it lies in
  float f=min(sd-.34,1.9-sd),t=clamp(1.-f/.28,0.,1.);
  if(f>0.){h=-.02-.28*(1.-sqrt(max(0.,1.-t*t)));iron(p+31.,f,.22,.0,h,a,ro,f0);kind=0.;}else{h=-1.5;a=vec3(.02);ro=.95;}
  float fill=-.62+.55*fbm(p*.45,3,54)+.18*fbm(p*3.,4,55);if(sd<.36&&fill>h){h=fill;a=as*.62;ro=.95;f0=.04;kind=1.;}
 }else{h=-1.;a=as;}
 // soil: lies against the frame, creeps over it here and there
 float over=smoothstep(.6,3.6,sd),hg=mix(-.62,-.18,over)+hs*mix(.45,1.,over)+.55*smoothstep(.05,.45,fbm(p*.16+2.,3,56))*smoothstep(4.,1.,sd)*step(0.,sd)-.35*smoothstep(1.6,.2,sd);
 if(sd>.3&&hg>h){float k=smoothstep(0.,.05,hg-h);h=hg;a=mix(a,as,k);ro=mix(ro,.94,k);f0=.04;kind=1.;}
 if(ds<0.){h=-${GRATE.LIP.toFixed(2)};a=vec3(0.);}
 o0=vec4(h,ro,f0,kind);o1=vec4(sqrt(max(a,0.)),1.);
}`;
const QUAD_VS = `#version 300 es
out vec2 q;void main(){q=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(q,0.,1.);}`;
const COPY_FS = `#version 300 es
precision highp float;uniform sampler2D uA,uB;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;void main(){ivec2 i=ivec2(gl_FragCoord.xy);o0=texelFetch(uA,i,0);o1=texelFetch(uB,i,0);gl_FragDepth=clamp(.5-o0.x/24.,0.,1.);}`;
// litter: stones, crumbs, chips and straws, each one shaped in the shader and laid in by height
const STAMP_VS = `#version 300 es
precision highp float;precision highp int;uniform sampler2D uA;uniform float uHalf,uWide;uniform vec2 uOrg;uniform int uPit,uType,uSeed;uniform vec4 uSize;uniform vec4 uDens; // min max power aspect; soil frame plate gap
out vec2 v;flat out vec4 r1;flat out vec4 r2;flat out vec4 geo;
${NOISE}${GRATE_GLSL}
void main(){vec3 a=h3(ivec2(gl_InstanceID,uSeed),1),b=h3(ivec2(gl_InstanceID,uSeed),2),c=h3(ivec2(gl_InstanceID,uSeed),3);
 vec2 p=(a.xy*2.-1.)*uWide;float s=mix(uSize.x,uSize.y,pow(a.z,uSize.z)),asp=1.+(uSize.w-1.)*(.5+.5*b.y);
 float dens=1.;if(uPit==0){float sd=rr2(p,HP,${GRATE.R.toFixed(2)}),ds=slotSD(p);dens=sd>1.9?uDens.x:sd>.34?uDens.y:sd>0.?uDens.w:uDens.z*(1.+3.*smoothstep(3.,.2,-sd));if(sd<=0.&&ds<s*1.02+.12)dens=0.;dens*=.25+1.5*smoothstep(-.35,.35,fbm(p*.21,3,70+uType));}
 float an=b.x*6.2832,cs=cos(an),sn=sin(an);v=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec2 l=v*vec2(s*asp,s)*1.08,w=p+vec2(cs*l.x-sn*l.y,sn*l.x+cs*l.y);
 float h=textureLod(uA,(p-uOrg)/uHalf*.5+.5,0.).x;r1=vec4(b,c.x);r2=vec4(c.yz,fract(a.x*917.),fract(a.y*731.));geo=vec4(h,s,asp,an);
 gl_Position=c.z<dens?vec4((w-uOrg)/uHalf,0.,1.):vec4(9.);}`;
const STAMP_FS = `#version 300 es
precision highp float;precision highp int;in vec2 v;flat in vec4 r1,r2,geo;uniform int uType;uniform float uDark;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
${NOISE}
void main(){float s=geo.y,asp=geo.z,z=0.;vec2 p=v*1.08;vec3 a;float ro=.92,f0=.04;int id=int(r1.x*65535.);vec2 pc=vec2(p.x*asp,p.y);
 if(uType==0){ // stone: a rounded lump cut by flats
  float d=1.-dot(p,p)*(1.+.25*gn(p*2.2+r1.yz*40.,id&255));if(d<=0.)discard;z=sqrt(d);
  for(int i=0;i<5;i++){vec3 h=h3(ivec2(id,i),5);float t=h.x*6.2832,e=mix(.35,1.25,h.y);vec3 n=vec3(cos(t)*cos(e),sin(t)*cos(e),sin(e));z=min(z,(mix(.62,.92,h.z)-dot(n.xy,p))/n.z);}
  if(z<.03)discard;float g=fbm(pc*s*16.+r1.yz*90.,4,17);z+=g*.10;
  float c=r2.x;a=c<.34?vec3(.135,.110,.088):c<.60?vec3(.235,.170,.110):c<.78?vec3(.175,.160,.145):c<.90?vec3(.075,.065,.058):c<.965?vec3(.36,.31,.24):vec3(.52,.48,.41);a*=(.75+.5*r2.y)*(1.+.7*g);ro=mix(.70,.92,r2.z);z=(z-.34)*s*mix(.6,1.,r2.w);
 }else if(uType==1){ // crumb of soil
  float g=fbm(p*2.4+r1.yz*50.,4,19),d=1.-dot(p,p)*(1.+.8*g);if(d<=0.)discard;z=(sqrt(d)*(1.+.35*g)-.35)*s;a=mix(vec3(.112,.080,.054),vec3(.238,.182,.128),r2.x)*(1.+.8*g);
 }else if(uType==2){ // chip of an old leaf
  float g=fbm(pc*1.3+r1.yz*50.,3,18),d=1.-pow(abs(p.x),2.6)-pow(abs(p.y),2.)+.9*g;if(d<=.12)discard;z=.05+s*(.10*p.y*p.y*r2.w+.12*p.x*(r2.z-.5)+.05*g)+.035;float ve=smoothstep(.10,.0,abs(p.y))+.5*smoothstep(.2,.0,abs(fract((pc.x+abs(p.y)*.8)*2.2)-.5));
  a=mix(vec3(.17,.108,.058),vec3(.31,.222,.130),r2.x);a=mix(a,vec3(.085,.052,.032),step(.62,r2.y));a*=1.+.6*g;a*=1.+.25*ve;z+=.012*ve;ro=.72;
 }else{ // straw, needle, thin twig
  float cur=.55*(r2.z-.5)*(1.-p.x*p.x)*3.,y=p.y*4.-cur*1.6,d=1.-y*y;if(d<=0.||abs(p.x)>.96)discard;z=sqrt(d)*s*.25+.02+.10*s*(1.-p.x*p.x)*r2.w;a=mix(vec3(.33,.245,.135),vec3(.115,.072,.043),smoothstep(.35,.7,r2.x));a*=.8+.4*fbm(vec2(pc.x*3.,y*2.)+r1.yz*30.,3,16)+.2;ro=.66;
 }
 float h=geo.x+z;o0=vec4(h,ro,uDark<.1?.003:f0,2.);o1=vec4(sqrt(clamp(a*uDark,0.,1.)),1.);gl_FragDepth=clamp(.5-h/24.,0.,1.);}`;
const SLOPE_FS = `#version 300 es
precision highp float;uniform sampler2D uA;uniform float uTexel,uR;uniform vec3 uSun;out vec4 o;
float H(ivec2 i){ivec2 z=textureSize(uA,0)-1;return texelFetch(uA,clamp(i,ivec2(0),z),0).x;}
void main(){ivec2 i=ivec2(gl_FragCoord.xy);float c=H(i),l=H(i-ivec2(1,0)),r=H(i+ivec2(1,0)),d=H(i-ivec2(0,1)),u=H(i+ivec2(0,1));vec2 s=clamp(vec2(r-l,u-d)/(2.*uTexel),-6.,6.);
 float b=0.,w=0.;for(int k=0;k<12;k++){float t=float(k)*2.399963,q=3.+float(k)*1.5;b+=H(i+ivec2(vec2(cos(t),sin(t))*q*uR));w+=1.;}float m=1.;
#ifdef LITE
 // the small shadows of grains and flakes, kept with the ground: the sun does not move
 for(int k=1;k<=10;k++){float t=.022*float(k)*(1.+.09*float(k));m=min(m,1.-smoothstep(.0,.012+.05*t,H(i+ivec2(round(uSun.xz*t/uTexel)))-c-uSun.y*t-.004));}
#endif
 o=vec4(s,b/w-c,m);}`;

// gl helpers come from render.js (T: texture maker, prog, fbo)
// near: { x, z, half, size }: the same ground again, finer, around the flowers
function bakeGround(g, k, size, wide, pit, near) {
  const half = near ? near.half : wide, ratio = near ? (wide / size) / (near.half / near.size) : 1, org = p => { g.uniform1f(p.u.uHalf, half); g.uniform1f(p.u.uWide, wide); g.uniform2f(p.u.uOrg, near ? near.x : 0, near ? near.z : 0); g.uniform1f(p.u.uFine, near ? 1 : 0); }; if (near) size = near.size;
  const mk = (f, m = true) => k.tex(size, size, f, m, m ? g.LINEAR : g.NEAREST), fine = near && g.getExtension('EXT_color_buffer_float'); // half floats make terraces at 0.08 mm
  const a0 = mk(fine ? g.RGBA32F : g.RGBA16F, false), a1 = mk(g.RGBA8, false), n = mk(g.RGBA16F); let b0 = mk(fine ? g.RGBA32F : g.RGBA16F, !fine), b1 = mk(g.RGBA8, !fine);
  const dep = g.createRenderbuffer(); g.bindRenderbuffer(g.RENDERBUFFER, dep); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT24, size, size);
  const f0 = k.fbo([a0, a1]), f1 = k.fbo([b0, b1], dep), f2 = k.fbo([n]); g.viewport(0, 0, size, size); g.disable(g.BLEND); g.disable(g.CULL_FACE); g.bindVertexArray(k.empty);
  // the heavy one goes in tiles, so no single draw holds the card for long
  let p = k.prog(QUAD_VS, BAKE_FS); g.useProgram(p.p); org(p); g.uniform1i(p.u.uPit, pit ? 1 : 0); g.bindFramebuffer(g.FRAMEBUFFER, f0); g.disable(g.DEPTH_TEST); g.enable(g.SCISSOR_TEST);
  const t = size / 4; for (let i = 0; i < 16; i++) { g.scissor((i & 3) * t, (i >> 2) * t, t, t); g.drawArrays(g.TRIANGLES, 0, 3); g.flush(); } g.disable(g.SCISSOR_TEST);
  g.bindFramebuffer(g.FRAMEBUFFER, f1); g.enable(g.DEPTH_TEST); g.depthFunc(g.ALWAYS); g.depthMask(true); p = k.prog(QUAD_VS, COPY_FS); g.useProgram(p.p); k.bind(p, 'uA', a0, 0); k.bind(p, 'uB', a1, 1); g.drawArrays(g.TRIANGLES, 0, 3); g.depthFunc(g.LESS);
  p = k.prog(STAMP_VS, STAMP_FS); g.useProgram(p.p); k.bind(p, 'uA', a0, 0); org(p); g.uniform1i(p.u.uPit, pit ? 1 : 0); g.uniform1f(p.u.uDark, pit ? .03 : .22);
  const area = wide * wide / 2116, put = (type, seed, n, size, dens) => { g.uniform1i(p.u.uType, type); g.uniform1i(p.u.uSeed, seed); g.uniform4fv(p.u.uSize, size); g.uniform4fv(p.u.uDens, dens); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, Math.round(n * area)); g.flush(); };
  put(1, 1, 60000, [.03, .34, 3.6, 1.5], [.8, .10, .003, .9]); put(0, 2, 90000, [.025, .13, 2.2, 1.4], [.9, .16, .030, .9]); put(0, 3, 9000, [.10, .46, 3.4, 1.35], [.75, .05, .006, .5]);
  put(2, 4, 3000, [.08, .40, 2.8, 2.2], [.8, .12, .012, .5]); put(3, 5, 9500, [.05, .13, 1.6, 26], [.75, .14, .012, .5]); put(3, 6, 900, [.12, .26, 1.6, 24], [.7, .1, .004, .3]); put(0, 7, 120, [.45, 1.0, 1.8, 1.3], [.7, 0, 0, 0]);
  g.disable(g.DEPTH_TEST); g.bindFramebuffer(g.FRAMEBUFFER, f2); p = k.prog(QUAD_VS, SLOPE_FS); g.useProgram(p.p); k.bind(p, 'uA', b0, 0); g.uniform1f(p.u.uTexel, 2 * half / size); g.uniform1f(p.u.uR, ratio); if (k.lite) g.uniform3fv(p.u.uSun, V3.norm(k.sun)); g.drawArrays(g.TRIANGLES, 0, 3);
  if (fine) { const c0 = mk(g.RGBA16F), c1 = mk(g.RGBA8), f3 = k.fbo([c0, c1]); g.bindFramebuffer(g.FRAMEBUFFER, f3); p = k.prog(QUAD_VS, COPY_FS); g.useProgram(p.p); k.bind(p, 'uA', b0, 0); k.bind(p, 'uB', b1, 1); g.drawArrays(g.TRIANGLES, 0, 3); g.deleteFramebuffer(f3); g.deleteTexture(b0); g.deleteTexture(b1); b0 = c0; b1 = c1; }
  for (const x of [b0, b1, n]) { g.bindTexture(g.TEXTURE_2D, x); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); if (k.aniso) g.texParameterf(g.TEXTURE_2D, k.aniso.TEXTURE_MAX_ANISOTROPY_EXT, k.anisoN || 8); }
  [a0, a1].forEach(x => g.deleteTexture(x)); [f0, f1, f2].forEach(x => g.deleteFramebuffer(x)); g.deleteRenderbuffer(dep); return { h: b0, a: b1, n, half, near, px: size };
}
