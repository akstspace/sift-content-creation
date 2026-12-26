import { TAU, rect, round, column, steps, rng, halfDome } from './build.mjs'
import { chalk, silver, iron, brass, sky, ink, shade, ivory, limestone, sides, mix, series, row, polar, disk, walls, plinth, light, pierced, gallery, ribs, antenna } from './architecture.mjs'

const stone = ['concrete',0xd1cdc3]

// Deco façades use continuous masonry piers, dark fluted spandrels, and paired window strips.
function setback(b, y, w, d, h, n, s, paired = false) {
  b.box(ink,0,y,0,w,h,d)
  walls(b,w,d,l=>{
    const bays=Math.round(l/(paired?4.6:3.64)), p=l/bays
    row(bays+1,p,(x,i)=>{
      b.box(s,x,y,-0.09,p*(i%3?0.34:0.43),h,0.86)
      if(paired && i<bays) b.box(s,x+p/2,y,-0.1,0.33,h,0.35)
    })
    for(let i=0;i<n;i++) b.box(paired?s:iron,0,y+h*i/n,-0.14,l,h/n*(paired?0.39:0.23),0.41)
    b.pair(l/2-1.6,()=>b.box(s,0,y,-0.48,1.37,h,0.95))
  })
  b.box(s,0,y+h-0.8,0,w+1.6,0.8,d+1.6)
}
function empire(b) {
  const s=['ashlar',0xe8dbc4]
  b.blocks([0,0,124,59]); plinth(b,limestone,0,124,59,1)
  for(const args of [[1,121,56,19,5],[20,104,54,24,6],[44,85,51,24,6],[68,63,48,20,5],[88,54,40,157,40],[245,49,35,39,10],[284,41,31,20,5],[304,34,26,15,4],[319,25,22,10,3]]) setback(b,...args,s)
  b.ring(2,()=>{
    b.box(s,0,0,-28.3,17,19,2); row(3,4,x=>b.box(ink,x,0,-29.4,3.2,12,0.36)); b.box(brass,0,7,-30,14,0.66,3.4)
    for(const k of sides) b.box(s,k*14,68,-20,1.46,214,3.3)
  })
  b.taper(silver,0,329,0,23,20,15,14,10); gallery(b,339,7,30,4,silver,ink,12,1.13)
  b.ring(4,()=>b.beam(silver,[0,330,-10],[0,365,-5],1.7)); disk(b,iron,369,5.3,3.1); gallery(b,372,5.3,7,4.2,silver)
  b.post(silver,0,379,0,4.3,2,6); antenna(b,385,58.2,2.4,9,iron,silver)
}
function chrysler(b) {
  const s=['brick',0xeee2cb], nickel=['metal',0xe1e6e9]
  b.blocks([0,0,58,62]); setback(b,0,56,60,55,14,s,true); setback(b,55,50,53,33,8,s,true)
  setback(b,88,41,43,87,23,s,true); setback(b,175,38,38,22,6,s,true); setback(b,197,31,31,32,8,s,true)
  walls(b,56,60,l=>{ row(5,5,x=>light(b,x,0.3,3.4,10,s,rect,ink,1)); b.box(iron,0,11,-0.53,l,1.28,1.2) })
  b.ring(4,()=>{
    for(const [x,y,z] of [[17.7,195,-18],[21,87,-23]]) {
      b.beam(nickel,[x-4,y,z+4],[x+5,y+0.9,z-5],2.65,2.65,8)
      b.beam(nickel,[x+4.4,y+1,z-4.4],[x+6.6,y-0.38,z-6.6],1.45)
    }
  })
  // Nested sunburst arches with individual triangular panes.
  for(let k=0;k<7;k++) {
    const r=15.6-k*1.93, y=221+k*8.15
    b.ring(4,()=>{
      const arc=series(25,i=>[r*Math.cos(i*Math.PI/24),y+r*Math.sin(i*Math.PI/24)])
      b.slab(nickel,[[-r,y-8],[r,y-8],...arc],1.6,-r+0.1)
      b.bar(silver,arc.map(([x,h])=>[x,h,-r-0.84]),0.34,6)
      for(let j=0;j<7;j++) {
        const p=(a,t)=>[r*t*Math.cos(a*Math.PI/7),y+r*t*Math.sin(a*Math.PI/7)]
        b.slab(ink,[p(j+0.09,0.93),p(j+0.91,0.93),p(j+0.5,0.56)],0.12,-r-0.76)
      }
    })
    b.taper(nickel,0,y-1,0,r*2,r*2,2*r-4,2*r-4,10)
  }
  b.post(nickel,0,275,0,2.8,0.26,44,12)
}
function cn(b) {
  const warm=['concrete',0xd1c2a8]
  b.blocks([0,0,16]); b.post(warm,0,0,0,16,6.7,346,18)
  b.ring(3,i=>{
    const path=t=>[0,342*t,-mix(31,8.5,1-(1-t)**1.64)]
    for(const side of sides) b.skin(warm,1,18,(u,v)=>[side*mix(mix(4.65,1.5,v),mix(12,5,v),u),v*342,mix(path(v)[2],-3,u)],{both:true})
    b.skin(warm,1,18,(u,v)=>[(u-0.5)*mix(9.3,3,v),v*342,path(v)[2]],{both:true})
    b.bar(ink,series(18,k=>path(k/17)),1.28,6)
    const [x,,z]=polar(TAU*i/3,20,0); b.blocks([x,z,16,23,i*120])
  })
  b.post(stone,0,325,0,10,20,13,40); gallery(b,338,20,9,22,iron,ink,48,0.53)
  for(const [y,r,h] of [[336,20,3],[346,22,3],[354,22,3],[360,19,2]]) disk(b,chalk,y,r,h,48)
  gallery(b,349,21,5,21,iron,sky,48); b.post(silver,0,357,0,21,10,8,48); b.post(stone,0,365,0,8.2,6,78,32)
  gallery(b,443,8.6,5,8.6,chalk); b.post(chalk,0,448,0,9.3,3,7); antenna(b,455,98.33,3.4,9)
}
function needle(b) {
  b.blocks([0,0,6]); gallery(b,0,4.7,153,4.2,iron,ink,12,0.56)
  b.ring(3,i=>{
    const r=t=>4.8+42*(t-0.59)**2
    const p=(s,t)=>[s*(r(t)*0.35+0.4),t*155,-r(t)]
    for(const s of sides) b.bar(chalk,series(25,k=>p(s,k/24)),1.28,8)
    for(const j of [0.09,0.17,0.26,0.33,0.41,0.5,0.58,0.71,0.83]) b.beam(chalk,p(-1,j),p(1,j),1.3)
    for(const s of sides) { const a=TAU*i/3, [x,,z]=p(s,0); b.blocks([x*Math.cos(a)-z*Math.sin(a),z*Math.cos(a)+x*Math.sin(a),1.38]) }
  })
  gallery(b,28,12,5,13,chalk,sky); disk(b,silver,33,16,1.4)
  b.turned(chalk,0,0,0,[[4,145],[12,149],[19,150],[20,151],[17,152],[16,154],[22,157],[25,158],[16,159]],48)
  gallery(b,152,17,6,19,iron,ink,48,0.32); gallery(b,159,18,4,19,chalk,sky,48)
  b.post(chalk,0,163,0,21,8,4,48); b.post(silver,0,167,0,8.5,6.5,4); disk(b,chalk,171,8,1.2)
  b.ring(28,()=>b.beam(chalk,[0,149,-11],[0,158,-24.5],0.42)); antenna(b,172,12.4,0.79,4,iron,silver)
}
function obelisk(b,dc) {
  const [w,W,h,H]=dc?[16.8,10.48,152.4,169.294]:[6.8,3.45,60.9,67.5], s=dc?['blocks',0xe8e2d5]:['concrete',0xf3eddf]
  const change=dc?46:1.55, a=mix(w,W,change/h)
  b.taper(dc?['blocks',0xd9cdb7]:['granite',0x998e7c],0,0,0,w,w,a,a,change)
  b.taper(s,0,change,0,a,a,W,W,h-change); b.taper(dc?s:chalk,0,h,0,W,W,0.1,0.1,H-h)
  b.blocks([0,0,w,w]); b.ring(4,i=>{
    if(dc) b.pair(2.07,()=>b.box(ink,0,h-2.6,-W/2-0.07,0.96,1.54,0.24))
    else b.box(ink,0,h-0.47,-W/2-0.04,0.55,0.45,0.15)
    if(!i) b.at(0,0,-w/2+0.04,0,()=>light(b,0,0.13,dc?2.36:1.36,dc?4.2:2.61,limestone,rect,shade,1))
    if(!dc) {
      // Narrow joints in the rendered concrete, with the original dedication panel left unlettered.
      for (let j=1;j<=16;j++) {
        const y=change+(h-change)*j/17, width=mix(w,W,y/h)
        b.box(['plain',0xcfcac2],0,y,-width/2,width,0.034,0.032)
      }
      if(i) {
        const z=-(w-0.27)/2
        b.tilt(0,3.8,z,[Math.atan((w-W)/(2*h))*360/TAU,0,0],()=>b.box(['concrete',0xe2ddd1],0,0,0,3.4,4.85,0.19))
      }
    }
  })
  if(dc) b.ring(50,i=>{
    b.post(silver,0,0,-38.5,0.097,0.068,7,6)
    b.skin(['plain',0xb64644],4,1,(u,v)=>[2.26*u,5.64+1.25*v,-38.5+0.18*Math.sin(TAU*u)],{both:true})
    for(let j=0;j<5;j++) b.box(chalk,1.12,5.72+j*0.24,-38.5,2.27,0.12,0.38)
    b.box(['plain',0x354582],0.46,6.25,-38.5,0.93,0.65,0.42)
    const [x,,z]=polar(i*TAU/50,38.5,0); b.blocks([x,z,0.15])
  })
}
function lincoln(b) {
  const s=['marble',0xf2eee6]
  b.blocks([0,0,61,40],[0,-31,30,22]); plinth(b,limestone,0,61,40,3.56,6,0.43); plinth(b,s,3.56,56,35,1.45,5,0.25)
  steps(b,ivory,0,0,-43,26,29,0.172,0.91); b.pair(14,()=>b.beam(ivory,[0,0.72,-43],[0,5.5,-17],1.61))
  b.box(ivory,0,5,2,43,13.4,22); b.box(shade,0,5,-9.15,15,13,0.5)
  walls(b,50,28.5,(l,i)=>row(i%2?6:12,l/(i%2?7:11),x=>column(b,s,x,5,-0.14,1.15,13.4,{order:'doric',flutes:20})))
  b.box(s,0,18.4,0,54,3.9,32); b.box(ivory,0,22.3,0,55,0.83,33); b.box(s,0,23.13,0,45,5.6,24)
  b.taper(ivory,0,28.73,0,46,25,12,10,1.3)
  walls(b,54,32,l=>row(Math.round(l/2.1),2.1,x=>b.box(ivory,x,20.2,-0.12,0.42,1.71,0.37)))
  walls(b,45,24,l=>row(Math.floor(l/3.5),3.5,x=>b.ball(['carved',0xe4ddca],x,26.8,0,0.81,10)))
}
export const north = { 'empire-state-building':empire, 'chrysler-building':chrysler, 'cn-tower':cn, 'space-needle':needle, 'washington-monument':b=>obelisk(b,true), 'lincoln-memorial':lincoln }

