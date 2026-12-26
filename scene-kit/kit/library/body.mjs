// Skeletons and what people wear on them. Made by tools/bundle.sh; do not edit.
import*as y from"/three/build/three.module.js";const p=(e,t,n)=>Math.min(n,Math.max(t,e)),e={r:.352,front:-.57,back:.56,crank:[.29,.13,.17],pedalX:.148,grip:[.298,1.077,-.09],saddle:[1.02,.42],riddenSeat:[.89,.37]},{abs:x,atan2:i,cos:a,max:o,min:s,sin:c,sqrt:l}=Math,u=(e,t,n=0)=>l(e*e+t*t+n*n);var d=class{n;data;from;to;width;constructor(e,t=96){this.n=t,this.width=e[0].length-1,this.from=e[0][0],this.to=e[e.length-1][0],this.data=new Float32Array((t+1)*this.width);for(let n=0;n<=t;n++){let r=this.from+(this.to-this.from)*n/t,i=0;for(;i<e.length-2&&r>e[i+1][0];)i++;let a=e[i],o=e[i+1],s=o[0]-a[0],c=(r-a[0])/s;for(let t=1;t<=this.width;t++){let r=(o[t]-a[t])/s,l=n=>{let i=e[n-1],a=e[n],o=e[n+1];if(!i||!o)return r;let s=(a[t]-i[t])/(a[0]-i[0]),c=(o[t]-a[t])/(o[0]-a[0]);return s*c<=0?0:2*s*c/(s+c)},u=l(i),d=l(i+1),f=c*c,p=f*c;this.data[n*this.width+t-1]=(2*p-3*f+1)*a[t]+(p-2*f+c)*s*u+(3*f-2*p)*o[t]+(p-f)*s*d}}}at(e,t){let n=s(1,o(0,(e-this.from)/(this.to-this.from)))*this.n,r=s(this.n-1,n|0),i=n-r,a=this.width;return this.data[r*a+t]*(1-i)+this.data[(r+1)*a+t]*i}soft(e,t){let n=s(1,o(0,(e-this.from)/(this.to-this.from)))*this.n,r=s(this.n-1,n|0),i=n-r,a=this.width,c=this.data,l=c[r*a+t],u=c[(r+1)*a+t],d=r?c[(r-1)*a+t]:2*l-u,f=r<this.n-1?c[(r+2)*a+t]:2*u-l;return l+.5*i*(u-d+i*(2*d-5*l+4*u-f+i*(3*(l-u)+f-d)))}},f=class{bumps;map;rows;constructor(e,t=[],n=e=>e){this.bumps=t,this.map=n,this.rows=new d(e,48)}radius(e,t){t=this.map(t);let n=a(e),r=c(e),i=this.rows,o=i.soft(t,n>0?0:1),s=i.soft(t,r>0?2:3),l=1/u(n/o,r/s);for(let n of this.bumps){let r=(t-n.t)/n.st;if(x(r)>2.6)continue;let i=e*57.29578-n.a;i-=360*Math.round(i/360);let a=i/n.sa;x(a)<2.6&&(l+=n.amp*Math.exp(-r*r-a*a))}return l}cx(e){return this.rows.soft(this.map(e),4)}cy(e){return this.rows.soft(this.map(e),5)}dist(e,t,n,r=0){e-=this.cx(n),t-=this.cy(n);let a=i(t,e),s=this.radius(a,n),c=u(e,t)-s-r;if(x(c)>9)return c*.95;let d=(this.radius(a+.05,n)-s)/(.05*o(s,1)),f=(this.radius(a,n+2)-s)/2;return c/l(1+d*d+f*f)}};y.Skeleton;const t=(e,t,n,r,i)=>({t:e,a:t,amp:n,st:r,sa:i}),m=[[-330,50,50,50,50,0,0],[-270,49,49,50,50,0,0],[-200,45,43,49,49,0,0],[-140,42,41,49,47,0,0],[-80,38,38,43,43,0,0],[-35,38,40,37,38,0,1],[0,40,42,34,35,0,3],[35,43,42,37,35,0,2],[70,42,41,39,36,0,1],[110,37,36,37,35,0,0],[155,29,28,33,32,0,0],[200,22.5,22,29.5,29,0,0],[232,19.6,19.4,27,27.6,0,0],[255,19.2,19,28.6,28.4,0,0],[275,17,17,28,27,0,0]],h=[t(-150,88,5,52,34),t(-175,-72,4.5,60,30),t(-190,-118,4,55,26),t(-150,10,-2,60,14),t(-150,172,-2,60,14),t(4,-90,6.5,17,20),t(-6,178,3.5,15,16),t(-4,0,2.5,15,16),t(-22,-90,-3,14,22),t(48,32,5,42,24),t(70,172,3.5,48,26),t(95,-48,2.5,60,16),t(24,95,-3,20,26),t(222,178,1.1,34,7),t(225,158,.9,30,6),t(215,40,.8,40,10),t(243,-38,3.6,9,20),t(248,74,1.6,9,18)];((e,t)=>new f(m,h,n=>n<0?n*290/e:t-n<60?255-(t-n):n*195/195))(290,255);const g=e=>(e-640)/5.2,_=e=>(e-985)/5.2,{abs:v,exp:n,max:ee,min:te,sqrt:b}=Math,r=(e,t)=>t.map(([t,n,r,i,a])=>[t,n,r/2/5.2,i*e,a*e]),S=[{joints:[[522,562],[487,332],[479,200]],tip:[482,79],cap:8.4,low:-1.5,roll:0,nail:[484,116,61,70],rows:r(1,[[528,600,112,11,11.5],[508,470,107,9.6,11],[496,401,104,8.6,10.6],[485,332,108,9.6,9.4],[480,265,97,7.9,9.4],[479,200,94,7.5,7.8],[481,140,88,6.2,8.2],[482,122,86,5.7,7.8]])},{joints:[[642,578],[627,308],[624,150]],tip:[628,18],cap:8.4,low:0,roll:0,nail:[629,56,62,76],rows:r(1.02,[[643,610,112,11.4,11.5],[631,460,104,9.6,11],[628,380,103,8.6,10.6],[626,308,106,9.7,9.4],[624,230,96,7.9,9.4],[624,150,92,7.5,7.8],[627,85,89,6.2,8.2],[628,62,86,5.7,7.8]])},{joints:[[742,602],[754,368],[768,215]],tip:[778,87],cap:8,low:-1.2,roll:0,nail:[777,126,55,72],rows:r(.95,[[738,640,108,11.2,11.5],[742,475,98,9.6,11],[748,429,94,8.7,10.6],[753,368,97,9.7,9.4],[761,290,85,7.8,9.4],[768,215,83,7.5,7.8],[773,150,82,6.2,8.2],[775,130,79,5.7,7.8]])},{joints:[[836,648],[872,462],[895,347]],tip:[908,230],cap:7,low:-3.8,roll:.06,nail:[909,263,46,62],rows:r(.85,[[826,690,104,11,12],[853,530,91,9.7,11.4],[861,504,88,9,10.6],[871,462,86,9.7,9.4],[883,404,80,7.8,9.4],[894,346,78,7.4,7.8],[901,290,77,6.2,8.2],[904,270,73,5.7,7.8]])}],C={joints:[[478,895],[352,706],[289,584]],tip:[211,446],cap:9.4,low:-9,roll:.42,nail:[226,492,60,74],rows:r(1,[[480,900,118,11,13],[415,800,116,10.5,14],[352,706,108,10,11.5],[331,652,103,9,10.4],[296,580,106,9.4,9.6],[258,508,98,7.6,9.8],[240,482,93,6.6,9.4]])};var w=class{f;ox;oz;dx;dz;len;t;constructor(e){this.f=e;let[t,n]=[e.rows[0],e.rows[e.rows.length-1]];this.ox=g(t[0]),this.oz=_(t[1]);let r=g(n[0])-this.ox,i=_(n[1])-this.oz;this.len=u(r,i),this.dx=r/this.len,this.dz=i/this.len,this.t=new d(e.rows.map(([e,t,n,r,i])=>{let[a,o]=this.on(g(e),_(t));return[a,o,n,r,i]}),48)}on(e,t){return e-=this.ox,t-=this.oz,[e*this.dx+t*this.dz,-e*this.dz+t*this.dx]}dist(e,t,n){e-=this.ox,n-=this.oz;let r=e*this.dx+n*this.dz,i=n*this.dx-e*this.dz,a=this.t,o=ee(v(i)-18,-r-16,r-this.len-14);if(o>9)return o;let s=a.at(r,1),c=i-a.at(r,0),l=t-this.f.low,d=this.f.roll;if(d){let e=c+l*d;l=(l-c*d)/b(1+d*d),c=e/b(1+d*d)}let f=a.at(r,l>0?2:3),p=r>this.len?(r-this.len)/this.f.cap:r<0?r/12:0,m=c/s,h=l/f,g=b(m*m+h*h+p*p);return g<.001?-te(s,f):g*(g-1)/u(m/s,h/f,p/this.f.cap)}half(e){return this.t.at(e,1)}mid(e){return this.t.at(e,0)}};S.map(e=>new w(e)),new w(C),new d([[570,452,884,11.5,12.5],[620,450,883,12.5,13],[700,452,871,13.2,14],[780,456,860,14,14.5],[860,462,839,15,15],[940,474,803,16.5,16],[1010,490,795,18,17]].map(([e,t,n,r,i])=>[_(e),g(t),g(n),r,i]),64),[[[528,585],[628,900]],[[644,600],[650,905]],[[741,620],[682,900]],[[832,665],[706,900]]].map(([e,t])=>[g(e[0]),_(e[1]),g(t[0]),_(t[1])]),g(405),_(720),g(462),_(640);const T=([e,t],n)=>new y.Vector3(g(e),n,_(t)),ne=[C,...S].map(e=>e.joints.map((t,n)=>T(t,e.low+(n?-.5:0)))),re=[C,...S].map(e=>T(e.tip,e.low));new y.Matrix4,new y.Matrix4,new y.Quaternion,new y.Quaternion,new y.Euler,new y.Vector3(0,1,0),[C,...S].map((e,t)=>{let n=re[t].clone().sub(ne[t][0]).setY(0).normalize();return new y.Vector3(-n.z,e.roll?e.roll*.8:0,n.x).normalize()});const E=(e,t,n,r=0)=>({bend:[e,t,n],spread:r}),ie={hang:{thumb:{over:.14,down:.32,roll:.45,bend:[.26,.22]},fingers:[E(.24,.38,.2,.01),E(.33,.46,.24),E(.4,.54,.28,-.02),E(.44,.54,.28,-.06)]},half:{thumb:{over:.2,down:.42,roll:.5,bend:[.45,.36]},fingers:[E(.6,.95,.45,.02),E(.72,1.05,.5),E(.8,1.1,.52,-.03),E(.84,1.08,.52,-.08)]},phone:{thumb:{over:.05,down:.75,roll:.55,bend:[.35,.3]},fingers:[E(.3,.75,.5,.02),E(.36,.85,.55),E(.4,.95,.6,-.04),E(.45,1,.6,-.1)]},grip:{thumb:{over:.55,down:.46,roll:.82,bend:[.6,.7]},fingers:[E(1.2,1.45,.75,.02),E(1.25,1.5,.8),E(1.28,1.52,.8,-.04),E(1.3,1.5,.8,-.08)]},flat:{thumb:{over:-.12,down:.12,roll:.3,bend:[.12,.1]},fingers:[E(.16,.24,.14,.05),E(.18,.26,.15),E(.2,.3,.16,-.05),E(.22,.32,.18,-.12)]},open:{thumb:{over:-.12,down:.05,roll:.3,bend:[.05,.05]},fingers:[E(.12,.23,.14,-.08),E(.16,.26,.16),E(.22,.32,.18,.045),E(.27,.38,.22,.13)]},cup:{thumb:{over:.12,down:.85,roll:.5,bend:[.45,.35]},fingers:[E(.6,.9,.5,.03),E(.68,.95,.52),E(.74,1,.54,-.05),E(.78,1,.54,-.11)]}};Object.keys(ie).length;const D=[`pelvis`,`chest`,`head`,`upperR`,`foreR`,`handR`,`thighR`,`shankR`,`footR`,`toeR`,`hemR`,`upperL`,`foreL`,`handL`,`thighL`,`shankL`,`footL`,`toeL`,`hemL`,`phone`,`gripR`,`gripL`,`backR`,`backL`,`ponytail`],O=e=>D.indexOf(e),k=(e,t,n)=>Array.from({length:n},(r,i)=>e+(t-e)*(i+1)/n),A=(e,t,n)=>Array.from({length:e},(e,r)=>r>=t&&r<n?[r,r+.5]:[r]).flat(),ae=A(65,20,44),oe=A(58,19,45).filter(e=>Number.isInteger(e)||e<27||e>32),j=(e,t,n,r,i,a,o,s,c,l=!1)=>({id:e,rows:t.length,cols:n+1,vs:t,pic:r,chart:i,flip:e.endsWith(`L`)&&e!==`stole`,lying:l,bones:[0,1,2,3].map(e=>O(a[e]??a[0])),at:0,kind:o,mid:s,far:c}),M=e=>Array.from({length:e},(t,n)=>n/(e-1)),se=[0,.004,.008,...k(.008,.3,16),...k(.3,.585,14),.59,.595,...k(.595,.975,12),.988,1],N=[0,...k(0,.47,13),.48,.49,...k(.49,.975,10),.985,.993,1],ce=[1,4,7,10,14,18,22,27,32,34,38,42,46,48],le=[2,8,18,32,46],P=[0,3,6,9,12,14,16,20,23,26,28],F=[0,5,14,26],I=[640,0,224,448],L=[864,0,160,320],R=[864,320,160,176],z=[0,544,80,96];[j(`head`,oe.map(e=>e/57),ae.length-1,`head`,[0,0,640,544],[`chest`,`head`],1,[20,4],[7,8]),j(`torso`,se,48,`cloth`,[0,0,640,640],[`pelvis`,`chest`,`hemR`,`hemL`],0,[ce,3],[le,6]),j(`legR`,N,20,`cloth`,I,[`pelvis`,`thighR`,`shankR`,`footR`],0,[P,2],[F,5]),j(`legL`,N,20,`cloth`,I,[`pelvis`,`thighL`,`shankL`,`footL`],0,[P,2],[F,5]),j(`armR`,N,20,`cloth`,L,[`chest`,`upperR`,`foreR`,`handR`],0,[P,2],[F,5]),j(`armL`,N,20,`cloth`,L,[`chest`,`upperL`,`foreL`,`handL`],0,[P,2],[F,5]),j(`shoeR`,M(20),24,`cloth`,R,[`shankR`,`footR`,`toeR`],3,[7,3],[3,6]),j(`shoeL`,M(20),24,`cloth`,R,[`shankL`,`footL`,`toeL`],3,[7,3],[3,6]),j(`earR`,M(13),24,`head`,z,[`head`],1,[5,4],[0,0]),j(`earL`,M(13),24,`head`,z,[`head`],1,[5,4],[0,0]),j(`knot`,M(25),32,`head`,[88,544,552,96],[`chest`,`head`,`ponytail`],1,[7,4],[4,8],!0),j(`pack`,M(17),16,`cloth`,[640,448,224,192],[`chest`,`head`],0,[7,2],[4,4]),j(`phone`,M(4),4,null,[0,0,1,1],[`phone`],4,[4,1],[0,0]),j(`mask`,M(9),12,null,[0,0,1,1],[`chest`,`head`],6,[5,2],[3,4]),j(`stole`,M(65),16,null,[0,0,1,1],[`pelvis`,`chest`],7,[15,4],[7,8]),j(`wrap`,M(21),48,null,[0,0,1,1],[`chest`,`head`],8,[9,4],[4,8]),j(`hair`,M(480),1,`head`,[0,0,640,544],[`head`],5,[0,0],[0,0])].reduce((e,t)=>(t.at=e,e+t.rows*t.cols),0),O(`pelvis`),O(`chest`),O(`hemR`),O(`hemL`),O(`pelvis`),O(`chest`),O(`backR`),O(`backL`),O(`pelvis`),O(`chest`),O(`hemR`),O(`backR`),O(`pelvis`),O(`chest`),O(`hemL`),O(`backL`);const ue=(e,t=0)=>{let n=Math.sin(e*127.1+t*311.7)*43758.5453;return n-Math.floor(n)};function B(e,t,n){let r=0,i=e.length-1;if(t>=e[0][0])return e[0][n];if(t<=e[i][0])return e[i][n];for(;i-r>1;){let n=r+i>>1;e[n][0]>=t?r=n:i=n}return((e,t,n)=>e+(t-e)*n)(e[r][n],e[i][n],(e[r][0]-t)/(e[r][0]-e[i][0]))}const de=(e,t,n=0)=>{let r=e/(t-1)*2-1;return Math.PI*(r*(1-n)+r*r*r*n)};function V(e,t){let[n,r,i,a,o,s,c]=e.hands[t],l=t?-1:1,u=c/.0425,d=s/.184,f=-o*l,p=a*l;return Float64Array.of(0,f*u,-a*d,n,0,p*u,-o*d,r,u,0,0,i)}{let e=[];for(let t=1;e.length<120;t++){let n=t*.7548776662%1,r=t*.5698402909%1,i=Math.abs(de(n*64,65,.45)),a=Math.sin(Math.min(1,r/.3)*Math.PI*.5)*(.55+1.35*(n*2-1)**2);r>.86||r>.34&&i<1.15||ue(t,7)>a||e.push([n,Math.max(.015,r)])}}const H=(e,t,n)=>e+(t-e)*n;Object.fromEntries(D.map((e,t)=>[e,t]));const U=()=>/* @__PURE__ */ new Float64Array(3),W=()=>/* @__PURE__ */ new Float64Array(9),G=(e,t,n)=>Math.sqrt(e*e+t*t+n*n);function K(e,t,n,r,i,a,o){let s=G(t,n,r)||1;t/=s,n/=s,r/=s;let c=i*t+a*n+o*r;i-=t*c,a-=n*c,o-=r*c;let l=G(i,a,o)||1;i/=l,a/=l,o/=l,e[0]=i,e[3]=a,e[6]=o,e[1]=t,e[4]=n,e[7]=r,e[2]=a*r-o*n,e[5]=o*t-i*r,e[8]=i*n-a*t}var et=class{body;pelvis=U();spine;neck;head;legs;arms;balls;seatedBalls;riseTravel;hem;spread;half;ahead;phone;hairTie;grips;handBind;constructor(e){this.body=e;let t=e.joints,n=e=>Float64Array.from(t[e]);if(this.spine=n(`spine`),this.neck=n(`neck`),this.head=n(`head`),e.extra?.kind===`tail`){let[t,n,,r,i]=e.extra.rows[0];this.hairTie=Float64Array.of(n,t,(r+i)/2)}let r=(e,t,n)=>{let r=W(),i=W(),a=Math.abs(t[1]-e[1])>0,o=[t[0]-e[0],t[1]-e[1],t[2]-e[2]],s=[n[0]-t[0],n[1]-t[1],n[2]-t[2]];return K(r,o[0],o[1],o[2],a?-o[1]:1,o[0],0),K(i,s[0],s[1],s[2],-s[1],s[0],0),{a:e,b:t,c:n,upper:Math.hypot(...o),lower:Math.hypot(...s),fa:r,fb:i}};this.legs=[`R`,`L`].map(e=>r(n(`hip`+e),n(`knee`+e),n(`ankle`+e))),this.arms=[`R`,`L`].map(e=>r(n(`shoulder`+e),n(`elbow`+e),n(`wrist`+e))),this.balls=[`R`,`L`].map(e=>n(`ball`+e));let i=this.legs[0].upper*.94;this.seatedBalls=this.balls.map(([e,t,n],r)=>Float64Array.of(e*1.15,t,n-i+(r?.05:-.02)));for(let e=0;e<3;e++)this.pelvis[e]=(this.legs[0].a[e]+this.legs[1].a[e])/2;let a=e.torso[e.torso.length-1][0];this.hem=this.legs.map(t=>{let n=e.skirt?a:t.b[1],r=p((t.b[1]-n)/(t.b[1]-t.c[1]),0,1),i=p((t.a[1]-n)/(t.a[1]-t.b[1]),0,1),o=U(),s=W();for(let e=0;e<3;e++)o[e]=r?H(t.b[e],t.c[e],r):H(t.a[e],t.b[e],i);return K(s,o[0]-t.a[0],o[1]-t.a[1],o[2]-t.a[2],1,0,0),{p:o,f:s,below:r,along:i}});let o=this.arms[0].a[1]-this.arms[0].upper-this.arms[0].lower,s=0;for(let t of e.torso)t[0]>o-.12&&t[0]<o+.25&&(s=Math.max(s,(t[2]-t[1])/2));this.spread=Math.asin(p((s+.032-this.arms[0].a[0])/(this.arms[0].upper+this.arms[0].lower),.06,.45)),this.half=(this.balls[0][0]-this.balls[1][0])/2,this.ahead=-this.balls[0][2],this.riseTravel=-(this.seatedBalls[0][2]+this.seatedBalls[1][2])/2-this.ahead;let c=function(e){let[t,n,r,i,a,o]=e.hands[0],s=a,c=-i,l=o*.56;return{x:t+i*l+s*.031,y:n+a*l+c*.031,z:r-.006,dx:i,dy:a,nx:s,ny:c}}(e);this.phone=Float64Array.of(c.x,c.y,c.z),this.grips=[V(e,0),V(e,1)],this.handBind=this.grips.map(e=>{let t=W();return K(t,-e[2],-e[6],0,e[6],-e[2],0),t})}};e.grip,[...e.riddenSeat],e.pedalX,e.crank[0],e.crank[1],e.crank[2];const tt=new y.Mesh(new y.PlaneGeometry(2,2));tt.frustumCulled=!1,new y.OrthographicCamera(-1,1,1,-1,0,1);const q=`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;new y.ShaderMaterial({uniforms:{map:{value:null}},vertexShader:q,depthTest:!1,depthWrite:!1,blending:y.NoBlending,fragmentShader:`uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }`}),new y.ShaderMaterial({uniforms:{map:{value:null},bump:{value:1},px:{value:1/1024}},vertexShader:q,depthTest:!1,depthWrite:!1,blending:y.NoBlending,fragmentShader:`
    uniform sampler2D map; uniform float bump, px; varying vec2 vUv;
    float h(vec2 o) { vec3 c = textureLod(map, fract(vUv + o * px), 0.).rgb; return sqrt(dot(c, vec3(.3, .59, .11))); }
    void main() {
      float c = h(vec2(0.));
      float l = h(vec2(-1., 0.)), r = h(vec2(1., 0.)), d = h(vec2(0., -1.)), u = h(vec2(0., 1.));
      float l2 = h(vec2(-3., 0.)), r2 = h(vec2(3., 0.)), d2 = h(vec2(0., -3.)), u2 = h(vec2(0., 3.));
      vec2 g = vec2(l - r, d - u) * 2.2 + vec2(l2 - r2, d2 - u2) * 1.4;
      vec3 n = normalize(vec3(g * bump, 1.));
      gl_FragColor = vec4(n.xy * .5 + .5, c, clamp(abs(c - (l + r + d + u + l2 + r2 + d2 + u2) / 8.) * 6., 0., 1.));
    }`});const J=(/* @__PURE__ */ `asphalt.asphalt-old.pavers.klinker.grass.earth.cobbles.brick-red.brick-dark.brick-buff.stucco.plaster-worn.limestone.concrete.tiles-clay.slate.roof-flat.quay.bark.wood.metal-painted.rust.meadow.forest-floor.sand.ballast.court.concrete-road`.split(`.`)).length+14,Y={uSurf:{value:null},uSurfN:{value:null},uSurfA:{value:Array.from({length:J},()=>new y.Vector4(1,1,.9,0))},uSurfB:{value:Array.from({length:J},()=>new y.Vector3(1,1,1))}},nt=`
  precision highp sampler2DArray;
  uniform sampler2DArray uSurf, uSurfN;
  uniform vec4 uSurfA[${J}];
  uniform vec3 uSurfB[${J}];
  /** Texture relative to its own average: multiply by the colour you want the surface to have. p is in metres. */
  vec3 surfTone(vec2 p, int l) { return texture(uSurf, vec3(p * uSurfA[l].xy, float(l))).rgb * uSurfB[l]; }
  vec3 surfColor(vec2 p, int l) { return texture(uSurf, vec3(p * uSurfA[l].xy, float(l))).rgb; }
  /** xy = slope, z = height, w = fine contrast */
  vec4 surfBump(vec2 p, int l) { vec4 b = texture(uSurfN, vec3(p * uSurfA[l].xy, float(l))); b.xy = b.xy * 2. - 1.; return b; }
  /** Bend a view-space normal by a slope given along the directions in which p.x and p.y grow. */
  vec3 surfBend(vec3 N, vec3 viewPos, vec2 p, vec2 s) {
    vec3 q0 = dFdx(viewPos), q1 = dFdy(viewPos); vec2 st0 = dFdx(p), st1 = dFdy(p);
    vec3 a = cross(q1, N), b = cross(N, q0);
    vec3 T = a * st0.x + b * st1.x, B = a * st0.y + b * st1.y;
    float d = max(dot(T, T), dot(B, B));
    return d == 0. ? N : normalize(N * sqrt(max(1. - dot(s, s), .05)) + (T * s.x + B * s.y) * inversesqrt(d));
  }`;({}),y.ShaderChunk.opaque_fragment+=`
