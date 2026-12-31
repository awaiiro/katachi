// The camera: every sub-picture draws the scene once with one point of the lens, one point of the sun and one piece of sky, each with its
// own shadow map; the mean of them is the photograph (true depth of field, half shadow, sky occlusion, one bounce off the ground).
const LIGHT = `
uniform mat4 uC,uC0;layout(location=1)out vec4 vel;layout(location=2)out vec4 open;uniform float uPl;vec3 noSh=vec3(0.);
void move(vec3 p,vec3 p0){vec4 a=uC*vec4(p,1.),b=uC0*vec4(p0,1.);vel=vec4((a.xy/a.w-b.xy/b.w)*.5,a.w,uPl);} // where this point was one picture ago
uniform vec3 uEye,uSun,uSun0,uSunE,uSky,uSkyE,uBnc,uBncE;uniform mat4 uSunM,uSkyM;uniform highp sampler2DShadow uSunS,uSunO,uSkyS; // uSunO: only what lets no light through; a petal's shadow keeps .26 of the sun
uniform sampler2D uGobo,uGA,uGH,uGN;uniform float uHalf,uBias;uniform vec4 uFm;uniform float uAir; // for the film, all 0 otherwise: how much is taken away of colour, light coming through, cast shadow, everything; uAir: no leaves above
const float PI=3.14159265;
float shad(highp sampler2DShadow s,mat4 m,vec3 p){vec3 q=(m*vec4(p,1.)).xyz*.5+.5;if(any(greaterThan(abs(q-.5),vec3(.4999))))return 1.;return texture(s,q);}
#ifdef LITE
uniform mat4 uStaM;uniform vec2 uJt;uniform sampler2D uSunT; // a phone: uSunS holds only the plants, uSunT how much light the thing in the way lets through, uSunO iron and soil, drawn once
#endif
float shad4(highp sampler2DShadow s,mat4 m,vec3 p){vec3 q=(m*vec4(p,1.)).xyz*.5+.5;if(any(greaterThan(abs(q-.5),vec3(.4995))))return 1.;vec2 t=1.15/vec2(textureSize(s,0));return .25*(texture(s,q+vec3(t.x,.4*t.y,0.))+texture(s,q+vec3(-.4*t.x,t.y,0.))+texture(s,q+vec3(-t.x,-.4*t.y,0.))+texture(s,q+vec3(.4*t.x,-t.y,0.)));}
float gobo(vec3 p){vec2 q=p.xz-uSun0.xz/uSun0.y*p.y;return mix(texture(uGobo,q/110.+.5).r,1.,uAir);}
float ggx(vec3 N,vec3 V,vec3 L,float r,float f0,out float F){vec3 h=normalize(V+L);float a=r*r,a2=a*a,nh=max(dot(N,h),0.),nv=max(dot(N,V),1e-3),nl=max(dot(N,L),0.),d=nh*nh*(a2-1.)+1.;F=f0+(1.-f0)*pow(1.-max(dot(V,h),0.),5.);float D=a2/(PI*d*d),k=a*.5,G=1./(4.*mix(nv,1.,k)*mix(nl,1.,k)+1e-4);return D*G*F*nl;}
// R: colour seen on the lit side, T: colour of the light that comes through (0 for solid things), wrap: how soft a solid takes light
vec3 shade(vec3 P,vec3 N,vec3 V,vec3 R,vec3 T,float ro,float f0,float ao,float wrap,float micro){
 vec3 o=vec3(0.);R=mix(R,vec3(.30,.29,.27),uFm.x);T*=1.-max(uFm.x,uFm.y);float F,nl=dot(N,uSun),s;{vec3 q=P+uSun*uBias+N*(nl>0.?uBias:-uBias);
#ifdef LITE
 s=0.;if(micro>.01){vec3 b=(uStaM*vec4(q,1.)).xyz*.5+.5;s=any(greaterThan(abs(b-.5),vec3(.499)))?1.:texture(uSunO,b+vec3(uJt,0.));if(s>0.)s*=mix(shad4(uSunS,uSunM,q),1.,texture(uSunT,(uSunM*vec4(q,1.)).xy*.5+.5).r)*gobo(P)*micro;}}
#else
 s=mix(mix(shad4(uSunS,uSunM,q),shad4(uSunO,uSunM,q),.26),1.,uFm.z)*gobo(P)*micro;}
#endif
 vec3 d=R*max((nl+wrap)/(1.+wrap),0.)/(1.+wrap)/PI+T*max(-nl,0.)/PI;float sq=nl>0.?ggx(N,V,uSun,ro,f0,F):0.;d=uSunE*(d+min(sq,6.));o+=d*s;
 float ns=dot(N,uSky),k=(ns>0.||T.g>0.)?shad(uSkyS,uSkyM,P+uSky*.05+N*(ns>0.?.06:-.06)):0.;k=mix(k,1.,uFm.z);if(k>0.){float sp=ns>0.?ggx(N,V,uSky,max(ro,.3),f0,F):0.;o+=uSkyE*k*ao*(R*max(ns,0.)/PI+T*max(-ns,0.)/PI+min(sp,4.));}
 if(P.y>.05){float nb=dot(N,uBnc);vec3 q=P+uBnc*(P.y/-uBnc.y);vec2 u=q.xz/uHalf*.5+.5;vec3 gc=textureLod(uGA,u,5.).rgb;gc*=gc;float gs=shad(uSunS,uSunM,q+uSun*.12)*gobo(q);o+=gc*uSunE*uSun0.y/PI*gs*uBncE*(R*max(nb,0.)/PI+T*max(-nb,0.)/PI);}
 if(uFm.w>0.)o=mix(o,vec3(.004),uFm.w);noSh=o+d*(micro-s);return o;}
`;
const GRID_VS = `#version 300 es
precision highp float;precision highp int;uniform mat4 uM;uniform sampler2D uGH;uniform float uHalf,uDrop;uniform int uGrid;out vec3 P;
#ifdef LITE
uniform vec4 uWin;uniform float uLod;void main(){int n=uGrid+1;vec2 p=clamp(uWin.xy+vec2(gl_VertexID%n,gl_VertexID/n)*uWin.zw,-uHalf,uHalf);P=vec3(p.x,textureLod(uGH,p/uHalf*.5+.5,uLod).x-uDrop,p.y);gl_Position=uM*vec4(P,1.);}
#else
void main(){int n=uGrid+1;vec2 u=vec2(gl_VertexID%n,gl_VertexID/n)/float(uGrid);P=vec3((u.x*2.-1.)*uHalf,textureLod(uGH,u,0.).x,(u.y*2.-1.)*uHalf);gl_Position=uM*vec4(P,1.);}
#endif
`;
const GRID_FS = `#version 300 es
precision highp float;precision highp int;in vec3 P;layout(location=0)out vec4 o;uniform int uPit;uniform vec4 uPart; // film: 1 only the iron, 2 only the soil, cut to y, z
uniform sampler2D uFA,uFH,uFN;uniform vec4 uNear;
${NOISE}${LIGHT}${GRATE_GLSL}
void main(){if(uPit==0&&slotSD(P.xz)<0.)discard;if(uPart.x>0.){float e=rr2(P.xz,HP,${GRATE.R.toFixed(2)})-1.9;if(uPart.x<1.5?e>0.:(e<0.||abs(P.x)>uPart.y||abs(P.z)>uPart.z))discard;}vec2 u=P.xz/uHalf*.5+.5;vec4 h=texture(uGH,u,-.6);vec3 a=texture(uGA,u,-.8).rgb;vec4 n=texture(uGN,u,-.8);
 // close up the fine patch takes over
 vec2 fu=(P.xz-uNear.xy)/uNear.z*.5+.5,gx=dFdx(fu)*.6,gy=dFdy(fu)*.6;float fw=uPit==1?0.:uNear.w*smoothstep(.031,.018,max(length(gx),length(gy))*uNear.z*2./.6)*smoothstep(1.,.88,max(abs(fu.x-.5),abs(fu.y-.5))*2.);
 if(fw>0.){h=mix(h,textureGrad(uFH,fu,gx,gy),fw);a=mix(a,textureGrad(uFA,fu,gx,gy).rgb,fw);n=mix(n,textureGrad(uFN,fu,gx,gy),fw);}a*=a;vec3 N=normalize(vec3(-n.x,1.,-n.y)),V=normalize(uEye-P);
 // down in the slots the lit strip would end in the straight shadow of a bar: the soil loses itself in the dark before that, here sooner, there later
 if(uPit==1){float n0=fbm(P.xz*.55,4,71)+.55*fbm(P.xz*2.1,3,72);a*=smoothstep(0.,1.5,-slotSD(P.xz-uSun.xz/uSun.y*P.y)-1.5*(n0+.32))*smoothstep(-3.,8.5,P.z+5.*n0);}
 float ao=clamp(1.-n.z*9.,.25,1.),mi=1.;
#ifdef LITE
 mi=n.w; // baked with the ground
#else
 vec2 d=uSun.xz;for(int i=1;i<=10;i++){float t=.022*float(i)*(1.+.09*float(i)),H=(fw>.5?textureLod(uFH,(P.xz+d*t-uNear.xy)/uNear.z*.5+.5,1.).x:textureLod(uGH,(P.xz+d*t)/uHalf*.5+.5,0.).x)-h.x-uSun.y*t;mi=min(mi,1.-smoothstep(.0,.012+.05*t,H-.004));}
#endif
 vec3 PG=P;
#ifdef LITE
 PG.y=max(P.y,h.x); // the net is coarser than the ground it stands for
#endif
 o=vec4(shade(PG,N,V,a,vec3(0.),max(h.y,.25),h.z,ao,0.,mi)*(uPit==1?1.:smoothstep(1.,.86,max(abs(P.x),abs(P.z))/uHalf)),1.);open=vec4(noSh*(uPit==1?1.:smoothstep(1.,.86,max(abs(P.x),abs(P.z))/uHalf)),1.);if(uFm.w>0.)o.rgb=mix(o.rgb,uPit==1?vec3(.002):vec3(.92,.97,1.)*(.003+.060*pow(clamp((h.x+.95)/1.35,0.,1.),3.))*(.35+.65*clamp(.75-.9*(n.x+n.y),0.,1.6)),uFm.w);move(P,P);}`;
