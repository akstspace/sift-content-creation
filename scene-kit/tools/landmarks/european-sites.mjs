import { TAU, rect, round, pointed, move, halfDome, column, steps, finial } from './build.mjs'
import { chalk, silver, iron, brass, sky, ink, shade, ivory, limestone, sides, mix, series, row, polar, disk, walls, plinth, light, pierced, windows, gallery, ribs, antenna } from './architecture.mjs'

const slate = ['slate', 0x515868], lead = ['metal', 0x737a80], terra = ['tiles', 0xb95732], copper = ['patina', 0x488b75], brick = ['brick', 0x9e503d], carving = ['tracery', 0xd7c8ac], bronze = ['metal', 0x59432b]

function pediment(b, s, w, h, y, z, d = 2) {
  b.slab(s, [[-w/2,y],[0,y+h],[w/2,y]], d, z)
  for (const k of sides) b.beam(ivory, [k * w * 0.53, y, z], [0, y + h + 0.32, z], 0.62, d + 0.8)
  b.box(ivory, 0, y - 0.45, z, w + 1, 0.6, d + 0.7)
}
function cross(b, s, y, h) {
  b.box(s, 0, y, 0, h * 0.1, h, h * 0.1); b.box(s, 0, y + h * 0.56, 0, h * 0.62, h * 0.1, h * 0.1)
}
function rose(b, x, y, r, s = ivory) {
  b.tilt(x, y, 0, [90,0,0], () => {
    disk(b, s, -0.5, 1.16*r, 0.6, 40); disk(b, ['rose', 0x716078], -0.62, r, 0.21, 40)
    b.ring(16, () => b.box(s, 0, -0.74, -r * 0.52, r * 0.047, 0.26, r * 0.98))
    for (const a of [0.26,0.66,1]) b.bar(s, series(33, i => polar(i * TAU / 32, a * r, -0.71)), r * 0.038, 5)
  })
}
function portal(b, x, w, h, s = ivory, arch = pointed) {
  b.at(x, 0, 0, 0, () => {
    for (let i = 3; i >= 0; i--) {
      const a = w * (1 + 0.16 * i), p = h + i * w * 0.14
      b.bar(i % 2 ? carving : s, arch(a,p).slice(1).map(([v,y]) => [v,y,-0.4 - i * 0.34]), w * 0.065, 6)
    }
    b.slab(['wood',0x34261f], arch(w,h), 0.62, -0.2); b.box(s, 0, 0, -0.6, 0.28, h * 0.61, 0.5)
  })
}
function pinnacle(b, x, y, z, h, r, s = ivory) {
  b.post(s, x, y, z, r, r*0.78, h*0.36, 8); b.post(s, x, y+h*0.36, z, r*1.1, 0.08, h*0.64, 8)
  b.post(s, x, y+h*0.3, z, r*1.23, r*1.23, h*0.05, 8)
}
function notreDame(b) {
  b.blocks([0,-11,42,106],[0,41,21],[0,8,49,13])
  b.box(limestone,0,0,-10,40,17,100); b.box(ivory,0,17,-10,19,18,100)
  b.taper(slate,0,35,-10,21,101,0.8,98,11)
  b.at(0,0,41,0,() => {
    disk(b,limestone,0,21,17); disk(b,ivory,17,10,18); b.post(slate,0,35,0,10.6,0.35,11)
    for (let i=0;i<9;i++) b.at(0,0,0,100+i*20,() => b.at(0,0,-20.9,0,() => { light(b,0,4,5,11,ivory,pointed,ink,2); b.beam(ivory,[0,16,0],[0,31,11],1.2) }))
  })
  b.box(ivory,0,0,8,49,35,13); b.taper(slate,0,35,8,50,16,48,1,11)
  for (const k of sides) {
    b.at(k*24.5,0,8,k*90,() => { rose(b,0,24,5.9); portal(b,0,6,12); pediment(b,carving,13,9,35,0) })
    for (const z of [-38,-30,-22,-14,-6,20,28,36]) b.at(k*20,0,z,90*k,() => {
      light(b,0,3,4.8,12,ivory,pointed,ink,2); b.at(0,18,10.5,0,() => light(b,0,0,4.7,14,ivory,pointed,ink,2))
      b.taper(limestone,3.8,0,-0.6,2.4,5.2,1.66,3,21); pinnacle(b,3.8,21,-0.6,6,1.1)
      b.bar(ivory,[[3.8,17,-1],[3.8,24,2],[3.8,29,6],[3.8,31,11]],0.82,6)
    })
  }
  b.at(0,0,-56,0,() => {
    b.box(ivory,0,0,0,43,45,16)
    b.at(0,0,-8,0,() => {
      for (const x of [-14,0,14]) portal(b,x,x?6.6:8,x?12:13.6)
      for (const y of [16.8,21.5,34.8,44.5]) b.box(carving,0,y,0,44,0.92,2.3)
      rose(b,0,28.3,5.3); row(28,1.48,x => { b.box(shade,x,17.9,-0.1,1.13,3.35,0.26); pinnacle(b,x,17.9,-0.34,3.4,0.51,carving) })
      row(21,2,x => light(b,x,36.3,1.52,7.6,carving,pointed,shade)); b.pair(14,() => b.pair(2,() => light(b,0,23,3.2,10.4,carving,pointed,ink,1)))
      for (const x of [-20.5,-7.2,7.2,20.5]) b.box(ivory,x,0,-0.8,1.9,45,2.3)
    })
    b.pair(14,() => {
      b.box(ivory,0,45,0,14,23,15); walls(b,14,15,() => b.pair(2.62,() => light(b,0,46,4.08,19.5,carving,pointed,shade)))
      b.box(carving,0,67,0,15,1.55,16); b.corners(6.6,7.1,() => pinnacle(b,0,44,0,27,1.1))
    })
  })
  b.at(0,43,8,0,() => { gallery(b,0,3.7,12,3,lead,shade,8); b.post(lead,0,12,0,3.6,0.12,35,8); b.ring(8,() => pinnacle(b,0,4,-3.15,15,0.59,lead)); cross(b,brass,47,6) })
}
function louvre(b) {
  const steel = ['metal',0x36434a], pane = ['glass',0x7197ac]
  b.blocks([0,0,35.5,35.5]); b.box(steel,0,0,0,35.7,0.3,35.7)
  b.ring(4, () => {
    const p = (a,c) => [17.71*(a-c),21.64*(1-a-c),-17.71*(a+c)]
    for (let i=0;i<18;i++) {
      const a=i/18
      for (const [v,w] of [[p(a,0),p(a,1-a)],[p(0,a),p(1-a,a)]]) b.beam(steel,v,w,i?0.12:0.23)
    }
    b.skin(pane,1,1,(u,v)=>p(u*v,(1-u)*v),{both:true})
    for (let i=1;i<9;i++) b.beam(silver,p(i/9,0),p(0,i/9),0.05)
  })
  b.box(ink,0,0,-17.4,6,2.6,1); row(4,1.9,x=>b.box(silver,x,0,-17.93,0.16,2.6,0.24))
}
function atomium(b) {
  const chrome = ['metal',0xd3dde1], pts = [[0,52,0],[0,10.5,0],[0,93.5,0]]
  for (let i=0;i<6;i++) pts.push(polar(TAU*i/6,39.1,i%2?65.83:38.17))
  for (let k=0;k<pts.length;k++) {
    const v=pts[k]; b.at(...v,0,() => {
      b.ball(chrome,0,0,0,9,32); gallery(b,-1,9.01,2,9.01,chrome,ink,32,0.22)
      b.ring(12,() => b.bar(silver,series(13,i=>[0,9*Math.sin((i-6)*0.25),-9*Math.cos((i-6)*0.25)]),0.07,5))
    })
    for(let i=0;i<k;i++) if (!i || Math.hypot(...v.map((a,j)=>a-pts[i][j]))<49) b.beam(silver,v,pts[i],3.3,3.3,14)
  }
  gallery(b,0,10,5,10,chalk); b.blocks([0,0,10]); b.ring(3,i=>{
    for(const k of sides) b.beam(chalk,[k*4,0,-49],[k*2,36,-39],1.6)
    for(let j=0;j<5;j++) b.box(chalk,0,1+j*6,-49+j*1.7,8-j*0.6,0.66,2)
    const [x,,z]=polar(TAU*i/3,49,0); b.blocks([x,z,5])
  })
}
function pauls(b) {
  const s=['ashlar',0xd9d3c7]
  b.blocks([0,0,40,153],[0,9,75,35],[0,-60,54,30])
  windows(b,0,0,0,40,31,148,8,2,s,ivory,round); windows(b,0,0,9,75,32,35,8,2,s,ivory,round)
  b.taper(lead,0,31,0,39,149,10,129,5); b.taper(lead,0,32,9,75,34,69,3,5)
  b.at(0,0,9,0,()=>{
    disk(b,s,31,23,7); disk(b,ivory,37,24,2); disk(b,limestone,39,18,15)
    b.ring(32,()=>column(b,ivory,0,39,-21.5,0.97,15,{order:'corinthian',seg:10}))
    disk(b,s,54,23,3); disk(b,ivory,57,20,2); gallery(b,59,17.5,7,17.5,s,ink,32,1.78)
    b.turned(lead,0,66,0,halfDome(18,23),48); ribs(b,silver,24,18.1,66,23,0.23)
    disk(b,ivory,88,5.5,2); gallery(b,90,3.6,8,3.6,s,shade,12,0.72); b.turned(lead,0,98,0,halfDome(4.1,4)); b.ball(brass,0,102,0,1.3); cross(b,brass,103,7)
  })
  b.at(0,0,-69,0,()=>{
    steps(b,ivory,0,0,-13,36,14,0.205,0.68)
    for (let i=0;i<2;i++) { row(i?8:12,i?3.7:2.68,x=>column(b,s,x,2.85+i*14,-8,0.97,12.3,{order:'corinthian'})); b.box(ivory,0,15.1+i*14,-5,34,1.8,10) }
    pediment(b,carving,32,7,31,-6,6)
    b.pair(21,()=>{
      windows(b,0,0,0,12,35,13,6,2,s,ivory,round); b.box(s,0,35,0,10,8,10)
      walls(b,10,10,()=>rose(b,0,39,2.57)); gallery(b,43,4.8,9,4.3,s,shade,12,0.77)
      b.turned(lead,0,52,0,[[5,0],[4.4,1],[3,3],[2.5,5],[1,8],[0,9]],16); finial(b,brass,0,60.5,0,3.5)
    })
  })
}
function shard(b) {
  const tips=[309.6,294,296,285,306,300,292,303], panes=[['glass',0x52859d],['glass',0x719fb8],['glass',0x8caebc]]
  b.blocks([0,0,32]); b.taper(ink,0,0,0,39,36,4,3,286)
  b.ring(8,i=>{
    const h=tips[i], n=Math.round(h/3.65), r=30+i%3
    const p=(u,v)=>[(u-0.42)*mix(29,4.8,v),v*h,mix(-r,-2.14,v)+(u-0.5)*2]
    b.skin(panes[i%3],1,1,(u,v)=>p(u,v*0.96),{both:true})
    for(let j=1;j<n;j++) b.beam(j%5?iron:silver,p(0,j/n),p(1,j/n),j%5?0.23:0.55)
    for(let j=0;j<=7;j++) b.beam(j%7?iron:silver,p(j/7,0),p(j/7,1),j%7?0.25:0.8)
  })
}
function eye(b) {
  const rim=(i,r,z)=>[Math.cos(i*TAU/64)*r,72+Math.sin(i*TAU/64)*r,z]
  b.blocks([0,14,61,39]); b.box(iron,0,0,14,61,2.4,39); b.box(chalk,0,2.4,0,41,1.56,9)
  for (const k of sides) {
    b.beam(chalk,[k*27,1,26],[0,72,8],3.1,3.1,12); b.beam(iron,[k*28,0,33],[0,72,10],0.4)
  }
  b.beam(silver,[0,72,-5],[0,72,12],5,5,20); b.ball(chalk,0,72,-5,2.6)
  for(let i=0;i<64;i++) {
    for(const k of sides) {
      b.beam(chalk,rim(i,59,k*2),rim(i+1,59,k*2),0.49)
      for(const j of [0,1]) b.beam(chalk,rim(i+j,59,k*2),rim(i+0.5,54.7,0),0.35)
      b.beam(iron,[0,72,3*k],rim(i,59,k*2),0.095)
    }
    b.beam(chalk,rim(i,54.7,0),rim(i+1,54.7,0),0.5)
    if(i%2===0) {
      b.beam(chalk,rim(i,59,-2),rim(i,59,2),0.84)
      b.beam(chalk,rim(i,59,0),rim(i,61,0),1.2,2.1)
      b.at(...rim(i,61.1,0),0,()=>{
        b.at(0,0,0,0,()=>b.ball(sky,0,0,0,2.1,16),[1.75,1,1.12]); b.box(ink,0,-1.7,0,4.9,0.47,3)
        b.pair(1.7,()=>b.bar(chalk,series(15,j=>[0,1.88*Math.sin(j*TAU/14),2.1*Math.cos(j*TAU/14)]),0.16))
      })
    }
  }
}
export const channel = { 'notre-dame':notreDame, 'louvre-pyramid':louvre, atomium, 'st-pauls-cathedral':pauls, 'the-shard':shard, 'london-eye':eye }

