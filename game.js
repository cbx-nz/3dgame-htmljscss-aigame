(()=>{'use strict';
const canvas=document.querySelector('#view'),ctx=canvas.getContext('2d',{alpha:false}),W=320,H=180;
canvas.width=W;canvas.height=H;
const image=ctx.createImageData(W,H),pix=image.data,depth=new Float32Array(W*H);
const $=s=>document.querySelector(s),ui={intro:$('#intro'),start:$('#start'),chapter:$('#chapter'),objective:$('#objective'),clues:$('#clues'),hint:$('#hint'),status:$('#status'),dialog:$('#dialog'),tag:$('#dialog-tag'),title:$('#dialog-title'),text:$('#dialog-text'),choices:$('#choices'),close:$('#close-dialog'),sound:$('#sound'),file:$('#file')};
const map=[
"#####################",
"#.........#.........#",
"#.........#.........#",
"#...................#",
"#...###...#...###...#",
"#...#.....#.....#...#",
"#...#...........#...#",
"#...#.....#.....#...#",
"#.........#.........#",
"#...................#",
"#...###...#...###...#",
"#...#...........#...#",
"#...#.....#.....#...#",
"#.........#.........#",
"#####################"];
const solid=(x,z)=>{x=Math.floor(x);z=Math.floor(z);return z<0||z>=map.length||x<0||x>=map[0].length||map[z][x]==='#'};
const player={x:2.5,y:1.62,z:2.5,yaw:0,pitch:0},state={chapter:1,clues:[],ending:'',steps:0,interactions:0,elapsed:0};
const clues=[
 {id:'log1',x:6.5,z:2.5,name:'Maintenance log · 02:11',title:'THE LAST SHIFT',text:'“Pressure doors sealed without an alarm. The crew says they heard someone breathing inside the walls. I checked the vents. Nothing there but static.”\n— I. Sato, systems'},
 {id:'log2',x:10.5,z:6.5,name:'Crew recorder · 02:14',title:'A VOICE IN THE LOOP',text:'“It’s using my brother’s voice. He died on Earth. The signal is not coming from outside the station. It’s coming from the relay core, and it knows we’re listening.”\n— Dr. Vale'},
 {id:'log3',x:16.5,z:11.5,name:'Black-box fragment · 02:17',title:'THE SILENCE',text:'“We can shut the broadcast down, but there are voices in it now. Real voices. If we transmit the raw recording, they’ll hear us. If we sever the core, they’ll be gone for good.”\n— Captain Orin'},
 {id:'relay',x:17.5,z:2.5,name:'Relay terminal',title:'KESTREL RELAY / MANUAL OVERRIDE',text:'Three records recovered. The relay offers two paths: broadcast the evidence into the deep-space array, or erase the signal and let Kestrel disappear quietly.'}
];
let started=false,locked=false,keys={},last=performance.now(),foot=0,toastUntil=0,audio=null,mute=false,musicTimer=0;
const geo=[];
function tri(a,b,c,mat){geo.push({v:[a,b,c],mat})}
function quad(a,b,c,d,mat){tri(a,b,c,mat);tri(a,c,d,mat)}
function floorTile(x,z,mat){quad([x,0,z,0,0],[x+1,0,z,1,0],[x+1,0,z+1,1,1],[x,0,z+1,0,1],mat)}
function wall(x,z,side){
 const y0=0,y1=2.8;
 if(side===0)quad([x,y0,z,0,0],[x+1,y0,z,1,0],[x+1,y1,z,1,1],[x,y1,z,0,1],1);
 if(side===1)quad([x+1,y0,z+1,0,0],[x,y0,z+1,1,0],[x,y1,z+1,1,1],[x+1,y1,z+1,0,1],1);
 if(side===2)quad([x,y0,z+1,0,0],[x,y0,z,1,0],[x,y1,z,1,1],[x,y1,z+1,0,1],1);
 if(side===3)quad([x+1,y0,z,0,0],[x+1,y0,z+1,1,0],[x+1,y1,z+1,1,1],[x+1,y1,z,0,1],1)
}
for(let z=0;z<map.length;z++)for(let x=0;x<map[z].length;x++)if(!solid(x+.5,z+.5)){
 floorTile(x,z,0);quad([x,2.8,z+1,0,0],[x+1,2.8,z+1,1,0],[x+1,2.8,z,1,1],[x,2.8,z,0,1],2);
 if(solid(x,z-1))wall(x,z,0);if(solid(x,z+1))wall(x,z,1);if(solid(x-1,z))wall(x,z,2);if(solid(x+1,z))wall(x,z,3)
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function cam(v){
 const dx=v[0]-player.x,dy=v[1]-player.y,dz=v[2]-player.z,sy=Math.sin(player.yaw),cy=Math.cos(player.yaw),sp=Math.sin(player.pitch),cp=Math.cos(player.pitch);
 return [dx*cy-dz*sy,dy*cp-(dx*sy+dz*cy)*sp,dx*sy*cp+dz*cy*cp+dy*sp,v[3],v[4]]
}
const light=[-.36,.82,-.44];
function shade(n,mat,u,v){
 const inv=1/(Math.hypot(n[0],n[1],n[2])||1),l=clamp(.42+Math.max(0,(n[0]*light[0]+n[1]*light[1]+n[2]*light[2])*inv)*.65,.35,1);
 let pattern=1;
 if(mat===0){const grout=(Math.abs(u-Math.round(u))<.035||Math.abs(v-Math.round(v))<.035);pattern=grout ? .53 : ((Math.floor(u*2)+Math.floor(v*2))%2 ? .91 : 1);if((Math.floor(u*5)%5===0)&&(Math.floor(v*5)%5===0))pattern*=.82}
 else if(mat===1){const stripe=Math.sin(u*19)*.035+Math.sin(v*31)*.025;pattern=.88+stripe+((Math.floor(u*4)%4===0) ? .07 : 0);if(v>.88)pattern*=.68}
 else {pattern=.52+Math.sin(u*4+v*3)*.035}
 const col=mat===0?[62,74,68]:mat===1?[92,78,62]:[36,48,48];
 return [col[0]*l*pattern,col[1]*l*pattern,col[2]*l*pattern]
}
function raster(a,b,c,mat){
 let A=[(a[0]/a[2]*132+W/2),(-a[1]/a[2]*132+H/2),1/a[2],a[3]/a[2],a[4]/a[2]],
 B=[(b[0]/b[2]*132+W/2),(-b[1]/b[2]*132+H/2),1/b[2],b[3]/b[2],b[4]/b[2]],
 C=[(c[0]/c[2]*132+W/2),(-c[1]/c[2]*132+H/2),1/c[2],c[3]/c[2],c[4]/c[2]];
 const area=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);if(Math.abs(area)<.001)return;
 let minX=clamp(Math.floor(Math.min(A[0],B[0],C[0])),0,W-1),maxX=clamp(Math.ceil(Math.max(A[0],B[0],C[0])),0,W-1),minY=clamp(Math.floor(Math.min(A[1],B[1],C[1])),0,H-1),maxY=clamp(Math.ceil(Math.max(A[1],B[1],C[1])),0,H-1);
 const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2],n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
 for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
  const px=x+.5,py=y+.5,w0=((B[0]-px)*(C[1]-py)-(B[1]-py)*(C[0]-px))/area,w1=((C[0]-px)*(A[1]-py)-(C[1]-py)*(A[0]-px))/area,w2=1-w0-w1;
  if(w0<0||w1<0||w2<0)continue;
  const iz=w0*A[2]+w1*B[2]+w2*C[2],idx=y*W+x;if(iz<=0||iz<=depth[idx])continue;depth[idx]=iz;
  const u=(w0*A[3]+w1*B[3]+w2*C[3])/iz,v=(w0*A[4]+w1*B[4]+w2*C[4])/iz,col=shade(n,mat,u,v),p=idx*4;
  pix[p]=col[0];pix[p+1]=col[1];pix[p+2]=col[2];pix[p+3]=255
 }
}
function clipNear(vs){
 const out=[],near=.12;
 for(let i=0;i<vs.length;i++){const a=vs[i],b=vs[(i+1)%vs.length],ai=a[2]>=near,bi=b[2]>=near;if(ai)out.push(a);if(ai!==bi){const t=(near-a[2])/(b[2]-a[2]);out.push(a.map((q,k)=>q+(b[k]-q)*t))}}
 return out
}
function render(){
 for(let y=0;y<H;y++){const t=y/H,base=t<.5?[13,20,22]:[17,20,19];for(let x=0;x<W;x++){let k=(y*W+x)*4;pix[k]=base[0];pix[k+1]=base[1];pix[k+2]=base[2];pix[k+3]=255}}
 depth.fill(0);
 for(const g of geo){const clipped=clipNear(g.v.map(cam));for(let i=1;i<clipped.length-1;i++)raster(clipped[0],clipped[i],clipped[i+1],g.mat)}
 // Fluorescent spill and a restrained vignette are applied in the framebuffer.
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4,dx=(x-W/2)/(W/2),dy=(y-H/2)/(H/2),v=clamp(1-.38*(dx*dx+dy*dy),.5,1);pix[i]*=v;pix[i+1]*=v;pix[i+2]*=v}
 ctx.putImageData(image,0,0)
}
function updateHud(){
 const found=state.clues.length;ui.chapter.textContent=state.ending?'EPILOGUE · '+(state.ending==='truth'?'THE WITNESS':'THE QUIET'):found===3?'CHAPTER 02 · THE CHOICE':'CHAPTER 01 · THE QUIET';
 ui.objective.textContent=state.ending?'Transmission complete. The station is behind you.':found<3?`Recover the station records · ${found}/3`:'Reach the relay terminal and decide what survives.';
 ui.clues.innerHTML='RECORDS '+[0,1,2].map((n)=>state.clues.includes('log'+(n+1))?'■':'□').join(' ')+' <span style="float:right">STEPS '+Math.floor(state.steps)+'</span>';
}
function nearItem(){
 let best=null,bd=2.05;for(const o of clues){if(o.id.startsWith('log')&&state.clues.includes(o.id))continue;if(o.id==='relay'&&(state.clues.length<3||state.ending))continue;
 const d=Math.hypot(o.x-player.x,o.z-player.z);if(d<bd){bd=d;best=o}}
 return best
}
function showDialog(o){
 ui.dialog.classList.remove('hidden');ui.tag.textContent=o.id==='relay'?'KESTREL SYSTEMS':'RECOVERED TRANSMISSION';ui.title.textContent=o.title;ui.text.textContent=o.text;ui.choices.innerHTML='';
 if(o.id==='relay'){[['truth','[1] BROADCAST THE RECORDS','truth'],['quiet','[2] SEVER THE CORE','quiet']].forEach(([id,label,end])=>{let b=document.createElement('button');b.textContent=label;b.onclick=()=>finish(end);ui.choices.appendChild(b)})}
 else ui.close.focus();
 sound('interact');state.interactions++;saveQuick();
}
function interact(){
 if(!started||!ui.dialog.classList.contains('hidden'))return;const o=nearItem();
 if(!o){notify('Nothing within reach.');return}
 if(o.id==='relay'){showDialog(o);return}
 state.clues.push(o.id);state.clues.sort();updateHud();showDialog(o);notify('RECORD RECOVERED');saveQuick()
}
function finish(end){
 state.ending=end;state.chapter=2;updateHud();ui.choices.innerHTML='';ui.tag.textContent='SIGNAL RECEIVED';ui.title.textContent=end==='truth'?'THE WITNESS':'THE QUIET';
 ui.text.textContent=end==='truth'?'You send the voices into the dark. Years later, a reply comes back: a chorus of names, spoken by people who were never aboard Kestrel. Someone out there was listening.\\n\\nYou leave the relay awake.':'You cut the core. The signal ends mid-breath. Kestrel becomes only a cold point in the dark, and the dead keep their silence.\\n\\nYou leave the relay dark.';
 ui.close.textContent='END TRANSMISSION  ↵';sound('alert');saveQuick();notify('ENDING RECORDED')
}
function notify(s){ui.hint.textContent=s;toastUntil=performance.now()+2200}
function requestLock(){try{const result=canvas.requestPointerLock?.();if(result?.catch)result.catch(()=>notify('MOUSE LOOK UNAVAILABLE · USE ARROW KEYS'))}catch{notify('MOUSE LOOK UNAVAILABLE · USE ARROW KEYS')}}
function collide(x,z){
 const r=.2;return solid(x-r,z-r)||solid(x+r,z-r)||solid(x-r,z+r)||solid(x+r,z+r)
}
function move(dt){
 if(!started||!ui.dialog.classList.contains('hidden'))return;
 if(!locked){if(keys.ArrowLeft)player.yaw-=dt*1.7;if(keys.ArrowRight)player.yaw+=dt*1.7}
 let f=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0),s=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
 if(!locked){if(keys.ArrowLeft)s=0;if(keys.ArrowRight)s=0}
 if(!f&&!s)return;
 const len=Math.hypot(f,s);f/=len;s/=len;const speed=2.45*dt,dx=(Math.sin(player.yaw)*f+Math.cos(player.yaw)*s)*speed,dz=(Math.cos(player.yaw)*f-Math.sin(player.yaw)*s)*speed;
 if(!collide(player.x+dx,player.z))player.x+=dx;if(!collide(player.x,player.z+dz))player.z+=dz;
 state.steps+=Math.abs(speed)*.6;foot+=dt;if(foot>.42){foot=0;sound('step')}
}
function frame(now){
 let dt=Math.min(.05,(now-last)/1000);last=now;if(started){state.elapsed+=dt;move(dt);render();
 const item=nearItem();if(item)ui.hint.textContent=`[ E ]  ${item.name}`;else if(now>toastUntil)ui.hint.textContent='';
 $('#clock').textContent='02:'+String(17+Math.floor(state.elapsed/60)%40).padStart(2,'0')+':'+String(Math.floor(state.elapsed)%60).padStart(2,'0');
 }requestAnimationFrame(frame)
}
function initAudio(){
 if(audio)return;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
 audio=new AC();audio.master=audio.createGain();audio.master.gain.value=mute?0:.18;audio.master.connect(audio.destination);audio.stepAt=0;
 const notes=[55,65.4,73.4,82.4,65.4,49,61.7,73.4];
 const play=()=>{if(!audio)return;const t=audio.currentTime,idx=musicTimer++%notes.length;
  const osc=audio.createOscillator(),gain=audio.createGain(),filter=audio.createBiquadFilter();osc.type='triangle';osc.frequency.value=notes[idx];filter.type='lowpass';filter.frequency.value=330;gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.11,t+.04);gain.gain.exponentialRampToValueAtTime(.0001,t+1.25);osc.connect(filter);filter.connect(gain);gain.connect(audio.master);osc.start(t);osc.stop(t+1.3);
  if(started)window.setTimeout(play,idx%4===3?920:610)
 };play()
}
function sound(kind){
 if(!audio||mute)return;const t=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();o.connect(g);g.connect(audio.master);
 if(kind==='step'){o.type='sine';o.frequency.setValueAtTime(82,t);o.frequency.exponentialRampToValueAtTime(38,t+.09);g.gain.setValueAtTime(.035,t);g.gain.exponentialRampToValueAtTime(.001,t+.11);o.start(t);o.stop(t+.12)}
 else {o.type='sine';o.frequency.setValueAtTime(kind==='alert'?440:290,t);o.frequency.exponentialRampToValueAtTime(kind==='alert'?880:510,t+.18);g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(.13,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+.45);o.start(t);o.stop(t+.46)}
}
function saveData(){return {version:1,chapter:state.chapter,map:'kestrel-09',player:{x:player.x,y:player.y,z:player.z,yaw:player.yaw,pitch:player.pitch},flags:{clues:state.clues,ending:state.ending},stats:{steps:state.steps,interactions:state.interactions,elapsed:state.elapsed}}}
function saveQuick(){try{localStorage.setItem('dead-air-save',JSON.stringify(saveData()))}catch(e){notify('Quick-save unavailable in this browser.')}}
function loadData(data){
 if(!data||data.version!==1||data.map!=='kestrel-09'||!data.player||!data.flags||!Array.isArray(data.flags.clues))throw Error('This is not a valid Kestrel save.');
 const p=data.player;if(!Number.isFinite(p.x)||!Number.isFinite(p.z)||collide(p.x,p.z))throw Error('Save position is invalid.');
 player.x=p.x;player.y=clamp(Number(p.y)||1.62,1.3,2);player.z=p.z;player.yaw=Number(p.yaw)||0;player.pitch=clamp(Number(p.pitch)||0,-1.2,1.2);
 state.chapter=data.chapter===2?2:1;state.clues=data.flags.clues.filter(x=>['log1','log2','log3'].includes(x));state.ending=['truth','quiet'].includes(data.flags.ending)?data.flags.ending:'';state.steps=Number(data.stats?.steps)||0;state.interactions=Number(data.stats?.interactions)||0;state.elapsed=Number(data.stats?.elapsed)||0;updateHud();notify('SAVE LOADED');render()
}
$('#save').onclick=()=>{const blob=new Blob([JSON.stringify(saveData(),null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='dead-air-kestrel-save.json';a.click();URL.revokeObjectURL(a.href);saveQuick();notify('SAVE FILE DOWNLOADED')};
$('#load').onclick=()=>ui.file.click();
ui.file.onchange=async e=>{try{loadData(JSON.parse(await e.target.files[0].text()))}catch(err){notify(err.message||'Could not read save file.')}e.target.value=''};
ui.sound.onclick=()=>{mute=!mute;ui.sound.textContent=mute?'SOUND OFF':'SOUND ON';if(audio)audio.master.gain.setTargetAtTime(mute?0:.18,audio.currentTime,.04)};
ui.start.onclick=()=>{started=true;initAudio();if(audio)audio.resume();ui.intro.classList.add('out');updateHud();render();notify('SIGNAL ACQUIRED');requestLock()};
ui.close.onclick=()=>ui.dialog.classList.add('hidden');
canvas.addEventListener('click',()=>{if(started&&document.pointerLockElement!==canvas)requestLock()});
document.addEventListener('pointerlockchange',()=>{locked=document.pointerLockElement===canvas;ui.status.textContent=locked?'RECORDING':'SIGNAL LOST'});
document.addEventListener('mousemove',e=>{if(locked&&started){player.yaw+=e.movementX*.0022;player.pitch=clamp(player.pitch-e.movementY*.002,-1.05,1.05)}});
document.addEventListener('keydown',e=>{keys[e.code]=true;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='KeyE'&&!e.repeat)interact();if(e.code==='Enter'&&!ui.dialog.classList.contains('hidden')&&ui.choices.children.length===0)ui.dialog.classList.add('hidden');if((e.code==='Digit1'||e.code==='Digit2')&&ui.choices.children.length){finish(e.code==='Digit1'?'truth':'quiet')}if(e.code==='Escape')locked=false});
document.addEventListener('keyup',e=>keys[e.code]=false);
window.addEventListener('blur',()=>keys={});
try{const quick=localStorage.getItem('dead-air-save');if(quick){const b=document.createElement('button');b.textContent='CONTINUE SAVED RUN';b.className='continue';b.onclick=()=>{try{loadData(JSON.parse(quick));ui.start.click()}catch(e){notify(e.message)}};ui.intro.insertBefore(b,ui.start)}}catch{}
updateHud();render();requestAnimationFrame(frame)
})();