// the thickness of the iron, seen inside the slots
const WALL_VS = `#version 300 es
precision highp float;layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;uniform mat4 uM;out vec3 P;out vec3 N0;void main(){P=aP;N0=aN;gl_Position=uM*vec4(aP,1.);}`;
const WALL_FS = `#version 300 es
precision highp float;precision highp int;in vec3 P;in vec3 N0;layout(location=0)out vec4 o;
${NOISE}${LIGHT}
vec3 bump(vec3 N,float h){vec3 a=dFdx(P),b=dFdy(P),r1=cross(b,N),r2=cross(N,a);float d=dot(a,r1);vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(d)*N-g);}
void main(){vec3 N=normalize(N0);vec2 q=vec2(dot(P.xz,vec2(-N.z,N.x))+P.x*.37,P.y);float w=pow(1.-abs(gn(q*2.7,3)),3.),f=fbm(q*9.,3,6),m=fbm(q*vec2(.8,.35),4,7);N=bump(N,.018*w+.016*f);
 float rs=smoothstep(-.12,.30,m+.10*f),du=smoothstep(.0,.5,fbm(q*vec2(1.5,.6)+9.,4,9)+.10);vec3 a=mix(vec3(.050,.044,.040),mix(vec3(.17,.068,.026),vec3(.075,.034,.019),smoothstep(-.3,.3,f)),rs*.8);a=mix(a,vec3(.17,.125,.082),du*.5);
 o=vec4(shade(P,N,normalize(uEye-P),a,vec3(0.),mix(.55,.88,rs),mix(.10,.04,rs),1.,0.,1.),1.);open=vec4(noSh,1.);move(P,P);}`;