#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, vFogDepth));
#endif`,y.ShaderChunk.fog_fragment=``;{let e=y.ShaderChunk.shadowmap_pars_fragment,t=e.indexOf(`float getShadow( sampler2DShadow`),n=e.indexOf(`float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;`,t),r=e.indexOf(`) * 0.2;`,n);t>=0&&n>t&&r>n&&r<e.indexOf(`return mix(`,t)&&(y.ShaderChunk.shadowmap_pars_fragment=e.slice(0,n)+`
      shadow = texture(shadowMap, shadowCoord.xyz);
      if (shadowRadius > 0.0) {
        vec2 stepUV = radius * 0.4472135955;
        #define SHADOW_TAP(x, y) texture(shadowMap, vec3(shadowCoord.xy + vec2(x, y) * stepUV, shadowCoord.z))
        shadow = shadow * .20
          + (SHADOW_TAP(2., 1.) + SHADOW_TAP(-2., -1.) + SHADOW_TAP(-1., 2.) + SHADOW_TAP(1., -2.)) * .12
          + (SHADOW_TAP(1., 3.) + SHADOW_TAP(-1., -3.) + SHADOW_TAP(3., -1.) + SHADOW_TAP(-3., 1.)) * .08;
        #undef SHADOW_TAP
      }`+e.slice(r+8))}const rt=`
  uniform int uLampN; uniform vec4 uLamp[24]; uniform vec3 uLampCol[24];
  /** Light from the street lamps that falls on a surface */
  vec3 lampLight(vec3 at, vec3 n) {
    vec3 sum = vec3(0.);
    for (int i = 0; i < 24; i++) {
      if (i >= uLampN) break;
      vec3 d = uLamp[i].xyz - at; float r2 = dot(d, d);
      if (r2 < 900.) { float k = 1. - r2 * r2 / 810000.; sum += uLampCol[i] * uLamp[i].w * max(0., dot(n, d)) / (r2 * sqrt(r2)) * k * k; }
    }
    return sum;
  }`,it={uTime:{value:0},uWind:{value:1},uWetness:{value:0},uNight:{value:0},uSunDir:{value:new y.Vector3(.4,.6,.3)},uSunCol:{value:new y.Color(1,.9,.75)},uHorizon:{value:new y.Color(.75,.8,.85)},uZenith:{value:new y.Color(.25,.45,.75)},uFog:{value:new y.Vector2(120,640)},uNoise:{value:null},uLampN:{value:0},uLamp:{value:Array.from({length:24},()=>new y.Vector4)},uLampCol:{value:Array.from({length:24},()=>new y.Color)}};it.uNoise.value=function(){let e=8117,t=()=>(e=e*16807%0x7fffffff)/0x7fffffff,n=/* @__PURE__ */ new Uint8Array(262144),r=e=>{let n=Float32Array.from({length:e*e},()=>t());return(t,r)=>{let i=t/256*e,a=r/256*e,o=Math.floor(i),s=Math.floor(a),c=e=>e*e*(3-2*e),l=c(i-o),u=c(a-s),d=(t,r)=>n[t%e+r%e*e];return(d(o,s)*(1-l)+d(o+1,s)*l)*(1-u)+(d(o,s+1)*(1-l)+d(o+1,s+1)*l)*u}},i=()=>[r(8),r(32),r(128)],a=[i(),i(),i()],o=r(128);for(let e=0;e<256;e++)for(let r=0;r<256;r++){let i=(r+e*256)*4;a.forEach(([t,a,o],s)=>{n[i+s]=255*(t(r,e)*.4+a(r,e)*.32+o(r,e)*.28)}),n[i+3]=255*(.35*t()+.65*o(r,e))}let s=new y.DataTexture(n,256,256);return s.wrapS=s.wrapT=y.RepeatWrapping,s.minFilter=y.LinearMipmapLinearFilter,s.magFilter=y.LinearFilter,s.generateMipmaps=!0,s.anisotropy=8,s.needsUpdate=!0,s}();function X(e,t,n){return e.onBeforeCompile=e=>{Object.assign(e.uniforms,it),n(e)},e.customProgramCacheKey=()=>t,e}const Z=new y.DataTexture(function(e=512){let t=17393,n=()=>(t=t*16807%0x7fffffff)/0x7fffffff,r=t=>(t+e)%e,i=(t,n)=>r(n)*e+r(t),a=new Float32Array(e*e),o=new Uint8ClampedArray(e*e*4);for(let e=0;e<a.length;e++)a[e]=n()*.32,o[4*e+2]=58+85*n(),o[4*e+3]=20+48*n();for(let t=0;t<e*e/12;t++){let t=Math.floor(n()*e),r=Math.floor(n()*e),s=.8+5*n()**3,c=1+n(),l=n()*Math.PI,u=Math.cos(l),d=Math.sin(l),f=.35+.18*s+.3*n(),p=78+170*n(),m=65+175*n(),h=Math.ceil(s);for(let e=-h;e<=h;e++)for(let l=-h;l<=h;l++){let h=(u*l-d*e)/s,g=(d*l+u*e)*c/s,_=h*h+g*g+.14*n();if(_>=1)continue;let v=i(t+l,r+e),y=f*Math.min(1-_*.26,(1-_)*2)+.11*n();y<a[v]||(a[v]=y,o[v*4+2]=p*(.85+.21*n()),o[v*4+3]=m*(1-.6*_))}}for(let t=0;t<e;t++)for(let n=0;n<e;n++){let e=i(n,t)*4;o[e]=127.5+70*(a[i(n-1,t)]-a[i(n+1,t)]),o[e+1]=127.5+70*(a[i(n,t-1)]-a[i(n,t+1)])}return new Uint8Array(o.buffer)}(),512,512);Z.wrapS=Z.wrapT=y.RepeatWrapping,Z.minFilter=y.LinearMipmapLinearFilter,Z.magFilter=y.LinearFilter,Z.generateMipmaps=!0,Z.anisotropy=8,Z.needsUpdate=!0;const at={uChips:{value:Z},uMirror:{value:null},uStreetDepth:{value:null},uMirrorM:{value:new y.Matrix4},uHasMirror:{value:0},uRoadMirrorY:{value:0}};function ot(e=!1){let t=new y.MeshStandardMaterial({vertexColors:!0,side:y.DoubleSide,depthTest:!1,depthWrite:!1});return Object.assign(t,e?{stencilWrite:!0,stencilRef:2,stencilFunc:y.EqualStencilFunc}:{stencilWrite:!0,stencilRef:0,stencilFunc:y.AlwaysStencilFunc,stencilZPass:y.ReplaceStencilOp,stencilZFail:y.ReplaceStencilOp}),X(t,`ground-wet-v6`,e=>{Object.assign(e.uniforms,Y,at),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
attribute float kind; attribute vec2 guv; flat varying float vKind; varying vec2 vGuv; varying vec3 vGw;`).replace(`#include <beginnormal_vertex>`,`vec3 objectNormal = vec3(0., 1., 0.);`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vKind = kind; vGuv = guv; vGw = (modelMatrix * vec4(position, 1.)).xyz;`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
${nt}
${rt}
uniform sampler2D uNoise, uChips, uMirror, uStreetDepth; uniform mat4 uMirrorM; uniform float uWetness, uHasMirror, uRoadMirrorY; flat varying float vKind; varying vec2 vGuv; varying vec3 vGw;`).replace(`#include <color_fragment>`,`
  vec2 wp = vGw.xz;
  vec4 fines = texture2D(uNoise, wp * .83) - .5;
  vec3 patches = texture2D(uNoise, wp * .11 + .3).rgb - .5;
  vec3 grade = texture2D(uNoise, wp * .017).rgb - .5;
  float grain = fines.a, mid = patches.g, broad = grade.b;
  float w = max(fwidth(wp.x), fwidth(wp.y));
  vec3 g = vColor.rgb * vColor.rgb;
  float gRough = .9, joint = 0.; vec2 gSlope = vec2(0.);
  int kind = int(floor(vKind + .5));
  bool blocks = kind == 2 || kind == 3 || kind == 6 || kind >= 28;
  if (kind >= 0) {
    vec2 p = vGuv;
    vec4 b = surfBump(p, kind);
    vec3 tone = surfTone(p, kind);
    bool loose = kind <= 1 || kind == 4 || kind == 5;
    if (loose) {
      // Materials without a pattern of their own: blend with a turned, larger copy so the tile never shows.
      vec2 r = mat2(.8, .6, -.6, .8) * p * .61 + 17.3;
      float m = smoothstep(-.12, .12, mid + broad * .6);
      tone = mix(tone, surfTone(r, kind), m);
      vec4 b2 = surfBump(r, kind);
      b = mix(b, vec4(b2.xy * mat2(.8, -.6, .6, .8), b2.zw), m);
    }
    g *= tone;
    gSlope = b.xy; gRough = uSurfA[kind].z + b.w * .1;
    if (blocks) {
      // Follow the actual bond in each paving photo, including local surfaces.
      // Relative tone approaches one as the joints fall below a pixel.
      float shade = dot(tone, vec3(.3, .59, .11));
      joint = 1. - smoothstep(.49, .95, shade - min(length(b.xy), .5) * .24);
    }
    if (kind <= 1) {
      // Oil, tar seams and polish in the wheel tracks
      float stain = smoothstep(.12, .3, texture2D(uNoise, wp * .023 + .7).r - .5 + grain * .1);
      float track = 1. - smoothstep(.1, .55, abs(abs(vGuv.y) - .85));
      g *= (1. + broad * .24 + mid * .1) * (1. - stain * .22) * (1. - track * .08);
      gRough -= stain * .22 + track * .07;
    } else if (kind == 4) {
      g *= 1. + mid * .4 + broad * .5;
      g = mix(g, g * vec3(1.25, 1.06, .62), clamp(broad * 1.7 + .2, 0., 1.) * .55);
    } else {
      g *= 1. + mid * .16 + broad * .2;
      g = mix(g, g * vec3(.72, .8, .62), smoothstep(.16, .34, mid + broad * .6) * .35); // damp, mossy patches
    }
  } else if (kind == -2) {
    // Road paint wears off where the stone sticks out
    vec4 b = surfBump(vGuv, 0);
    float wear = smoothstep(.02, .3, grain * .9 + mid * .5 + b.z * .35 - .1);
    g = mix(g, vec3(.1), wear * .55);
    gSlope = b.xy * .5; gRough = .62;
  } else {
    g *= 1. + grain * .22 + mid * .15 + broad * .15;
    gRough = .82;
  }
  // Mineral grains are locked to world metres even where two road strips overlap.
  // Mipmaps remove subpixel glints before they can crawl during a tracking shot.
  bool paved = kind == -2 || (kind >= 0 && kind <= 3) || kind == 6 || kind == 17 || kind >= 27;
  float pool = 0., damp = 0., slick = 0.;
  vec2 grit = vec2(0.);
  if (paved) {
    vec4 chip = texture2D(uChips, wp / .512);
    float coarse = kind <= 1 ? 1. : .45;
    grit = (chip.rg - .5) * coarse;
    g *= 1. + (chip.b - .5) * .83 * coarse;
    gRough += (.39 - chip.a) * .32 * coarse;
    if (uWetness > 0.) {
      // Warp the long depressions with the local grade. The same waterline
      // crosses road strips, paint and junctions regardless of their UVs.
      float wet = min(uWetness, 1.);
      vec2 drainage = mat2(.96, .28, -.28, .96) * wp + grade.rg * .8;
      vec3 dip = texture2D(uNoise, drainage * vec2(.036, .064) + .13).rgb - .5;
      float basin = mid * .52 + broad * .56 + dip.r * .94;
      // Concrete exposed beside the kerb collects silt and drains unevenly.
      float gutter = kind == 27 ? 1. : 0.;
      float channel = gutter * max(0., .235 + dip.b * .48 + patches.r * .22);

      // A second size of stone breaks up the half-metre repeat. Proud faces
      // interrupt the shallow edges but disappear under deeper, still water.
      mat2 turn = mat2(.8, .6, -.6, .8);
      vec4 stone = texture2D(uChips, turn * wp * .79 + dip.gb * .12);
      float relief = (stone.b - .53) * .14 + (chip.b - .53) * .09 - fines.r * .18 - grain * .1;
      float level = basin + channel - relief + wet * .47 - .585 - (blocks ? .14 : 0.);
      float fringe = .021 + min(w * .85, .1);
      float fill = smoothstep(.12, .55, wet);
      pool = fill * smoothstep(-fringe, fringe, level);
      slick = fill * smoothstep(-.19, .025, level);
      damp = max(pool, smoothstep(0., .87, wet) * smoothstep(-.5, .22, basin + wet * .52));

      // Wet binder darkens around the lighter aggregate. Keep the actual
      // paving bond porous, including on locally supplied block textures.
      float absorption = kind == 0 || kind == 1 || kind == 27 ? .67 : .46;
      if (blocks) absorption += .035 + patches.b * .28 + dip.g * .21;
      g *= (1. - damp * absorption) * (1. - pool * .15) * (1. - damp * joint * .58);
      g *= 1. - damp * gutter * vec3(.22, .31, .4);
      float exposed = coarse * damp * (1. - pool);
      vec3 mineral = mix(vec3(.86, .94, 1.), vec3(1.35, 1., .57), smoothstep(-.2, .2, fines.b + patches.r * .5));
      g *= 1. + exposed * ((stone.b - .53) * .9 + smoothstep(.57, .86, stone.b) * mineral * .7);
      grit += (stone.rg - .5) * turn * (.72 * exposed);

      float polish = dip.g * .32 + grain * .14 + (chip.a - .39) * .3 + (stone.a - .34) * .23;
      float filmRough = clamp((blocks ? .41 : .47) - polish - basin * .16 - slick * .09, blocks ? .3 : .21, .71);
      gRough = mix(gRough, mix(filmRough, .71, joint), damp);
      gRough = mix(gRough, .093 + .045 * (dip.b + .5), pool);
      gSlope *= (1. + damp * (.65 * joint - .23)) * (1. - pool * .97);
    }
  }
  diffuseColor.rgb = g;
`).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = clamp(gRough, .08, 1.);`).replace(`#include <normal_fragment_begin>`,`float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(0., cameraPosition.y < 0. ? -1. : 1., 0., 0.)).xyz); vec3 nonPerturbedNormal = normal;`).replace(`#include <normal_fragment_maps>`,`normal = surfBend(normal, -vViewPosition, vGuv, gSlope * clamp(1.4 - w * 9., 0., 1.)); normal = surfBend(normal, -vViewPosition, wp, grit * (.54 - .49 * pool));`).replace(`#include <opaque_fragment>`,`
        // Occlude the broad sky reflection in the pores between wet stones.
        // Direct specular stays intact so glints take their colour from the light.
        float occlusion = damp * (1. - pool) * mix(.35, .74, smoothstep(.18, .54, gRough + joint));
        outgoingLight -= reflectedLight.indirectSpecular * occlusion;
        if (damp > .001 && uHasMirror > .5 && cameraPosition.y > vGw.y) {
          vec4 proj = uMirrorM * vec4(vGw, 1.);
          vec3 V = normalize(cameraPosition - vGw);
          if (vGw.y > uRoadMirrorY + .005) {
            // Sidewalks and flush lanes sit above the carriageway. Start at
            // infinity, then intersect the reflected ray with the measured
            // depth of the street. The oblique near plane is parallel to
            // the pavement, so sampled depth varies with height as well as
            // distance. Solve in homogeneous space before dividing by w.
            vec4 ray = uMirrorM * vec4(-V.x, V.y, -V.z, 0.);
            vec2 farUV = ray.xy / max(ray.w, .001);
            float z = textureLod(uStreetDepth, farUV, 0.).r;
            float denom = ray.z - z * ray.w;
            float t = abs(denom) > .00001 ? (z * proj.w - proj.z) / denom : -1.;
            proj = z < .99999 && t > 0. ? proj + ray * min(t, 120.) : ray;
          }
          if (proj.w > .001) {
            vec2 bend = mix((gSlope + grit) * .023 + vec2(mid, grain) * .008, patches.rb * .002, pool);
            vec2 uv = proj.xy / proj.w + bend;
            // Leave room for the coarser of the two mip levels used by trilinear filtering.
            float lod = mix(1.7 + 3. * gRough - slick * .6, .16, pool);
            vec2 inset = .5 * exp2(ceil(lod)) / vec2(textureSize(uMirror, 0));
            vec2 edge = min(uv, 1. - uv) - inset;
            float coverage = smoothstep(0., .035, min(edge.x, edge.y));
            if (coverage > 0.) {
              vec3 reflection = textureLod(uMirror, uv, lod).rgb;
              // Replace the broad sky lobe with the reflected street under
              // the film, leaving the sun and lamp highlights intact.
              float grazing = pow(1. - clamp(V.y, 0., 1.), 5.);
              float fresnel = mix(.039, .91, grazing);
              float film = damp * (mix(.4, .11, smoothstep(.21, .52, gRough)) + slick * .22) * (1. - joint * .8);
              float amount = coverage * mix(film, .96, pool);
              vec3 skySpecular = reflectedLight.indirectSpecular * (1. - occlusion);
              outgoingLight += amount * (reflection * fresnel - skySpecular - totalDiffuse * fresnel);
            }
          }
        }
        #include <opaque_fragment>`).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>