function alcala(b) {
  const stone = ['granite',0xb7afa2], bays = [[-17,3.8,7.3,rect],[-9,5.1,10.6],[0,5.4,11], [9,5.1,10.6],[17,3.8,7.3,rect]]
  pierced(b,stone,43.8,13.7,4.2,bays)
  for(const s of sides) {
    b.blocks([4.58*s,0,3.75,5.8],[13.31*s,0,3.55,5.8],[20.4*s,0,3,5.8])
    for (const x of [3.63,5.56,13.38,20.66]) for (const z of [-2.27,2.27]) {
      b.box(stone,x*s,0,z,1.52,1.8,1.63); column(b,ivory,x*s,1.8,z,0.65,10.4,{order:'corinthian'})
    }
  }
  b.ring(2,()=>{
    for (const [x,w,h] of bays) if (Math.abs(x)<15) {
      b.bar(ivory,round(w+0.6,h+0.32).slice(1).map(([v,y])=>[x+v,y,-2.14]),0.33); b.taper(carving,x,h,-2.29,0.63,0.5,1.16,0.5,1.23)
    }
    b.pair(17,()=>b.box(['figures',0xf3e7d4],0,8.5,-2.16,3.6,2.5,0.39))
  })
  b.box(ivory,0,12.5,0,45,1.1,6.6); b.box(stone,0,13.6,0,44,1.49,5.5); b.box(ivory,0,15,0,45,0.54,6)
  b.box(stone,0,15.54,0,14,3.3,5); pediment(b,carving,15,2.3,18.84,0,6)
  b.ring(2,()=>b.box(carving,0,16,-2.5,9,2,0.48)); b.pair(5.8,()=>b.box(ivory,0,15.5,0,1.2,3.4,5.5))
  for(const x of [-20,-15,15,20]) { b.ball(carving,x,16.3,0,1.06,9,1.32); finial(b,ivory,x,17,0,1.64) }
}
function belem(b) {
  const s=['travertine',0xe8dbc4]
  const plan=[[-15,-7],[-10,-16],[0,-21],[10,-16],[15,-7],[15,11],[9,17],[-9,17],[-15,11]]
  b.floor(limestone,plan.map(v=>v.map(t=>t*1.065)),0,2.2); b.floor(s,plan,2.2,5.1); b.floor(ivory,plan.map(v=>v.map(t=>t*1.03)),7.3,0.75)
  b.blocks([0,2,31,26],[0,-12,22,10],[0,-17,5],[0,14,19,10])
  function turret(x,y,z,r) {
    b.post(s,x,y,z,0.4*r,r,1.7,12); b.post(s,x,y+1.7,z,r,r,3.4,12)
    b.turned(s,x,y+5.1,z,halfDome(r*1.15,1.8),16,{lobes:8,depth:0.14}); finial(b,ivory,x,y+6.84,z,1.2)
  }
  plan.forEach(([x,z],i)=>{
    const [X,Z]=plan[(i+1)%plan.length], l=Math.hypot(X-x,Z-z)
    turret(x,4.8,z,1.25)
    b.at((x+X)/2,0,(z+Z)/2,Math.atan2(Z-z,X-x)*360/TAU,()=>{
      row(Math.floor(l/1.88),1.88,a=>b.box(s,a,8,0,1.25,1.37,0.8))
      row(Math.max(1,Math.floor(l/3.5)),3.5,a=>b.box(shade,a,3.4,-0.05,1,1.2,0.22))
    })
  })
  b.at(0,0,10,0,()=>{
    b.box(s,0,8,0,13,20,13); b.box(ivory,0,22.3,0,14.4,0.85,14.4)
    walls(b,13,13,()=>{
      light(b,0,10,1.7,3,s); b.pair(1.05,()=>light(b,0,15,1.62,3.2,ivory,round,shade,1))
      b.box(carving,0,14.1,-0.48,5,0.9,1.27); light(b,0,24,1.6,2.6,ivory)
      row(8,1.69,x=>{b.box(carving,x,21.5,-0.36,0.72,1.3,1.07); b.box(s,x,28,0,1.05,1.3,0.86)})
    })
    b.corners(6.5,6.5,()=>{turret(0,17,0,1.11); pinnacle(b,0,27,0,3.75,0.74)})
  })
}
function sagrada(b) {
  const honey=['carved',0xc69b6b], sand=['sandstone',0xd6bb8d], stone=['carved',0xa98768]
  b.blocks([0,0,92,44],[0,0,55,80]); windows(b,0,0,0,91,36,43,7,2,sand,ivory,pointed)
  windows(b,0,0,0,55,32,78,7,2,honey,sand,pointed)
  b.taper(copper,0,36,0,91,43,80,2,18)
  function spindle(x,z,h,r,s,principal=false) {
    b.at(x,0,z,0,()=>{
      const top=h-11, radius=t=>r*(1-0.8*t**2), at=t=>mix(27,top,t)
      b.turned(stone,0,0,0,series(17,i=>[radius(i/16)*0.84,at(i/16)]),20)
      b.ring(principal?14:10,()=>{
        b.bar(s,series(12,i=>[0,at(i/11),-radius(i/11)]),r*0.107,6)
      })
      for(let j=0;j<17;j++) {const t=j/17; disk(b,s,at(t),radius(t)*1.03,j<3?2.45:1.13,16)}
      b.turned(ivory,0,top-5,0,[[r*0.32,0],[r*0.42,3],[r*0.25,6],[r*0.18,10]],10)
      b.ball(principal?brass:copper,0,top+5.2,0,r*0.32,10); cross(b,principal?ivory:brass,top+5.4,5.6)
    })
  }
  for(const k of sides) {
    for(const x of [-20,-7,7,20]) spindle(x,32*k,Math.abs(x)>10?99:111,6.65,k<0?honey:sand)
    for(const z of [-16,-5.5,5.5,16]) spindle(39*k,z,Math.abs(z)>10?98:109,5.3,sand)
    b.at(0,0,39*k,k<0?0:180,()=>{
      for(const x of [-14,0,14]) {
        const h=x?27:38
        b.at(x,0,0,0,()=>pediment(b,stone,17,h-5,17,-0.6,3)); b.at(0,0,-2.1,0,()=>portal(b,x,8,21,sand))
        for(const j of sides) b.beam(honey,[x+j*7.9,0,-3],[x,h+7,-2.7],1.7)
        pinnacle(b,x,h+5,-2,10,2,honey)
      }
    })
  }
  spindle(0,0,172.5,12,ivory,true); spindle(25,0,138,9,ivory,true)
  for(const x of sides) for(const z of sides) spindle(x*12,z*12,135,6,limestone)
}
function campanile(b) {
  const red=['brick',0xbc653e]
  b.blocks([0,0,12.5,12.5],[0,-8,13,5]); plinth(b,ivory,0,12.6,12.6,1.7,4)
  b.box(red,0,1.7,0,11.1,53.8,11.1)
  walls(b,11.1,11.1,()=>{
    row(6,2.06,x=>b.box(red,x,1.7,-0.15,0.55,53.8,0.4))
    for(let i=0;i<9;i++) light(b,-3.09,4+5.78*i,0.51,1.2,ivory,rect)
    row(5,2.08,x=>b.slab(ivory,move(round(2.07,1.7),x,53.8),0.38,-0.22))
  })
  b.box(ivory,0,55.5,0,12.7,3,12.7); b.box(shade,0,58.5,0,8,7,8)
  walls(b,11.3,11.3,()=>{
    const holes=[]; row(5,1.8,x=>holes.push([x,1.43,5.95])); pierced(b,ivory,11.64,7,0.75,holes,0,58.5)
    row(6,1.8,x=>column(b,ivory,x,58.5,-0.51,0.25,5.6,{seg:10}))
  })
  b.box(ivory,0,65.5,0,13,1.66,13); b.box(red,0,67.1,0,10.9,6.7,10.9); walls(b,10.9,10.9,()=>light(b,0,68.1,8.8,4.64,ivory,rect,['figures',0xe3bc89],0,0.32))
  b.box(ivory,0,73.8,0,11.9,0.75,11.9); b.taper(copper,0,74.55,0,11.1,11.1,0.7,0.7,20.3)
  b.ring(4,()=>b.beam(ivory,[5.55,74.5,-5.55],[0.35,94.9,-0.35],0.46)); finial(b,brass,0,94.8,0,3.8)
  windows(b,0,0,-7.3,12.6,6.25,4.4,4,1,ivory,carving,round)
}
function pantheon(b) {
  const masonry=['brick',0xad896c], stone=['travertine',0xd5c3a9], shaft=['granite',0xc3b9ae]
  b.blocks([0,0,28],[0,-26,34,11]); disk(b,masonry,0,27.7,30.5,64)
  for(const y of [0,10.3,21.5,29.8]) disk(b,stone,y,28.16,0.76,64)
  b.ring(24,()=>{
    b.at(0,0,-27.65,0,()=>{light(b,0,23,1.48,2.2,stone,rect); b.box(masonry,3.43,0,0,1.36,21.5,1.12)})
  })
  for(let i=0;i<7;i++) disk(b,stone,30.5+i*0.94,26.8-1.42*i,0.96,64)
  b.turned(stone,0,0,0,series(13,i=>{const a=mix(0.44,1.38,i/12); return [22.2*Math.cos(a),21.65+22.2*Math.sin(a)]}),64)
  disk(b,shade,43.36,4.4,0.04); b.turned(bronze,0,43.1,0,[[4.5,0],[4.5,0.52],[4.1,0.53],[4.1,0]],48)
  b.box(masonry,0,0,-25,34,24,11); b.at(0,0,-30.5,0,()=>portal(b,0,7.6,14,stone,round))
  b.box(stone,0,0,-39.5,34,0.35,19); steps(b,stone,0,0,-50,34,2,0.175,0.56)
  for(const z of [-47,-41,-35]) row(8,4.28,x=>{
    if(z!==-47&&Math.abs(x)<8) return
    column(b,shaft,x,0.35,z,0.96,14.1,{order:'corinthian'}); b.blocks([x,z,1.17])
  })
  b.box(stone,0,14.45,-38,34,2.56,21.6); pediment(b,stone,34,6.4,17,-38,21.6)
  row(30,1.09,x=>b.box(ivory,x,16,-48.9,0.57,0.5,0.47))
}
function florence(b) {
  const s=['marble',0xfff9e8], green=['marble',0x476d64], pink=['marble',0xc69080]
  const patterned=(w,d,h)=>{
    b.box(s,0,0,0,w,h,d)
    for(let i=0;i<h;i+=6) b.box(green,0,i,0,w+0.38,0.57,d+0.38)
    walls(b,w,d,l=>row(Math.round(l/5),l/Math.round(l/5),x=>{
      b.box(green,x,0,-0.06,0.47,h,0.22); b.box(pink,x+1,0,-0.03,0.51,h,0.14)
    }))
  }
  b.blocks([0,-19,42,115],[0,32,43],[30,-62,15,15]); b.at(0,0,-19,0,()=>{
    patterned(41,114,27); b.box(s,0,27,0,25,11,114); b.taper(terra,0,38,0,27,114,0.5,114,6)
    for(const k of sides) b.at(k*20.5,0,0,k*90,()=>row(13,8,x=>light(b,x,8,3,13,green,pointed,ink,1)))
  })
  b.at(0,0,32,0,()=>{
    for(const sign of sides) {
      b.post(s,sign*27,0,0,15,15,31,8); b.turned(terra,sign*27,31,0,halfDome(15.5,13),16)
    }
    disk(b,s,0,29,55,8); b.post(s,0,0,27,15,15,31,8); b.turned(terra,0,31,27,halfDome(15.5,13),16)
    for(const y of [30,39,54]) disk(b,green,y,29.55,1.1,8)
    b.ring(8,()=>b.at(0,0,-26.85,0,()=>{rose(b,0,47,5.24,pink); b.pair(9.86,()=>b.box(green,0,0,0,1.25,55,1.13))}),22.5)
    const arc=series(17,i=>[28.76-23.9*(i/16)**1.92,55+39*i/16])
    b.turned(terra,0,0,0,arc,8,{flat:true}); b.ring(8,()=>b.bar(s,arc.map(([r,y])=>[0,y,-r]),0.79,8))
    disk(b,s,94,5.65,2); gallery(b,96,4.35,8,4.35,s,shade,8,1.1); b.post(s,0,104,0,5,0.7,7,8); b.ball(brass,0,111,0,1.44); cross(b,brass,112,3)
  })
  b.at(0,0,-76,0,()=>{
    for(const x of [-14,0,14]) {
      portal(b,x,x?5:7.6,x?11:16,green); rose(b,x,x?18:30,x?3.14:5.74,pink)
      b.at(x,0,0,0,()=>pediment(b,carving,x?13:24,x?5:7,x?27:38,0))
    }
    for(const x of [-20,-9,9,20]) b.box(s,x,0,-0.7,1.7,30,1.6)
  })
  b.at(30,0,-62,0,()=>{
    patterned(14.5,14.5,83)
    walls(b,14.5,14.5,()=>{
      for(const y of [6,21,36,51]) b.pair(3.1,()=>light(b,0,y,4.1,10,green,pointed,y<30?carving:shade,1))
      light(b,0,64,8,15,green,pointed,shade,3)
    }); b.box(s,0,83,0,16.6,1.7,16.6)
  })
}
export const mediterranean = { 'puerta-de-alcala':alcala, 'belem-tower':belem, 'sagrada-familia':sagrada, 'st-marks-campanile':campanile, pantheon, 'florence-cathedral':florence }