const CUT = `
// what is missing from a leaf or a petal: bites, holes, tears. Returns the distance left to the cut edge (below 0: gone)
float cut(int m,vec2 U,float sd){float u=U.x,x=U.y*2.-1.,ax=abs(x),d=1.;
 if(m==10||m==3){float a=x*(m==10?3.:1.02),k=fract(sd*17.3);vec2 l=u*vec2(cos(a),sin(a));if(m==10||k>.72){float a0=(fract(sd*41.7)-.5)*(m==10?2.6:1.5),w=(m==10?.30:.26)*(.6+.8*fract(sd*5.1)),q=(a-a0)/w,b=.24*(.5+fract(sd*23.))*sqrt(max(0.,1.-q*q))+.03*sin(a*31.+sd*50.)*step(abs(q),1.);d=min(d,1.-u-b);}
  if(m==10||k<.12){vec2 c=vec2(.42+.2*fract(sd*13.7),(fract(sd*29.)-.5)*.34);vec2 e=l-c;float t=atan(e.y,e.x);d=min(d,length(e*vec2(1.,1.15))-.034*(.7+.6*fract(sd*61.))*(1.+.13*sin(t*2.+sd*20.)+.10*sin(t*5.+sd*47.)+.05*sin(t*11.+sd*90.)));}}
 else if(m==0&&sd>.92){float b=.10+.30*(sd-.92)*12.*smoothstep(.9,-.6,x*(sd>.96?1.:-1.))+.035*sin(x*17.+sd*90.);d=1.-u-b;}
 else if(m==4&&sd>.5){float a=(U.y-.63)*70.;d=1.-u-.10*max(0.,1.-abs(a))-.02*step(abs(a),1.);}
 else if(m==7){vec2 q=vec2(u*5.,x*1.6)+sd*60.;d=.47+.25*(1.-smoothstep(.5,1.,ax))-fbm(q*1.3+31.,3,16);}
 return d;}
`;
const PLANT_VS = `#version 300 es
precision highp float;precision highp int;layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aU;layout(location=3)in vec4 aM;layout(location=4)in vec2 aJ;
uniform mat4 uM;uniform highp sampler2D uJ;uniform vec4 uFl;out vec3 P;out vec3 P0;out vec3 N0;out vec2 U;flat out vec2 K;
// the head turns about the stem's end, the whole gives way with the stem, thin edges tremble
vec3 bend(vec3 p,inout vec3 n,int row,vec2 fl){int j=int(aJ.x+.5);vec4 a=texelFetch(uJ,ivec2(j,row),0),b=texelFetch(uJ,ivec2(j,row+1),0);
 float an=length(a.zw)*aJ.y;if(an>1e-5){vec3 k=normalize(vec3(a.w,0.,-a.z)),r=p-b.xyz;float c=cos(an),s=sin(an);p=b.xyz+r*c+cross(k,r)*s+k*dot(k,r)*(1.-c);n=n*c+cross(k,n)*s+k*dot(k,n)*(1.-c);}
 vec2 d=a.xy*aM.z;p.xz+=d;p.y-=dot(d,d)*.045;return p+n*aM.w*b.w*(sin(fl.x+aM.y*40.+aU.y*3.)+.6*sin(fl.y+aM.y*70.-aU.y*5.));}
void main(){vec3 n=aN,m=aN;P=bend(aP,n,0,uFl.xy);P0=bend(aP,m,2,uFl.zw);N0=n;U=aU;K=aM.xy;gl_Position=uM*vec4(P,1.);}`;
const DEPTH_FS = `#version 300 es
precision highp float;precision highp int;in vec3 P;uniform int uPit;${GRATE_GLSL}void main(){if(uPit==0&&slotSD(P.xz)<0.)discard;}`;
const PDEPTH_FS = `#version 300 es
precision highp float;precision highp int;in vec2 U;flat in vec2 K;uniform int uFrame;uniform float uLeak;${NOISE}${CUT}
#ifdef THRU
out vec4 o;
#endif
void main(){int m=int(K.x+.5);
#ifndef WHOLE
 if(cut(m,U,K.y)<0.)discard;
#endif
 float t=(m==0||m==4||m==5)?.26:(m==3||m==10)?.14:(m==6||m==13||m==8)?.07:0.;
#ifdef THRU
 o=vec4(t);
#else
 if((uLeak>1.5?t/.26:uLeak*t)>h3(ivec2(gl_FragCoord.xy),uFrame).x)discard;
#endif
}`;
const WDEPTH_FS = `#version 300 es
precision highp float;void main(){}`;
const PLANT_FS = `#version 300 es
precision highp float;precision highp int;in vec3 P;in vec3 P0;in vec3 N0;in vec2 U;flat in vec2 K;layout(location=0)out vec4 o;
${NOISE}${LIGHT}${CUT}
vec3 bump(vec3 N,float h){vec3 a=dFdx(P),b=dFdy(P),r1=cross(b,N),r2=cross(N,a);float d=dot(a,r1);vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(d)*N-g);}
float line(float x,float w){float f=abs(fract(x)-.5)*2.;return smoothstep(1.-w,1.,f);}
void main(){
 int m=int(K.x+.5);float sd=K.y,u=U.x,x=U.y*2.-1.,ax=abs(x);vec3 V=normalize(uEye-P),N=normalize(N0),R,T=vec3(0.);float ro=.5,f0=.035,b=0.,wrap=0.,ao=1.;
#ifdef WHOLE
 float ct=1.;
#else
 float ct=cut(m,U,sd);if(ct<0.)discard;
#endif
 if(m==0){ // daisy petal
  float g=cos(x*PI*3.),f=gn(vec2(x*9.+sd*30.,u*1.6),1),f2=gn(vec2(x*24.,u*3.+sd*20.),2);b=.006*g*smoothstep(.02,.3,u)+.0040*f+.0016*f2;
  R=vec3(.70,.70,.685)*(1.+.035*f+.03*f2);T=vec3(.255,.25,.20)*(1.+.10*f+.14*f2-.10*g);float bs=smoothstep(.26,.02,u);R=mix(R,vec3(.60,.62,.33),bs*.75);T=mix(T,vec3(.20,.22,.05),bs);
  float sp=smoothstep(.42,.6,gn(vec2(x*2.,u*5.)+sd*50.,4))*step(.45,sd);R*=1.-sp*vec3(.12,.2,.38);float tip=smoothstep(.93,1.,u)*smoothstep(.4,.8,fract(sd*13.));R=mix(R,vec3(.42,.30,.15),tip*.6);if(sd>.86){float w=smoothstep(.25,1.,u+.25*f)*(sd>.92?.45:.9);R=mix(R,vec3(.46,.34,.19),w*.75);T=mix(T,vec3(.20,.12,.04),w*.7);b+=.010*gn(vec2(x*6.,u*13.)+sd*40.,27)*w;R=mix(R,vec3(.22,.13,.06),smoothstep(.05,.0,ct)*.7);}ro=.46;
 }else if(m==1){ // floret
  if(sd<.05){R=vec3(.30,.17,.015);}else{float op=smoothstep(.2,.9,sd);R=mix(vec3(.60,.36,.020),vec3(.80,.50,.025),op)*mix(1.05,.62,u);T=R*.12;R*=.88+.24*fract(sd*71.);}ro=.55;wrap=.25;
 }else if(m==2){ // stem
  float f=gn(vec2(x*7.,u*30.+sd*9.),3);b=.004*cos(x*PI*5.)+.003*f;R=mix(vec3(.105,.165,.045),vec3(.17,.105,.055),smoothstep(.45,1.,sd+.3*f)*.6);if(sd>.94)R=vec3(.60,.62,.42);else if(sd>.75)R=vec3(.50,.56,.26);ro=.48;wrap=.15;
 }else if(m==3||m==10||m==8||m==13){ // green leaves
  float f=fbm(P.xz*3.+sd*70.,4,5),fi=gn(P.xz*22.+P.y*9.,6),v1,mid=smoothstep(.07,.0,ax);
  if(m==10){float a=x*3.;vec2 l=u*vec2(cos(a),sin(a));mid=smoothstep(.022,.0,abs(l.y))*step(0.,l.x);v1=1.25*line((l.x-abs(l.y)*(1.15+.5*abs(l.y)))*8.5+sd+(l.y>0.?.45:0.)+.10*gn(l*6.+sd*9.,22),.10)*smoothstep(.0,.05,abs(l.y))*smoothstep(1.02,.80,u)+.6*smoothstep(.10,.0,abs(ax-.62))*smoothstep(1.,.3,u)+.30*smoothstep(.10,.0,cell(l*13.+sd*9.,21).y-cell(l*13.+sd*9.,21).x);}else if(m==3){float a=x*7.+.35*sin(u*9.+sd*20.);v1=line(a*(1.+.25*u)+.5,.16)*.7+line((u*3.1-ax*1.1)*2.3,.12)*.5*smoothstep(.1,.3,u);}else v1=line((u*(m==10?5.:6.)-ax*(m==10?1.3:.9))*1.+sd,.10)+.25*line(u*31.+ax*7.,.25);
  b=-.016*mid-.0060*v1+.0042*fi+.012*f+.0018*gn(P.xz*55.+P.y*20.,7);
  R=m==3?vec3(.046,.088,.014):m==10?vec3(.046,.090,.016):m==8?vec3(.036,.062,.016):vec3(.034,.056,.015);T=m==3?vec3(.098,.170,.010):m==8?vec3(.036,.064,.008):m==13?vec3(.040,.072,.007):vec3(.090,.165,.011);
  float ag=fract(sd*7.7),hu=fract(sd*31.3);R*=(1.+.6*f+.16*fi)*mix(vec3(.72,.80,.85),vec3(1.22,1.10,.90),hu);T*=(1.+.5*f)*mix(vec3(.70,.82,.9),vec3(1.2,1.06,.8),hu);R*=mix(.72,1.,smoothstep(0.,.5,u));R=mix(R,R*vec3(1.9,1.45,.8),smoothstep(.55,1.,ag)*.7);T=mix(T,T*vec3(1.7,1.15,.7),smoothstep(.55,1.,ag)*.7);
  R=mix(R,R*1.6+vec3(.016,.022,.010),mid*.75+v1*.30);T*=1.-.45*mid-.34*v1;
  float sp=smoothstep(.42,.55,gn(P.xz*3.1+sd*30.,8)*smoothstep(.5,1.,ag));R=mix(R,vec3(.20,.125,.050),sp*.8);T=mix(T,vec3(.09,.05,.01),sp*.8);float ed=smoothstep(.90,1.,max(u,m==3?0.:ax))*smoothstep(.45,.9,ag);R=mix(R,vec3(.24,.17,.07),ed*.7);
  float hr=smoothstep(.045,.0,ct);R=mix(R,vec3(.19,.115,.045),hr*.85);T=mix(T,vec3(.09,.045,.01),hr*.85);
  float wax=smoothstep(-.25,.35,fbm(P.xz*1.4+sd*11.,4,24));if(m!=3){b+=-.020*smoothstep(.55,.0,v1)*0.+.014*fbm(P.xz*2.2+sd*7.,3,25);vec2 du=P.xz*5.+sd*19.;float dust=smoothstep(.05,.45,fbm(du,5,26));R=mix(R,vec3(.16,.145,.105),dust*.16);}
  if(!gl_FrontFacing){R=R*.9+vec3(.03,.045,.022);ro=.66;}else{ro=m==3?.50-.10*wax+.10*f:.56-.27*wax+.08*fi;f0=m==3?.042:.052;}
 }else if(m==4){ // hirugao
  float a=U.y*2.*PI,five=cos(5.*a),band=smoothstep(.955-.25*(1.-u),1.,five)*smoothstep(.30,.6,u),f=gn(vec2(U.y*150.,u*2.5),9),f2=gn(vec2(U.y*60.,u*6.),10),ve=line(U.y*60.+.4*sin(u*8.),.22)*smoothstep(.35,.8,u);b=-.010*band+.0030*f+.004*f2-.003*ve;
  vec3 pk=mix(vec3(.44,.21,.38),vec3(.24,.095,.31),smoothstep(.50,1.,u)),pt=vec3(.066,.018,.080);float th=smoothstep(.72,.30,u);R=mix(pk,vec3(.62,.44,.66),th*.7);T=mix(pt,vec3(.12,.045,.085),th*.8);R=mix(R,vec3(.42,.20,.52),band*.6);T=mix(T,vec3(.095,.028,.125),band*.7);R=mix(R,vec3(.66,.58,.46),smoothstep(.26,.05,u)*.7);
  float fo=.5+.5*five;if(gl_FrontFacing){float deep=smoothstep(1.,.90,u);R=mix(R*.85,vec3(.060,.012,.105)*(.45+.9*fo),deep*.94);T=mix(T*.8,vec3(.008,.0015,.017)*(.6+.8*fo),deep*.94);}else{float tu=smoothstep(.90,.40,u);R=mix(R,vec3(.50,.17,.27),tu*.8);T=mix(T,vec3(.085,.016,.036),tu*.8);R*=.82+.30*fo;}
  float rim=smoothstep(.86,1.,u);R*=mix(vec3(1.),vec3(.95,.90,1.0),rim);R*=1.+.045*f+.05*f2;T*=(1.+.12*f+.12*f2)*(1.-.25*ve);R=mix(R,vec3(.55,.30,.20),smoothstep(.03,.0,ct)*step(ct,.5)*.6);ro=gl_FrontFacing?.80:.52;f0=gl_FrontFacing?.018:.03;
 }else if(m==5){ // wood sorrel petal
  float wh=step(.5,sd),f=gn(vec2(x*5.,u*2.)+sd*90.,11),ve=line(x*(4.6-1.2*u)+.5+.06*sin(u*14.),.17)*smoothstep(.97,.45,u);b=-.005*ve+.004*f;
  vec3 pk=mix(vec3(.84,.36,.42),vec3(.88,.52,.56),smoothstep(.40,1.,u)),pt=vec3(.48,.17,.21);R=mix(pk,vec3(.80,.72,.74),wh*.85);T=mix(pt,vec3(.30,.22,.23),wh*.8);R=mix(R,vec3(.66,.20,.30),ve*.45*(1.-.4*wh));T=mix(T,vec3(.22,.03,.09),ve*.5);
  float th=smoothstep(.34,.12,u);R=mix(R,vec3(.50,.60,.24),th);T=mix(T,vec3(.17,.24,.04),th);R*=1.+.08*f;ro=.50;f0=.03;
 }else if(m==6){ // grass
  float f=gn(vec2(x*8.,u*7.)+sd*70.,12),dry=smoothstep(.52,.72,sd),tp=smoothstep(.55,.98,u+.3*f)*smoothstep(.2,.5,fract(sd*5.3));b=.004*cos(x*PI*6.)-.008*smoothstep(.12,0.,ax);
  R=mix(vec3(.044,.070,.016),vec3(.150,.100,.045),max(dry,tp*.85))*(1.+.35*f);T=mix(vec3(.050,.086,.008),vec3(.080,.048,.017),max(dry,tp*.85));ro=.55;
 }else if(m==7){ // fallen leaf
  vec2 q=vec2(u*5.,x*1.6)+sd*60.;float f=fbm(q,5,13),f2=fbm(q*5.,3,14),mid=smoothstep(.05,.0,ax),v1=line((u*7.-ax*1.6),.12)*(1.-mid);b=.022*mid+.010*v1+.012*f2+.02*f;
  R=mix(vec3(.38,.235,.095),vec3(.21,.110,.045),smoothstep(-.3,.35,f+(sd-.5)*.7));R=mix(R,vec3(.075,.045,.028),smoothstep(.14,.34,fbm(q*1.7+9.,4,15)));R*=1.+.6*f2;R=mix(R,R*1.35+.015,mid*.8+v1*.35);T=R*vec3(.42,.30,.18)*(1.-.5*v1);
  ro=.60;f0=.04;
 }else if(m==9){R=mix(vec3(.78,.60,.24),vec3(.80,.76,.62),smoothstep(.2,.8,sd));ro=.7;wrap=.3;
 }else if(m==11){float f=fbm(vec2(u*22.,U.y*8.)+sd*40.,4,17);R=mix(vec3(.060,.037,.020),vec3(.110,.073,.042),.5+f);b=.018*f;ro=.8;
 }else{float f=gn(vec2(U.y*40.,u*5.)+sd*9.,18);R=vec3(.095,.150,.042)*(1.+.3*f);R=mix(R,vec3(.12,.085,.040),smoothstep(.80,1.,u)*.7);T=vec3(.05,.09,.012);b=.006*f;ro=.55;}
 if(dot(N,V)<0.)N=-N;N=bump(N,gl_FrontFacing?b:-b);if(dot(N,V)<.02)N=normalize(N+V*(.02-dot(N,V)));
 o=vec4(shade(P,N,V,R,T,ro,f0,ao,wrap,1.),1.);open=vec4(noSh,1.);move(P,P0);}`;