function revolution(b) {
  const s=['blocks',0xd2c3ad], bronze=['smooth',0xbc7149], basalt=['granite',0x554f50]
  b.corners(14.5,14.5,(i,j)=>{
    b.box(basalt,0,0,0,10.5,4.5,10.5); b.box(s,0,4.5,0,9.5,29,9.5); b.blocks([14.5*i,14.5*j,10.5,10.5])
    b.taper(s,0,33.5,0,10,10,4,4,6); b.ball(['carved',0xada18d],0,39.5,0,2.5,12,1.3)
  })
  b.ring(4,()=>{
    pierced(b,s,33,35,7.5,[[0,19.5,27]],-14.5)
    b.bar(limestone,round(20.3,27.5).slice(1).map(([x,y])=>[x,y,-18.3]),0.49)
    b.pair(12,()=>b.box(ivory,0,4.5,-18.3,0.68,29,0.79))
  })
  gallery(b,0,2,36,2,iron,sky,8,0.25); b.blocks([0,0,2]); disk(b,s,34,18,3)
  gallery(b,37,14.5,9,14.5,s,shade,28,1.11); disk(b,s,46,15.2,2)
  b.turned(bronze,0,48,0,halfDome(15.1,14),48); ribs(b,basalt,16,15.1,48,14,0.19)
  for(let i=1;i<=5;i++) disk(b,basalt,48+14*Math.sin(i*0.24),15.1*Math.cos(i*0.24)+0.15,0.15,48)
  gallery(b,61,3.8,3,3.8,bronze,ink,16); disk(b,bronze,64,3.5,1.8)
}
function brasilia(b) {
  const r=t=>10+46*(t-0.72)**2, blue=['glass',0x417997]
  b.blocks([0,0,34]); disk(b,stone,0,35,0.51,64)
  b.skin(blue,64,25,(u,v)=>polar(-TAU*u,r(v*0.84),v*30.24),{both:true})
  b.ring(16,()=>{
    const p=(t,s,k)=>[s*(0.39+0.85*(1-t)),0.5+t*35.5,-r(t)-k*(0.65+3.1*Math.sin(t*Math.PI))]
    for (const s of sides) {
      b.skin(chalk,1,24,(u,v)=>p(v,s,u),{both:true}); b.skin(chalk,1,24,(u,v)=>p(v,2*u-1,(1+s)/2),{both:true})
    }
    for(let j=1;j<=3;j++) b.bar(silver,series(21,i=>polar(j*TAU/64,r(0.042*i),30.24*i/20)),0.093,5)
  })
  for(let i=1;i<=13;i++) {const y=30.24*i/13; b.bar(iron,series(65,j=>polar(j*TAU/64,r(y/36),y)),0.078,5)}
  disk(b,iron,29.8,11,0.56); disk(b,brass,30,0.26,12); b.box(brass,0,38.5,0,8,0.43,0.43)
}
function santiago(b) {
  const glass=['glass',0x48789a], dark=['glass',0x234161], cap=t=>27-4*t-6*t**5
  b.blocks([0,0,54,54]); b.taper(dark,0,0,0,47,47,29,29,282)
  b.ring(4,()=>{
    const panel=(u,t)=>[(2*u-1)*cap(t)*0.81,300*t,-cap(t)+1.4*(2*u-1)**2]
    b.skin(glass,10,24,panel,{both:true})
    for(let i=0;i<=68;i++) b.bar(i%10?iron:silver,series(6,j=>panel(j/5,i/68)),i%10?0.27:0.49,5)
    for(let i=0;i<=14;i++) b.bar(i%14?iron:silver,series(15,j=>panel(i/14,j/14)),i%14?0.19:0.45,5)
    b.skin(dark,1,24,(u,v)=>[mix(0.81*cap(v),cap(v)-1.4,u),300*v,-mix(cap(v)-1.4,0.81*cap(v),u)],{both:true})
  })
  b.box(iron,0,298.6,0,32.4,0.52,32.4)
}
function huaca(b) {
  const clay=['sandstone',0xb98c61], adobe=['brick',0xd6ac7d], earth=['pyramid',0xb48c62], rand=rng(332)
  b.blocks([0,14,103,214],[0,-107,80,40])
  // Seven stepped terraces shift south with height. Rows of vertical adobe bricks on the exposed faces.
  for(let k=0;k<7;k++) {
    const w=103-9*k,d=211-24*k,z=14+6*k,y=k*3.1
    b.at(0,y,z,0,()=>{
      b.taper(earth,0,0,0,w,d,w-2,d-2,3.1)
      walls(b,w,d,l=>{
        const n=Math.floor(l/3.2), p=l/n
        row(n,p,x=>{
          const h=2+rand()*1.4
          b.taper(rand()>0.45?adobe:clay,x,0,0,p,2.2,p*0.96,1.22,h)
          if(k<3) row(5,p/5,a=>b.box(rand()>0.5?earth:clay,x+a,0,-1.03,0.44,h*(0.44+rand()*0.33),0.33))
        })
      })
      b.pair(0.29*w,()=>b.beam(clay,[0,0.54,-d/2-8],[0,3,-d/2+6],5,1))
      // Eroded shoulders and low courses of loose brick mark the setback
      // between terraces. Their positions stay fixed in the site survey.
      const rubble=rng(796+k)
      for (let i=0;i<36;i++) {
        const x=(rubble()-.5)*(w-9), at=-d/2+3+rubble()*8
        b.at(x,3.05,at,rubble()*32-16,()=>b.taper(rubble()<.4?clay:adobe,0,0,0,3.8,2.4,2.6,1.3,.25+rubble()*1.25))
      }
    })
  }
  // The six parallel walls enclose excavated rooms. Tie them to one another
  // with broken cross walls and a stepped earthen court at the approach.
  b.taper(earth,0,0,-108.8,80,40,77,38,.68)
  row(6,13,x=>{
    b.box(adobe,x,0,-110,1.5,1.4+rand()*2.2,36)
    b.box(clay,x,0,-110+rand()*21,14,1.3+rand(),1.42)
  })
  row(5,13,(x,i)=>{
    for (const z of [-126,-115,-105,-96]) {
      const gap=(i%2 ? 1 : -1)*(1+rand()*2.7)
      for (const [left,right] of [[-6.5,gap-1],[gap+1,6.5]])
        b.taper(rand()<.5?adobe:clay,x+(left+right)/2,.62,z+rand(),right-left,1.65,right-left-.24,1,1+rand()*1.55)
    }
  })
  for(let i=0;i<32;i++) {const x=(rand()-0.5)*36,z=27+rand()*44; b.box(rand()>0.5?earth:adobe,x,21.7,z,4+rand()*4,rand()*1.27+0.3,4)}
}
function tikal(b) {
  const wall=['maya',0x958977], stone=['blocks',0xb0a696], worn=['rock',0x8e8477]
  b.blocks([0,2,42,38],[0,-22,13,12])
  for(let k=0;k<9;k++) {
    const y=k*3.65,w=42-3*k,d=38-k*2.85
    b.taper(wall,0,y,2,w,d,w-1.64,d-1.68,3.3); b.box(stone,0,y+3.3,2,w-1,0.35,d-1)
    b.corners(w/2-2,d/2-2,()=>b.taper(worn,0,y,2,4.4,4.4,3.1,3.1,3.32))
  }
  steps(b,stone,0,0,-28,9.4,86,32.85/86,24/86)
  b.pair(5.04,()=>b.beam(wall,[0,0.6,-28],[0,33.35,-4],0.89,1.2))
  b.box(stone,0,32.85,2,14,5.6,10.6); b.box(shade,0,32.85,-3.36,2.42,4.39,0.31)
  b.box(wall,0,38.45,2,15,0.8,11.3)
  for(let i=0;i<4;i++) {
    b.taper(worn,0,39.25+i*1.95,3.7,14-i*1.8,6-i*0.67,13-i*1.8,5.4-i*0.67,1.95)
    row(5,1.44,x=>b.box(wall,x,39.25+i*1.95,0.71+i*0.32,1,1.7,0.86))
  }
}
export const latin = { 'buenos-aires-obelisk':b=>obelisk(b,false), 'monument-to-the-revolution':revolution, 'brasilia-cathedral':brasilia, 'gran-torre-santiago':santiago, 'huaca-pucllana':huaca, 'tikal-temple-i':tikal }