reflectedLight.directDiffuse += lampLight(vGw, vec3(0., 1., 0.)) * BRDF_Lambert(material.diffuseColor);`).replace(`#include <aomap_fragment>`,`#include <aomap_fragment>
reflectedLight.indirectDiffuse *= cameraPosition.y < 0. ? .35 : .74;`)})}ot(),ot(!0);const st=new y.MeshBasicMaterial({colorWrite:!1,depthWrite:!1,depthTest:!1,side:y.DoubleSide});Object.assign(st,{stencilWrite:!0,stencilRef:2,stencilFunc:y.AlwaysStencilFunc,stencilZPass:y.ReplaceStencilOp});const ct=new y.MeshBasicMaterial({colorWrite:!1,side:y.DoubleSide});Object.assign(ct,{stencilWrite:!0,stencilRef:0,stencilFunc:y.EqualStencilFunc});const lt=new y.MeshBasicMaterial({colorWrite:!1,side:y.DoubleSide});Object.assign(lt,{stencilWrite:!0,stencilRef:2,stencilFunc:y.EqualStencilFunc}),X(new y.MeshStandardMaterial({vertexColors:!0,roughness:.85,shadowSide:y.DoubleSide}),`kerb`,e=>{Object.assign(e.uniforms,Y),e.uniforms.uChips=at.uChips,e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
attribute vec4 kerb; varying vec2 vK; flat varying vec2 vKi; varying vec3 vGw; varying float vDeep;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vK = kerb.xy; vKi = kerb.zw; vGw = (modelMatrix * vec4(position, 1.)).xyz; vDeep = -position.y;`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
${nt}
${rt}
uniform sampler2D uNoise, uChips; uniform float uWetness; varying vec2 vK; flat varying vec2 vKi; varying vec3 vGw; varying float vDeep;`).replace(`#include <color_fragment>`,`
      float paintKind = floor(vKi.y / 16. + .001), len = vKi.y - paintKind * 16.;
      // Course joints wander a few millimetres. Break up both the stone
      // division and the worn paint along that same boundary.
      vec4 fleck = texture2D(uNoise, vK * vec2(1.7, 2.8));
      float at = (vK.x + .013 * (fleck.r - .5) + .002 * (fleck.a - .5)) / len, id = floor(at);
      int kl = int(vKi.x + .5); vec2 kp = vec2(vK.x + id * 3.7, vK.y + id * 1.3);
      float w = max(fwidth(vK.x), 1e-4), own = fract(sin(id * 91.7) * 4375.5);
      vec3 g = vColor.rgb * mix(vec3(1.), surfTone(kp, kl), .8) * (.84 + .3 * own);
      vec4 chip = texture2D(uChips, vK / .48);
      float rough = .85, wear = fleck.g * .68 + texture2D(uNoise, vGw.xz * .31).g * .52;
      float edge = 1. - smoothstep(.005, .045, abs(vK.y - .115));
      float damage = wear + .14 * edge + .21 * (chip.b - .5) + .08 * own + .17 * (fleck.r - .5);
      float intact = 0.;
      if (paintKind > .5) {
        bool odd = mod(id, 2.) > .5;
        vec3 a = paintKind < 1.5 ? vec3(.62) : paintKind < 2.5 ? vec3(.62, .4, .04) : paintKind < 3.5 ? vec3(.62) : vec3(.62, .4, .04);
        vec3 b = paintKind < 2.5 ? vec3(.022) : paintKind < 3.5 ? vec3(.42, .03, .025) : a;
        float feather = .028 + .15 * smoothstep(.001, .012, w);
        intact = 1. - smoothstep(.79 - feather, .79 + feather, damage);
        g = mix(g, (odd ? a : b) * (.78 + .34 * own + .23 * (fleck.b - .5)), intact);
        rough = mix(rough, .58, intact);
      }
      g *= 1. + (.74 - .35 * intact) * (chip.b - .5);
      float joint = abs(fract(at + .5) - .5) * len - .004 * (fleck.a - .5);
      float groove = (1. - smoothstep(.002, .008 + w * .5, joint)) * min(1., .016 / w);
      g *= 1. - .76 * groove;
      // Splashes and dust gather where the stone meets the gutter; feet and tyres polish and darken the edge.
      g *= mix(1., .52, smoothstep(.045, .125, vDeep) * (.7 + .3 * wear)) * (.9 + .2 * wear);
      float damp = uWetness * (.45 + .55 * smoothstep(.02, .11, vDeep));
      float foot = smoothstep(.081, .119, vDeep + (fleck.g - .5) * .075);
      g *= mix(vec3(1.), vec3(.38, .44, .23), foot * (.52 + .42 * wear));
      vec4 stone = surfBump(kp, kl);
      rough = mix(rough, .21 + .15 * stone.w + .09 * (1. - intact), damp);
      diffuseColor.rgb = g * (1. - .38 * damp);`).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = rough;`).replace(`#include <normal_fragment_maps>`,`
      vec2 edgeSlope = vec2(sign(.5 - fract(at)) * groove * .55, 0.);
      vec2 tooth = (chip.rg - .5) * (.62 - .33 * intact);
      normal = surfBend(normal, -vViewPosition, vK, stone.xy * .66 + edgeSlope + tooth);`).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>