// leaves far above: drawn as soft-edged shapes straight into the pattern of light on the ground
const GOBO_VS = `#version 300 es
precision highp float;precision highp int;layout(location=0)in vec4 aA;layout(location=1)in vec4 aB;uniform vec3 uBr[3];uniform vec4 uFl;out vec2 v;flat out vec3 k;
void main(){vec3 b=uBr[int(aB.z*2.999)];v=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec2 s=aA.zw+aB.y*1.1;float a=aB.x+b.z*.30*sin(uFl.x*.0+uFl.x+aB.z*90.)+b.x*.05,c=cos(a),n=sin(a);k=vec3(aA.z,aA.w*(1.-.35*b.z*(.5+.5*sin(uFl.y+aB.z*70.))),aB.y);v*=s;vec2 p=aA.xy+b.xy*(.6+.8*fract(aB.z*7.))+vec2(c*v.x-n*v.y,n*v.x+c*v.y);gl_Position=vec4(p/55.,0.,1.);}`;
const GOBO_FS = `#version 300 es
precision highp float;in vec2 v;flat in vec3 k;out vec4 o;void main(){float x=clamp(v.x/k.x,-1.,1.),w=k.y*pow(max(1.-x*x,0.),.75)*(1.-.25*x);float d=max(abs(v.y)-w,abs(v.x)-k.x);o=vec4(vec3(smoothstep(-k.z,k.z,d)),1.);}`;
const GEDGE_FS = `#version 300 es
precision highp float;precision highp int;in vec2 q;out vec4 o;uniform vec4 uPatch[8];uniform int uPatchN;uniform vec2 uSh;
${NOISE}
void main(){vec2 p=q*55.-uSh;p+=1.6*vec2(fbm(p*.11,3,1),fbm(p*.11,3,2));float d=-1e3;for(int i=0;i<uPatchN;i++)d=max(d,dot(p,uPatch[i].xy)-uPatch[i].z);o=vec4(vec3(1.-smoothstep(-uPatch[0].w,uPatch[0].w,d)),1.);}`;
const ADD_FS = `#version 300 es
precision highp float;uniform sampler2D uT,uD;uniform ivec2 uOff;layout(location=0)out vec4 o;layout(location=1)out vec4 o1;void main(){ivec2 i=min(ivec2(gl_FragCoord.xy)+uOff,textureSize(uT,0)-1);vec3 c=texelFetch(uT,i,0).rgb,d=texelFetch(uD,i,0).rgb;if(!(c.r<1e6))c=vec3(0.);if(!(d.r<1e6))d=vec3(0.);o=vec4(min(c,vec3(24.)),1.);o1=vec4(min(d,vec3(24.)),1.);}`;
// history. Two pictures are remembered: the light with its cast shadows (briefly, so shadows keep up with what throws them) and the same without
// them (long, it only changes where things move). Their grain is the same grain, so brief * long / brief-without is calm and still in time.
const KEEP_FS = `#version 300 es
precision highp float;in vec2 q;uniform sampler2D uT,uD,uV,uH0,uH1,uH2;uniform float uN,uKeep,uKeepS,uGam,uKar;uniform float uKeepG,uFoc,uCoc;uniform ivec2 uOff;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;layout(location=2)out vec4 o2;layout(location=3)out vec4 o3;layout(location=4)out vec4 o4;
vec2 h,sz,p0,p3,p12,w0,w12,w3;ivec2 mx;
#ifdef LITE
vec3 now(sampler2D t,ivec2 j){vec3 c=texelFetch(t,min(j+uOff,mx),0).rgb;return c.r<1e6?min(c,vec3(24.)):vec3(0.);}
#else
vec3 now(sampler2D t,ivec2 j){return texelFetch(t,j,0).rgb/uN;}
#endif
// Catmull-Rom, so moving things do not go soft from being fetched again and again
vec3 old(sampler2D t){vec3 a=texture(t,vec2(p12.x,p0.y)).rgb*w12.x*w0.y+texture(t,vec2(p0.x,p12.y)).rgb*w0.x*w12.y+texture(t,p12).rgb*w12.x*w12.y+texture(t,vec2(p3.x,p12.y)).rgb*w3.x*w12.y+texture(t,vec2(p12.x,p3.y)).rgb*w12.x*w3.y;return max(a/(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y),0.);}
vec3 mixk(vec3 c,vec3 a,float k){float wc=(1.-k)/(1.+uKar*dot(c,vec3(.33))),wa=k/(1.+uKar*dot(a,vec3(.33)));return (c*wc+a*wa)/max(wc+wa,1e-5);}
void main(){ivec2 i=ivec2(gl_FragCoord.xy);mx=textureSize(uT,0)-1;float gm=uGam,bl=0.;vec2 u=q*.5+.5,v=vec2(0.);sz=vec2(mx+1);float best=-1.,gr=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec4 w=texelFetch(uV,clamp(i+uOff+ivec2(x,y),ivec2(0),mx),0);float l=1./max(w.z,1.);if(l>best){best=l;v=w.xy;gr=w.w;if(w.z>1.)bl=uCoc*abs(1.-uFoc/w.z);}}
 vec3 c=now(uT,i),d=now(uD,i);h=u-v;float px=length(v*sz),in1=any(lessThan(h,vec2(0.)))||any(greaterThan(h,vec2(1.)))?0.:1.;
 vec2 s=h*sz-.5,f=fract(s),b=floor(s)+.5,w1,w2;w0=f*(-.5+f*(1.-.5*f));w1=1.+f*f*(-2.5+1.5*f);w2=f*(.5+f*(2.-1.5*f));w3=f*f*(-.5+.5*f);w12=w1+w2;p0=(b-1.)/sz;p3=(b+2.)/sz;p12=(b+w2/w12)/sz;
 int st=int(clamp(bl*.6,2.,12.));vec3 m=vec3(0.),m2=vec3(0.),n=vec3(0.),n2=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 j=clamp(i+ivec2(x,y)*st,ivec2(0),mx);vec3 e=now(uT,j),g=now(uD,j);e=sqrt(e);g=sqrt(g);m+=e;m2+=e*e;n+=g;n2+=g*g;}
 m/=9.;m2=sqrt(max(m2/9.-m*m,0.))*gm+.02+.12*max(gm-1.3,0.);n/=9.;n2=sqrt(max(n2/9.-n*n,0.))*gm+.02+.12*max(gm-1.3,0.);
 
#ifdef LITE
#define OLD(t) texture(t,h).rgb
#else
#define OLD(t) old(t)
#endif
 vec3 C=clamp(sqrt(OLD(uH0)),m-m2,m+m2),A=clamp(sqrt(OLD(uH1)),n-n2,n+n2),L=clamp(sqrt(old(uH2)),n-n2,n+n2);C*=C;A*=A;L*=L;
 float ks=(gr>.5?uKeepS:uKeepG)*in1,kl=uKeep*in1*(1.-.35*smoothstep(.5,6.,px));C=mixk(c,C,ks);A=mixk(d,A,ks);L=mixk(d,L,kl);o0=vec4(C,1.);o1=vec4(A,1.);o2=vec4(L,1.);o3=vec4(C*clamp((L+.0005)/(A+.0005),vec3(.3),vec3(3.)),1.);o4=vec4(v*sz,bl,1.);}`;