function fernsehturm(b) {
  const s=['concrete',0xd1cdc0]
  b.blocks([0,0,20]); gallery(b,0,20,11,20,silver); b.post(s,0,0,0,8.5,4.6,197,36)
  b.ring(8,i=>{
    b.skin(chalk,2,1,(u,v)=>[(u-0.5)*mix(15,27,v),11+v*(u===0.5?6:-4),-16-v*(u===0.5?30:18)],{both:true})
    b.beam(s,[0,0,-29],[0,14,-26],1.3); const [x,,z]=polar(TAU*i/8,29,0); b.blocks([x,z,1.1])
  })
  for(const y of [187,192,224]) disk(b,s,y,6.6,2)
  b.ball(silver,0,207,0,16,40); gallery(b,202,15.92,5,16.3,iron,ink,48,0.27)
  for(let i=0;i<13;i++) {const a=(i-6)*0.19; disk(b,iron,207+16*Math.sin(a),16*Math.cos(a)+0.26,0.23,48)}
  b.ring(36,()=>b.bar(silver,series(15,i=>[0,207+16*Math.sin((i-7)*0.2),-16*Math.cos((i-7)*0.2)]),0.14,5))
  gallery(b,221,6.4,22,4.4,silver,iron,16,0.7); for(let i=0;i<6;i++) disk(b,chalk,223+4*i,7.2-i*0.43,0.8)
  antenna(b,243,125,2.88,13)
}
function victory(b) {
  const russet=['granite',0x945c51], shaft=['granite',0x9a8673]
  b.blocks([0,0,27,27]); plinth(b,limestone,0,27,27,1.5,6,0.44); plinth(b,russet,1.5,22,22,1.5)
  b.box(russet,0,3,0,20,5,20); walls(b,20,20,()=>light(b,0,4,14,2.8,bronze,rect,['figures',0x54605a],0,0.27))
  b.box(russet,0,8,0,21,0.73,21); disk(b,russet,8.73,9,1.4); disk(b,['glazed',0x865948],10,5.5,7)
  b.ring(16,()=>column(b,russet,0,10,-7.7,0.54,7,{seg:12})); disk(b,russet,17,8.84,1.58); disk(b,bronze,18.55,9,0.55)
  disk(b,shaft,19.1,3.8,2)
  for(let i=0;i<4;i++) {
    const r=3.18-0.15*i, y=21+8.5*i
    b.turned(shaft,0,y,0,[[r,0],[r-0.15,8.5]],48,{lobes:24,depth:0.065}); disk(b,bronze,y,r*1.1,0.63)
    b.ring(18,()=>b.post(brass,0,y+0.6,-r,0.23,0.16,2.2,8))
  }
  b.post(bronze,0,55,0,2.55,3.6,1.5); disk(b,brass,56.5,3.74,0.77); disk(b,bronze,57.27,2.4,1.13)
  // Winged allegory, with laurel wreath and standard.
  b.turned(brass,0,58.4,0,[[1.54,0],[1.91,0.44],[1,2.8],[0.68,4.1],[1.09,5.3],[0.41,5.79],[0.31,6.4]],20,{lobes:10,depth:0.17})
  b.ball(brass,0,65,0,0.67); b.pair(0.7,k=>{
    for(let i=0;i<6;i++) b.beam(brass,[0,63.4,0.35],[k*(4.4-i*0.38),66-i*0.86,1.6],0.7,0.42)
    b.beam(brass,[0,63.8,0],[k*1.7,65.6,-1.2],0.44)
  })
  b.post(brass,2.4,60,-1.2,0.12,0.12,7); b.bar(brass,series(17,i=>[-2.4+0.8*Math.sin(i*TAU/16),66.35+0.8*Math.cos(i*TAU/16),-1.2]),0.16)
}
function stephansdom(b) {
  b.blocks([0,0,39,106],[25,10,19,21],[-25,10,18,18])
  windows(b,0,0,0,39,32,104,8,1,limestone,carving,pointed)
  b.taper(slate,0,32,0,40,105,1.2,90,30)
  // Interlocking zigzags of glazed roof tile.
  for(const k of sides) {
    const p=(u,v)=>[k*(20.13-v*19.42),32+30*v,(u-0.5)*(105-15*v)]
    for(let j=0;j<10;j++) for(let i=0;i<16;i++) {
      const a=i/16,c=(i+1)/16,t=j*0.086
      b.beam(j%3?ivory:brass,p(a,t+0.14*(i%2)),p(c,t+0.14*((i+1)%2)),1.18)
    }
    b.at(k*12,0,-46,0,()=>{
      windows(b,0,0,0,12,42,12,5,4,limestone,ivory,round); pinnacle(b,0,42,0,23,5.65)
    })
  }
  b.at(0,0,-52,0,()=>{portal(b,0,7,15); rose(b,0,24,4); pediment(b,carving,21,17,32,0)})
  for(const k of sides) b.at(k*24,0,10,0,()=>{
    windows(b,0,0,0,18,48,18,6,2,limestone,carving,pointed)
    if(k<0) { gallery(b,48,8.6,8,7.1,ivory,shade,12,1); b.turned(copper,0,56,0,halfDome(7.5,8)); finial(b,brass,0,63,0,4); return }
    gallery(b,48,8.8,22,7.7,limestone,shade,12,1.48); b.post(carving,0,70,0,8,0.43,62,8)
    b.ring(8,()=>{
      pinnacle(b,0,39,-9,39,1.46); pinnacle(b,0,64,-6.8,29,1.5); b.beam(ivory,[0,71,-8],[0,132,-0.42],0.68)
      for(let j=0;j<12;j++) pinnacle(b,0,76+j*4.4,-7.48+j*0.53,4.8,0.68)
    }); cross(b,brass,131.9,4.5)
  })
}
function parliament(b) {
  const s=['ashlar',0xf3edda], roof=['tiles',0x994535]
  b.blocks([0,0,258,94],[0,0,53,119]); plinth(b,limestone,0,258,94,4,4,0.75)
  windows(b,0,4,0,250,24,86,5.6,2,s,carving,pointed)
  b.taper(roof,0,28,0,251,87,239,58,11)
  b.ring(2,()=>{
    row(41,6,x=>{
      b.taper(ivory,x,4,-43.1,1.7,2.7,1.1,2,24); pinnacle(b,x,28,-43,9,0.91)
      b.at(x,0,0,0,()=>pediment(b,carving,6,7,28,-42.9))
    })
    for(const x of [-116,-70,0,70,116]) b.at(x,0,x?-39:-48,0,()=>{
      const a=Math.abs(x)===70,h=a?46:x?32:43,w=a?31:22
      windows(b,0,4,0,w,h-4,19,5.5,2,s,carving,pointed); b.taper(roof,0,h,0,w+1,20,w-8,3,a?15:11)
      b.corners(w/2,9.5,()=>{pinnacle(b,0,h-4,0,22,1.82); pinnacle(b,0,h+13,0,9,0.64,copper)})
      if(!x) b.at(0,4,-9.5,0,()=>portal(b,0,9,17))
    })
  })
  b.post(s,0,4,0,26,23,46,16); gallery(b,50,21,12,20,s,ink,32,2.36)
  b.turned(roof,0,62,0,halfDome(20.3,22),32); ribs(b,bronze,16,20.45,62,22,0.45)
  b.ring(16,()=>pinnacle(b,0,48,-21.5,21,1.34)); gallery(b,83,3,5,2.5,lead,shade,8); pinnacle(b,0,88,0,8,2.43,lead)
}
function stockholm(b) {
  const red=['brick',0x984733]
  b.blocks([0,5,127,65],[48,-27,24,21]); windows(b,0,0,5,125,26,65,5,3,red,brick)
  b.taper(copper,0,26,5,126,66,100,21,10)
  b.at(-9,0,-34,0,()=>{
    const holes=[]; row(15,6.4,x=>holes.push([x,4.85,7.15])); pierced(b,red,98,9,2,holes)
    row(16,6.4,x=>b.blocks([x-9,-34,1.55,2])); windows(b,0,9,3,98,16,9,4.75,2,red,brick)
    b.taper(copper,0,25,3,99,10,96,7,3)
  })
  b.at(49,0,-26,0,()=>{
    b.box(red,0,0,0,22,79,22); walls(b,22,22,()=>{
      b.pair(2,()=>light(b,0,71,1.38,4,brick,round,shade)); b.box(copper,0,77.6,0,22,0.6,0.85)
      for(let j=0;j<5;j++) b.box(shade,0,34+6*j,0,0.7,1.25,0.14)
    })
    b.taper(copper,0,79,0,23,23,12,12,4); gallery(b,83,6.5,12,6,copper,shade,12,0.76)
    b.post(copper,0,95,0,7.5,1.8,3); b.ball(brass,0,99,0,1.24); disk(b,brass,98,0.21,7)
    b.ring(3,()=>{
      b.beam(brass,[0,104.9,0],[0,104.9,-2.36],0.21); b.post(brass,0,104.8,-2.36,0.68,1.2,0.69,8)
      b.at(0,105.49,-2.36,0,()=>b.ring(5,()=>b.post(brass,0,0,-0.91,0.4,0.1,0.53,5)))
    })
  })
  b.pair(56,()=>{ b.post(copper,0,25,30,3,2,9); pinnacle(b,0,34,30,10,2.15,copper) })
}
function roundTower(b) {
  const buff=['brick',0xd3a776], trim=['brick',0xb3835c]
  b.blocks([0,0,7.81]); disk(b,buff,0,7.61,32,48); disk(b,limestone,0,7.92,1.21,48)
  b.ring(8,i=>{
    b.at(0,0,-7.61,0,()=>{
      if(!i) light(b,0,0.24,2.05,3.5,ivory,round,['wood',0x403229])
      for(let j=0;j<7;j++) light(b,0,4.48+3.83*j,1.65,2.69,trim,round,shade,1)
      b.pair(2.42,()=>b.box(trim,0,1,-0.02,0.62,30,1))
    })
  })
  disk(b,trim,30.76,8,0.7,48); disk(b,lead,31.9,8.5,0.64,48)
  b.ring(52,()=>b.box(iron,0,32.5,-8.19,0.13,1.42,0.13)); b.bar(iron,series(53,i=>polar(TAU*i/52,8.19,33.85)),0.13)
  gallery(b,32.52,3.56,1.9,3.56,copper,ink,16,0.18); b.turned(copper,0,34.4,0,halfDome(3.74,2.15),24)
}
export const central = { 'berlin-tv-tower':fernsehturm, 'victory-column':victory, 'st-stephens-cathedral':stephansdom, 'hungarian-parliament':parliament, 'stockholm-city-hall':stockholm, 'round-tower':roundTower }