reflectedLight.directDiffuse += lampLight(vGw, normalize((vec4(normal, 0.) * viewMatrix).xyz)) * BRDF_Lambert(material.diffuseColor);`).replace(`#include <aomap_fragment>`,`#include <aomap_fragment>
reflectedLight.indirectDiffuse *= .74;`)});const ut=new y.MeshBasicMaterial({colorWrite:!1,depthWrite:!1,depthTest:!1,side:y.DoubleSide});Object.assign(ut,{stencilWrite:!0,stencilRef:1,stencilFunc:y.AlwaysStencilFunc,stencilZPass:y.ReplaceStencilOp}),new y.MeshStandardMaterial({vertexColors:!0,roughness:.75});const dt=[`cap`,`beanie`,`kufi`,`songkok`,`turban`,`sunhat`,`nonla`,`ghutra`,`agal`,`glasses`,`shades`,`phones`,`pack`,`tote`,`paper`,`brief`,`sling`,`cup`,`studs`],Q=[`cap`,`beanie`,`kufi`,`songkok`,`turban`,`sunhat`,`nonla`,`ghutra`],$=(e,t,n)=>Math.min(n,Math.max(t,e));function en(e,t){let n=dt.indexOf(e),[r,i,a,o]=t.face,s=t.head,c=t.torso,l=t.joints,u=(e,t,r,i,a,o,s,c=!1)=>({kind:n,bone:(e=>D.indexOf(e))(e),m:Float64Array.of(t,0,0,a,0,r,0,o,0,0,i,s),hang:c});if(e===`phones`){let e=t.ear?.[0]??o-.022,n=(i-e+.003)/1.69;return u(`head`,$((t.ear?.[4]??B(s,o,1)+.008)-.005,.068,.093),n,.105,0,e+.42*n,(t.ear?.[1]??0)-.005)}if(Q.includes(e)||e===`agal`){let e=a+.022,t=B(s,e,2),n=B(s,e,5);return u(`head`,B(s,e,1)+.002,i-e,(n-t)/2+.003,0,e,(t+n)/2)}switch(e){case`glasses`:case`shades`:{let e=B(s,o-.004,3)-.007,n=$(Math.max(r/.0325,((t.ear?.[4]??.085)-.007)/.078),.94,1.11),i=$((t.ear?.[1]??e+.119)-e,.093,.153);return u(`head`,n,r/.0325,i/.119,0,o+.001,e)}case`studs`:{let e=t.ear??[o-.01,0,.03,.02,.09],n=e[0]-e[2]*.84;return u(`head`,B(s,n,1)+.009,1,1,0,n,e[1]-.008)}case`pack`:{let e=l.pit[1]-.035;return u(`chest`,.95,.95,.95,0,e,Math.max(B(c,e,4),B(c,e+.15,4))+.082)}case`sling`:{let e=l.hipR[1]-.02;return u(`pelvis`,1,1,1,B(c,e,2)+.035,e,.03)}case`cup`:return u(`gripR`,1,1,1,.004,-.047,-.078);default:return u(`gripL`,1,1,1,0,-.03,-.085,!0)}}new y.Matrix4,new y.Color(1,1,1);export{D as BONES,Q as HATS,dt as PROPS,et as Rig,en as fit};