// what moves fast has only a few sub-pictures behind it, and they show as separate outlines. A shutter smears them: along the motion, and over the
// blur circle where it is out of focus. Things that stand still pass through untouched, and nothing sharp bleeds into its surroundings.
const SMEAR_FS = `#version 300 es
precision highp float;uniform sampler2D uT,uM;uniform float uAmt;out vec4 o;
void main(){ivec2 i=ivec2(gl_FragCoord.xy),mx=textureSize(uT,0)-1;vec4 c=texelFetch(uT,i,0);vec3 m=texelFetch(uM,i,0).xyz;
 // the fastest thing near here may be about to cross this pixel
 float l0=dot(m.xy,m.xy);for(int k=0;k<4;k++){ivec2 d=ivec2(k<2?(k==0?7:-7):0,k<2?0:(k==2?7:-7));vec3 n=texelFetch(uM,clamp(i+d,ivec2(0),mx),0).xyz;float l=dot(n.xy,n.xy);if(l>l0*1.2+.3&&sqrt(l)*.5+n.z*.6>5.){l0=l;m=n;}}
 float sp=length(m.xy),r=min(m.z*.62,22.)*smoothstep(.6,3.,sp)*uAmt;vec2 v=m.xy*.62*uAmt;v*=min(1.,40./max(sp,1.));if(sp*uAmt<.8){o=c;return;}
 
#ifdef LITE
#define TAPS 10
#else
#define TAPS 18
#endif
 vec3 s=c.rgb;float w=1.;for(int k=0;k<TAPS;k++){float t=(float(k)+.5)/float(TAPS),a=float(k)*2.399963;vec2 d=v*(fract(float(k)*.618034+.31)-.5)+r*sqrt(t)*vec2(cos(a),sin(a));ivec2 j=clamp(i+ivec2(round(d)),ivec2(0),mx);vec3 n=texelFetch(uM,j,0).xyz;float ln=length(n.xy),reach=(.31*ln+min(n.z*.62,22.)*smoothstep(.6,3.,ln))*uAmt,e=clamp(reach-length(d)+1.5,0.,1.);s+=texelFetch(uT,j,0).rgb*e;w+=e;}
 o=vec4(s/w,1.);}`;
const BLUR_FS = `#version 300 es
precision highp float;in vec2 q;uniform sampler2D uT;uniform vec2 uD;uniform float uN;out vec4 o;void main(){vec2 u=q*.5+.5;vec4 s=vec4(0.);for(int i=-12;i<=12;i++){float f=float(i)/12.,w=exp(-f*f*4.5);s+=vec4(texture(uT,u+uD*f).rgb/uN*w,w);}o=vec4(s.rgb/s.w,1.);}`;
const POST_FS = `#version 300 es
precision highp float;precision highp int;in vec2 q;uniform sampler2D uT,uB1,uB2;uniform float uN,uEx,uGrain,uSat,uCon,uVig,uSoft;uniform vec3 uWB;out vec4 o;
${NOISE}
vec3 agx(vec3 v){v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*v;v=clamp(log2(max(v,1e-10)),-12.47393,4.026069);v=(v+12.47393)/16.5;vec3 a=v*v,b=a*a;v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;
 float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(uCon));l=dot(v,vec3(.2126,.7152,.0722));v=l+uSat*(v-l);
 return mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v;}
void main(){ivec2 i=ivec2(gl_FragCoord.xy),mx=textureSize(uT,0)-1;vec2 u=q*.5+.5;
 vec3 c=vec3(0.);float ws=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=exp(-float(x*x+y*y)/max(uSoft,.01));c+=w*texelFetch(uT,clamp(i+ivec2(x,y),ivec2(0),mx),0).rgb;ws+=w;}c/=ws*uN;
 c=c*.93+texture(uB1,u).rgb*.045+texture(uB2,u).rgb*.025*vec3(1.15,.95,.85);
 vec2 r=q*vec2(1.,float(mx.y)/float(mx.x));c*=1./pow(1.+uVig*dot(r,r),2.);c=agx(c*uEx*uWB);
 vec2 gp=vec2(i)*.71;float l=dot(c,vec3(.3,.6,.1)),gm=gn(gp,3)+.6*gn(gp*1.9+5.,4);c+=(vec3(gm)+.35*vec3(gn(gp+9.,5),gn(gp+19.,6),gn(gp+29.,7)))*uGrain*(.25+1.3*sqrt(max(l,0.))*(1.-l));c+=vec3(-.004,.0,.007)*(1.-smoothstep(.0,.25,l));o=vec4(c+(h3(i,9)-.5)/255.,1.);}`;

function Camera3(g, canvas) {
  const k = { empty: g.createVertexArray(), aniso: g.getExtension('EXT_texture_filter_anisotropic') }; g.getExtension('EXT_color_buffer_float'); g.getExtension('EXT_color_buffer_half_float'); const fblend = g.getExtension('EXT_float_blend');
  const cache = {};
  k.prog = (vs, fs, def = '') => { const key = def + vs + fs; if (cache[key]) return cache[key]; if (k.lite) def += '#define LITE\n'; if (def) [vs, fs] = [vs, fs].map(s => s.replace('es\n', 'es\n' + def)); const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) { const l = g.getShaderInfoLog(h) || '', n = +(l.match(/\d+:(\d+)/) || [])[1]; throw new Error(l.slice(0, 400) + '\n' + (s.split('\n')[n - 1] || '').slice(0, 700)); } g.attachShader(p, h); } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); const u = {}, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const nm = g.getActiveUniform(p, i).name.replace('[0]', ''); u[nm] = g.getUniformLocation(p, nm); } return cache[key] = { p, u }; };
  k.tex = (w, h, f, mips, filt) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, mips ? 1 + Math.floor(Math.log2(Math.max(w, h))) : 1, f, w, h); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, filt || g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, filt || g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); return t; };
  k.fbo = (cols, dep, dtex) => { const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); cols.forEach((c, i) => g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, c, 0)); g.drawBuffers(cols.length ? cols.map((_, i) => g.COLOR_ATTACHMENT0 + i) : [g.NONE]); if (dep) g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, dep); if (dtex) g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, dtex, 0); const s = k.sure ? g.FRAMEBUFFER_COMPLETE : g.checkFramebufferStatus(g.FRAMEBUFFER); if (s !== g.FRAMEBUFFER_COMPLETE) throw new Error('fbo ' + s); return f; };
  k.bind = (p, n, t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); if (p.u[n]) g.uniform1i(p.u[n], i); };
  const shadowMap = s => { const t = k.tex(s, s, k.lite ? g.DEPTH_COMPONENT16 : g.DEPTH_COMPONENT32F, false, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_FUNC, g.LEQUAL); return { t, s, f: k.fbo([], null, t) }; };

  // matrices, column major
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const view = (R, U, F, e) => new Float32Array([R[0], U[0], -F[0], 0, R[1], U[1], -F[1], 0, R[2], U[2], -F[2], 0, -V3.dot(R, e), -V3.dot(U, e), V3.dot(F, e), 1]);
  const ortho = (dir, box, roll, deep) => { const F = V3.mul(dir, -1), R0 = V3.norm(V3.cross(F, Math.abs(F[1]) > .99 ? [0, 0, 1] : [0, 1, 0])), U0 = V3.cross(R0, F), R = V3.add(V3.mul(R0, Math.cos(roll)), V3.mul(U0, Math.sin(roll))), U = V3.cross(R, F), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < 8; i++) { const p = [box[i & 1 ? 3 : 0], box[i & 2 ? 4 : 1], box[i & 4 ? 5 : 2]]; [R, U, F].forEach((a, j) => { const d = V3.dot(a, p); lo[j] = Math.min(lo[j], d); hi[j] = Math.max(hi[j], d); }); } if (deep) { lo[2] = 1e9; hi[2] = -1e9; for (let i = 0; i < 8; i++) { const d = V3.dot(F, [deep[i & 1 ? 3 : 0], deep[i & 2 ? 4 : 1], deep[i & 4 ? 5 : 2]]); lo[2] = Math.min(lo[2], d); hi[2] = Math.max(hi[2], d); } } const s = [0, 1, 2].map(j => 2 / (hi[j] - lo[j])), c = [0, 1, 2].map(j => -(hi[j] + lo[j]) / (hi[j] - lo[j])); return new Float32Array([R[0] * s[0], U[0] * s[1], F[0] * s[2], 0, R[1] * s[0], U[1] * s[1], F[1] * s[2], 0, R[2] * s[0], U[2] * s[1], F[2] * s[2], 0, c[0], c[1], c[2], 1]); };

  const S = { k, W: 0, H: 0, n: 0 };
  S.setup = (sc, q) => {
    S.sc = sc; S.q = q; k.lite = !!q.lite; k.sun = sc.sun; if (k.lite) k.anisoN = 2; S.top = bakeGround(g, k, q.map, sc.half, false); S.pit = bakeGround(g, k, q.map / 4, 26, true); if (q.near) S.close = bakeGround(g, k, q.map, sc.half, false, { x: 0, z: 5, half: 20, size: q.near });
    const grid = n => { const ix = new Uint32Array(n * n * 6); let o = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = y * (n + 1) + x, b = a + n + 1; ix[o++] = a; ix[o++] = b; ix[o++] = a + 1; ix[o++] = a + 1; ix[o++] = b; ix[o++] = b + 1; } const v = g.createVertexArray(); g.bindVertexArray(v); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, ix, g.STATIC_DRAW); return [v, ix.length]; };
    if (!q.lite) { [S.gridV, S.gridN] = grid(q.grid); [S.pitV, S.pitN] = grid(q.pit); }
    const mesh = (d, attrs, stride) => { const v = g.createVertexArray(); g.bindVertexArray(v); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, d.v, g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, d.i, g.STATIC_DRAW); let off = 0; attrs.forEach((c, i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, c, g.FLOAT, false, stride * 4, off * 4); off += c; }); return { v, n: d.i.length }; }; S.mesh = mesh;
    if (q.lite) S.lite = Lite(g, k, S, sc); else S.plants = mesh(sc.plants, [3, 3, 2, 4, 2], STRIDE); S.walls = mesh(sc.walls, [3, 3], 6);
    const gs = S.goboS = q.lite ? 512 : 1024; S.goboT = k.tex(gs, gs, g.R8, true); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); S.goboF = k.fbo([S.goboT]); S.goboV = g.createVertexArray(); g.bindVertexArray(S.goboV); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array(sc.canopy.flat()), g.STATIC_DRAW); [0, 1].forEach(i => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 4, g.FLOAT, false, 32, i * 16); g.vertexAttribDivisor(i, 1); }); g.bindVertexArray(null);
    S.sunS = shadowMap(q.sun); S.sunO = shadowMap(q.sta || q.sun); S.skyS = shadowMap(q.sky); if (S.lite) S.lite.still(ortho);
  };
  S.resize = (w, h) => { if (w === S.W && h === S.H) return; S.W = w; S.H = h; const drop = S.old || []; if (!k.lite) drop.forEach(f => f()); const w1 = S.W0, h1 = S.H0; S.W0 = w; S.H0 = h; const col = k.lite ? g.R11F_G11F_B10F : g.RGBA16F, was = k.lite && S.c0 && S.hist[S.fr & 1], sum = fblend ? g.RGBA32F : g.RGBA16F, d = g.createRenderbuffer(); g.bindRenderbuffer(g.RENDERBUFFER, d); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT24, w, h); S.one = k.tex(w, h, col, false, g.NEAREST); S.vel = k.tex(w, h, g.RGBA16F, false, g.NEAREST); S.opn = k.tex(w, h, col, false, g.NEAREST); S.oneF = k.fbo([S.one, S.vel, S.opn], d); S.fin = k.tex(w, h, g.RGBA16F); S.hist = [0, 1].map(() => [0, 1, 2].map(() => k.tex(w, h, g.RGBA16F))); const age = S.age; S.mot = k.tex(w, h, g.RGBA16F, false, g.NEAREST); S.smr = k.tex(w, h, g.RGBA16F); S.smrF = k.fbo([S.smr]); S.histF = S.hist.map(t => k.fbo([...t, S.fin, S.mot])); S.c0 = null; if (!k.lite) { S.sum = k.tex(w, h, sum, false, g.NEAREST); S.sumD = k.tex(w, h, g.RGBA16F, false, g.NEAREST); S.sumF = k.fbo([S.sum, S.sumD]); } S.bl = [4, 16].map(s => [0, 1].map(() => { const a = Math.ceil(w / s), b = Math.ceil(h / s), t = k.tex(a, b, g.RGBA16F); return { t, f: k.fbo([t]), w: a, h: b }; })); const dt = [S.one, S.vel, S.opn, S.fin, S.mot, S.smr, S.sumD, ...S.hist.flat(), S.sum, ...S.bl.flat().map(x => x.t)], df = [S.oneF, S.sumF, S.smrF, ...S.histF, ...S.bl.flat().map(x => x.f)]; S.old = [() => { dt.forEach(t => g.deleteTexture(t)); df.forEach(f => g.deleteFramebuffer(f)); g.deleteRenderbuffer(d); }]; S.n = 0; if (was) { S.lite.carry(was, S.hist[S.fr & 1], w1, h1); S.c0 = S.cL; S.age = Math.min(age, 6); } if (k.lite) { drop.forEach(f => f()); k.sure = true; } /* asking again would hold the picture up */ };

  const ri = j => { let b = .5, r = 0; while (j) { if (j & 1) r += b; j >>= 1; b *= .5; } return r; };
  S.plan = N => { const R = rng(77), per = d => { const a = [...Array(N).keys()]; for (let i = N - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } const s = [R(), R()]; return i => { const j = a[i]; return [((j + .5) / N + s[0]) % 1, (ri(j) + s[1]) % 1]; }; }; S.N = N; S.dims = [0, 1, 2, 3, 4].map(per); };
  S.reset = () => { S.n = 0; };
  // sky directions are drawn in proportion to their light, so few of them already give a calm shade
  S.skyTable = () => { const NA = 64, NY = 16, c = [], w = []; let t = 0; for (let y = 0; y < NY; y++) for (let a = 0; a < NA; a++) { const cy = .16 + .84 * (y + .5) / NY, sr = Math.sqrt(1 - cy * cy), ph = (a + .5) / NA * 2 * Math.PI, L = S.sc.sky([sr * Math.cos(ph), cy, sr * Math.sin(ph)]), q = (L[0] * .3 + L[1] * .6 + L[2] * .1) * (.25 + cy); t += q; w.push(q); c.push(t); } S.skyT = { NA, NY, c, w, t }; };
  S.skyDir = ([a, b]) => { const T = S.skyT, x = a * T.t; let lo = 0, hi = T.c.length - 1; while (lo < hi) { const m = lo + hi >> 1; if (T.c[m] < x) lo = m + 1; else hi = m; } const f = 1 - (T.c[lo] - x) / T.w[lo], y = Math.floor(lo / T.NA), cy = .16 + .84 * (y + b) / T.NY, sr = Math.sqrt(1 - cy * cy), ph = (lo % T.NA + f) / T.NA * 2 * Math.PI, d = [sr * Math.cos(ph), cy, sr * Math.sin(ph)], pdf = T.w[lo] / T.t / (.84 / T.NY * 2 * Math.PI / T.NA); return [d, S.sc.sky(d).map(v => v / pdf)]; };
  // for the moving picture: a sequence every stretch of which is evenly spread (R_10)
  { let x = 1.5; for (let i = 0; i < 60; i++) x = Math.pow(1 + x, 1 / 11); S.R10 = [...Array(10)].map((_, j) => Math.pow(1 / x, j + 1) % 1); }
  S.live = i => [0, 1, 2, 3, 4].map(k => [(.5 + i * S.R10[k * 2]) % 1, (.5 + i * S.R10[k * 2 + 1]) % 1]);
  const disk = ([a, b]) => { const r = Math.sqrt(a), t = b * 2 * Math.PI; return [r * Math.cos(t), r * Math.sin(t)]; };

  S.gobo = W => { g.bindFramebuffer(g.FRAMEBUFFER, S.goboF); g.viewport(0, 0, S.goboS, S.goboS); g.disable(g.DEPTH_TEST); g.disable(g.BLEND); g.bindVertexArray(k.empty); let p = k.prog(QUAD_VS, GEDGE_FS); g.useProgram(p.p); g.uniform4fv(p.u.uPatch, S.sc.patch.flat()); g.uniform1i(p.u.uPatchN, S.sc.patch.length); g.uniform2f(p.u.uSh, W.br[2].x * .6, W.br[2].y * .6); g.drawArrays(g.TRIANGLES, 0, 3); g.enable(g.BLEND); g.blendFunc(g.ZERO, g.SRC_COLOR); p = k.prog(GOBO_VS, GOBO_FS); g.useProgram(p.p); g.uniform3fv(p.u.uBr, W.br.flatMap(b => [b.x, b.y, b.g || 0])); g.uniform4f(p.u.uFl, ...W.f1, ...W.f0); g.bindVertexArray(S.goboV); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, S.sc.canopy.length); g.disable(g.BLEND); };

  S.cam = (P, a, b, jx, jy) => {
    const el = P.elev * Math.PI / 180, az = P.azim * Math.PI / 180, F = [-Math.sin(az) * Math.cos(el), -Math.sin(el), -Math.cos(az) * Math.cos(el)], R = V3.norm(V3.cross(F, [0, 1, 0])), U = V3.cross(R, F), E = V3.add(V3.sub([P.tx, P.ty, P.tz], V3.mul(F, P.dist)), V3.add(V3.mul(R, a), V3.mul(U, b))), Df = P.dist + P.focus;
    const fy = 1 / Math.tan(P.fov * Math.PI / 360), fx = fy * S.H / S.W, n0 = 12, f0 = 300;
    return { E, M: mul(new Float32Array([fx, 0, 0, 0, 0, fy, 0, 0, -(fx * a / Df + jx), -(fy * b / Df + jy), -(f0 + n0) / (f0 - n0), -1, 0, 0, -2 * f0 * n0 / (f0 - n0), 0]), view(R, U, F, E)) };
  };
  // the film draws the plants one by one, each where it is at that moment (q.X, seen from q.I) and as far as it is built (q.r: first index, count)
  const all = (p, part) => { if (!S.film) return g.drawElements(g.TRIANGLES, S.plants.n, g.UNSIGNED_INT, 0); for (const q of S.film.plants) { if (part) part(p.u, q); for (const [at, n] of q.r) if (n) g.drawElements(g.TRIANGLES, n, g.UNSIGNED_INT, at * 4); } };
  const wind = (p, W) => { k.bind(p, 'uJ', W.tex, 6); g.uniform4f(p.u.uFl, ...W.f1, ...W.f0); }; S.wind = wind;
  const depth = (map, m, W, i, leak = 1) => {
    g.disable(g.BLEND); g.enable(g.DEPTH_TEST); g.depthMask(true); g.depthFunc(g.LESS); g.disable(g.CULL_FACE); g.bindFramebuffer(g.FRAMEBUFFER, map.f); g.viewport(0, 0, map.s, map.s); g.clear(g.DEPTH_BUFFER_BIT); g.enable(g.POLYGON_OFFSET_FILL); g.polygonOffset(1.6, 3);
    let p = k.prog(GRID_VS, DEPTH_FS); g.useProgram(p.p); g.uniformMatrix4fv(p.u.uM, false, m); g.uniform1i(p.u.uGrid, S.q.grid); g.uniform1f(p.u.uHalf, S.sc.half); g.uniform1i(p.u.uPit, 0); k.bind(p, 'uGH', S.top.h, 0); g.bindVertexArray(S.gridV); g.drawElements(g.TRIANGLES, S.gridN, g.UNSIGNED_INT, 0);
    p = k.prog(WALL_VS, WDEPTH_FS); g.useProgram(p.p); g.uniformMatrix4fv(p.u.uM, false, m); g.bindVertexArray(S.walls.v); g.drawElements(g.TRIANGLES, S.walls.n, g.UNSIGNED_INT, 0);
    p = k.prog(PLANT_VS, PDEPTH_FS); g.useProgram(p.p); g.uniformMatrix4fv(p.u.uM, false, m); g.uniform1i(p.u.uFrame, i); g.uniform1f(p.u.uLeak, leak); wind(p, W); g.bindVertexArray(S.plants.v); all(p); g.disable(g.POLYGON_OFFSET_FILL);
  };
  S.sunLight = (P, W, su, i) => { if (S.lite) return S.lite.sun(P, W, disk(su), i, ortho); const s0 = V3.norm(S.sc.sun), sx = V3.norm(V3.cross(s0, [0, 1, 0])), sy = V3.cross(sx, s0), sd = disk(su), sun = V3.norm(V3.add(s0, V3.add(V3.mul(sx, sd[0] * P.sunR), V3.mul(sy, sd[1] * P.sunR)))), m = ortho(sun, S.sc.box, i * 2.399963); depth(S.sunS, m, W, i, 0); depth(S.sunO, m, W, i, 2); S.L = { ...S.L, s0, sun, sunM: m }; };
  S.skyLight = (P, W, sk, i) => { if (!S.skyT) S.skyTable(); const [sky, L] = S.skyDir(sk), m = S.lite ? S.lite.sky(P, W, sky, i, ortho) : ortho(sky, S.sc.box, i * 2.399963); if (!S.lite) depth(S.skyS, m, W, i); S.L = { ...S.L, sky, skyM: m, rad: L.map(v => v * P.sky) }; };
  // one sub-picture into S.sum; c0 is the lens centre of the picture before (for the moving picture)
  S.draw = (P, W, l, px, bn, i, first, c0) => {
    const ld = disk(l), ox = i & 1, oy = i >> 1 & 1, cm = S.cam(P, ld[0] * P.lens, ld[1] * P.lens, ((px[0] * 2 - 1) * P.aa + 2 * ox) / S.W, ((px[1] * 2 - 1) * P.aa + 2 * oy) / S.H), ct = S.cam(P, 0, 0, 0, 0).M, L = S.L; // whole pixels too, so 2x2 derivative blocks do not sit still
    const by = -(.12 + .88 * bn[0]), br = Math.sqrt(1 - by * by), ba = bn[1] * 2 * Math.PI, bnc = [br * Math.cos(ba), by, br * Math.sin(ba)];
    g.disable(g.BLEND); g.enable(g.DEPTH_TEST); g.depthMask(true); g.depthFunc(g.LESS); g.disable(g.CULL_FACE); g.bindFramebuffer(g.FRAMEBUFFER, S.oneF); g.viewport(0, 0, S.W, S.H); g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    const light = (p, gr, bias = .02) => { g.useProgram(p.p); const u = p.u; g.uniformMatrix4fv(u.uM, false, cm.M); g.uniformMatrix4fv(u.uC, false, ct); g.uniformMatrix4fv(u.uC0, false, c0 || ct); g.uniformMatrix4fv(u.uSunM, false, L.sunM); g.uniformMatrix4fv(u.uSkyM, false, L.skyM); g.uniform3fv(u.uEye, cm.E); g.uniform3fv(u.uSun, L.sun); g.uniform3fv(u.uSun0, L.s0); g.uniform3fv(u.uSunE, S.sc.sunE); g.uniform3fv(u.uSky, L.sky); g.uniform3fv(u.uSkyE, L.rad); g.uniform3fv(u.uBnc, bnc); g.uniform3fv(u.uBncE, [1, 1, 1].map(() => 2 * Math.PI * .88 * P.bounce)); g.uniform1f(u.uHalf, gr.half); g.uniform1f(u.uBias, bias); k.bind(p, 'uSunS', S.sunS.t, 0); k.bind(p, 'uSunO', S.sunO.t, 7); k.bind(p, 'uSkyS', S.skyS.t, 1); k.bind(p, 'uGobo', S.goboT, 2); k.bind(p, 'uGA', gr.a, 3); k.bind(p, 'uGH', gr.h, 4); k.bind(p, 'uGN', gr.n, 5); if (S.lite) { g.uniformMatrix4fv(u.uStaM, false, S.lite.M); g.uniform2fv(u.uJt, S.lite.jit); k.bind(p, 'uSunT', S.lite.thru, 11); } };
    const fm = S.film, part = (u, q) => { const l = q.lit ?? 1, s = l * (q.sun ?? 1); g.uniformMatrix4fv(u.uM, false, q.X ? mul(cm.M, q.X) : cm.M); g.uniform3fv(u.uEye, q.I ? q.I(cm.E) : cm.E); g.uniform4fv(u.uFm, q.fm); g.uniform1f(u.uAir, q.air); g.uniform3fv(u.uSunE, S.sc.sunE.map(v => v * s)); g.uniform3fv(u.uSkyE, L.rad.map(v => v * l)); };
    let p; if (S.lite) S.lite.plants(P, cm.M, d => { p = k.prog(PLANT_VS, PLANT_FS, d); light(p, S.top, .045); g.uniform1f(p.u.uPl, 1); wind(p, W); }); else { p = k.prog(PLANT_VS, PLANT_FS); light(p, S.top, .045); g.uniform1f(p.u.uPl, 1); wind(p, W); g.bindVertexArray(S.plants.v); all(p, part); }
    p = k.prog(WALL_VS, WALL_FS); light(p, S.top); if (fm) part(p.u, fm.iron); g.bindVertexArray(S.walls.v); g.drawElements(g.TRIANGLES, S.walls.n, g.UNSIGNED_INT, 0);
    p = k.prog(GRID_VS, GRID_FS); light(p, S.top); { const c = S.close, t = c || S.top; k.bind(p, 'uFA', t.a, 8); k.bind(p, 'uFH', t.h, 9); k.bind(p, 'uFN', t.n, 10); g.uniform4f(p.u.uNear, c ? c.near.x : 0, c ? c.near.z : 0, t.half, c ? 1 : 0); } g.uniform1i(p.u.uGrid, S.q.grid); g.uniform1i(p.u.uPit, 0); g.bindVertexArray(S.gridV); if (S.lite) S.lite.ground(p, S.top, S.lite.box); else for (const q of fm ? [fm.iron, fm.soil] : [0]) { if (q) { part(p.u, q); g.uniform4f(p.u.uPart, ...q.cut); } g.drawElements(g.TRIANGLES, S.gridN, g.UNSIGNED_INT, 0); }
    light(p, S.pit); if (fm) { part(p.u, fm.soil); g.uniform4f(p.u.uPart, 0, 0, 0, 0); } g.uniform1i(p.u.uPit, 1); if (S.lite) return S.lite.ground(p, S.pit, S.lite.box); g.uniform1i(p.u.uGrid, S.q.pit); g.bindVertexArray(S.pitV); g.drawElements(g.TRIANGLES, S.pitN, g.UNSIGNED_INT, 0); if (fm && fm.after) fm.after({ light, part, wind: p => wind(p, W) });
    g.disable(g.DEPTH_TEST); g.bindFramebuffer(g.FRAMEBUFFER, S.sumF); g.bindVertexArray(k.empty); p = k.prog(QUAD_VS, ADD_FS); g.useProgram(p.p); k.bind(p, 'uT', S.one, 0); k.bind(p, 'uD', S.opn, 1); g.uniform2i(p.u.uOff, ox, oy); if (!first) { g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); } g.drawArrays(g.TRIANGLES, 0, 3); g.disable(g.BLEND);
  };
  // the still: every sub-picture with its own sun and sky
  S.sub = (P, W) => { const i = S.n, [l, px, su, sk, bn] = S.dims.map(d => d(i % S.N)); S.sunLight(P, W, su, i); S.skyLight(P, W, sk, i); S.draw(P, W, l, px, bn, i, !i); S.n++; S.out = [S.sum, S.n]; };
  // the moving picture: K sub-pictures at this moment, laid over the ones before, which are first moved to where things are now
  S.frame = (P, W, K, keep, keepS, keepG, gam) => {
    const f = S.fr = (S.fr || 0) + 1, c = S.cam(P, 0, 0, 0, 0).M, fresh = !S.c0; S.gobo(W); S.sunLight(P, W, S.live(f)[2], f);
    for (let j = 0; j < K; j++) { const i = f * K + j, d = S.live(i); S.skyLight(P, W, d[3], i); S.draw(P, W, d[0], d[1], d[4], i, !j, S.c0 || c); }
    S.age = fresh ? 0 : S.age + 1; const p = k.prog(QUAD_VS, KEEP_FS); g.useProgram(p.p); g.bindFramebuffer(g.FRAMEBUFFER, S.histF[f & 1]); g.viewport(0, 0, S.W, S.H); k.bind(p, 'uT', S.lite ? S.one : S.sum, 0); k.bind(p, 'uV', S.vel, 1); k.bind(p, 'uD', S.lite ? S.opn : S.sumD, 2); g.disable(g.DEPTH_TEST); g.bindVertexArray(k.empty); S.hist[1 - (f & 1)].forEach((t, j) => k.bind(p, 'uH' + j, t, 3 + j)); g.uniform1f(p.u.uKeepS, Math.min(keepS, S.age / (S.age + 1))); g.uniform1f(p.u.uKeepG, Math.min(keepG, S.age / (S.age + 1))); g.uniform1f(p.u.uN, K); g.uniform1f(p.u.uGam, gam); g.uniform1f(p.u.uFoc, P.dist + P.focus); g.uniform1f(p.u.uCoc, P.lens * S.H / 2 / Math.tan(P.fov * Math.PI / 360) / (P.dist + P.focus)); g.uniform1f(p.u.uKar, P.kar); g.uniform1f(p.u.uKeep, Math.min(keep, S.age / (S.age + 1))); g.uniform2i(p.u.uOff, (f * K + K - 1) & 1, (f * K + K - 1) >> 1 & 1); g.drawArrays(g.TRIANGLES, 0, 3);
    if (P.smear > 0) { const r = k.prog(QUAD_VS, SMEAR_FS); g.useProgram(r.p); g.bindFramebuffer(g.FRAMEBUFFER, S.smrF); k.bind(r, 'uT', S.fin, 0); k.bind(r, 'uM', S.mot, 1); g.uniform1f(r.u.uAmt, P.smear); g.drawArrays(g.TRIANGLES, 0, 3); }
    S.c0 = S.cL = c; S.out = [P.smear > 0 ? S.smr : S.fin, 1];
  };
  S.restart = () => { S.c0 = null; };
  // the point of the scene under a place on the screen (0..1 from the top left)
  S.pick = (P, u, v) => { const r = Math.round(S.H * .022), n = 2 * r + 1, x = Math.max(0, Math.min(S.W - n, Math.round(u * S.W) - r)), y = Math.max(0, Math.min(S.H - n, Math.round((1 - v) * S.H) - r)), b = new Float32Array(n * n * 4), a = [0, 0, 0]; g.bindFramebuffer(g.FRAMEBUFFER, S.oneF); g.readBuffer(g.COLOR_ATTACHMENT1); g.readPixels(x, y, n, n, g.RGBA, g.FLOAT, b); g.readBuffer(g.COLOR_ATTACHMENT0);
    // a flower near the finger wins over the iron or the hole behind it
    let q = 1e9; for (let k = 0; k < b.length; k += 4) if (b[k + 2] > 5) { const m = k / 4, l = Math.hypot(m % n - r, (m / n | 0) - r) + (b[k + 3] > .5 ? 0 : 2 * r); if (l < q) { q = l; a[2] = b[k + 2]; } }
    const d = a[2] > 5 ? a[2] : P.dist + P.focus, el = P.elev * Math.PI / 180, az = P.azim * Math.PI / 180, F = [-Math.sin(az) * Math.cos(el), -Math.sin(el), -Math.cos(az) * Math.cos(el)], R = V3.norm(V3.cross(F, [0, 1, 0])), U = V3.cross(R, F), h = Math.tan(P.fov * Math.PI / 360) * d; return V3.add(V3.sub([P.tx, P.ty, P.tz], V3.mul(F, P.dist - d)), V3.add(V3.mul(R, (u * 2 - 1) * h * S.W / S.H), V3.mul(U, (1 - v * 2) * h))); };
  S.show = P => {
    g.disable(g.DEPTH_TEST); g.disable(g.BLEND); g.bindVertexArray(k.empty); let p = k.prog(QUAD_VS, BLUR_FS); g.useProgram(p.p);
    [[0, S.out[0], 1 / 130, S.out[1]], [1, S.bl[0][1].t, 1 / 14, 1]].forEach(([i, src, r, n]) => { const [a, b] = S.bl[i]; g.viewport(0, 0, a.w, a.h); g.bindFramebuffer(g.FRAMEBUFFER, a.f); k.bind(p, 'uT', src, 0); g.uniform2f(p.u.uD, r, 0); g.uniform1f(p.u.uN, n); g.drawArrays(g.TRIANGLES, 0, 3); g.bindFramebuffer(g.FRAMEBUFFER, b.f); k.bind(p, 'uT', a.t, 0); g.uniform2f(p.u.uD, 0, r * S.W / S.H); g.uniform1f(p.u.uN, 1); g.drawArrays(g.TRIANGLES, 0, 3); });
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, S.W, S.H); p = k.prog(QUAD_VS, POST_FS); g.useProgram(p.p); k.bind(p, 'uT', S.out[0], 0); k.bind(p, 'uB1', S.bl[0][1].t, 1); k.bind(p, 'uB2', S.bl[1][1].t, 2); g.uniform1f(p.u.uN, S.out[1]); g.uniform1f(p.u.uEx, P.ex); g.uniform1f(p.u.uGrain, P.grain); g.uniform1f(p.u.uSat, P.sat); g.uniform1f(p.u.uCon, P.con); g.uniform1f(p.u.uVig, P.vig); g.uniform1f(p.u.uSoft, P.soft); g.uniform3fv(p.u.uWB, S.sc.wb || [1, 1, 1]); g.drawArrays(g.TRIANGLES, 0, 3);
  };
  return S;
}
