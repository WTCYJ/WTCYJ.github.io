(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const dlg = $('#duel');
  if (!dlg) return;
  const $$ = s => [...document.querySelectorAll(s)];
  const sound = detail => window.dispatchEvent(new CustomEvent('battle-sound',{detail}));
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  $$('.fireflies i').forEach((el,i) => {
    const css = el.style;
    css.setProperty('--x', (i-8)*.024);
    css.setProperty('--y', (15 + (i*31)%73)+'%');
    css.setProperty('--size', (i%3 ? 5 : 10)+'px');
    css.setProperty('--speed',(4.8+i%5*.7)+'s');
    css.setProperty('--delay',(-i*.89)+'s');
  });

  const canvas = $('#field'), ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, floor = H-8;
  const red='#ff2338', cyan='#41e9ff', white='#fff', gold='#ffe935';
  const clamp=(n,l,h)=>Math.max(l,Math.min(h,n)), pad=n=>String(n).padStart(2,'0');
  const patterns = [
    ['선제 포화','바닥이 붉어지면 ↑ 또는 터치로 점프!',true],
    ['떠 있는 다리','점프로 녹색 발판에 올라 뼈를 피해!',true],
    ['얼음 장막','하늘색 뼈는 가만히 있으면 통과해.',false],
    ['좁은 통로','위아래 뼈 사이의 틈을 따라가!',false],
    ['엇박자','흰 뼈는 점프, 하늘색 뼈 앞에선 멈춰!',true],
    ['교차 사격','해골 포대의 두 조준선 사이로 피해!',false],
    ['엇갈린 빗줄기','가로로 스치는 뼈와 떨어지는 뼈를 피해!',false],
    ['극성 반전','벽 반대쪽으로 뛰어! 미리 눌러도 돼.',true],
    ['회전 포위망','중심에서 벗어나 광선과 함께 돌아!',false],
    ['마지막 궤도','좁아지는 뼈 틈에서 조준선을 피해!',false]
  ];
  const chatter = ['선공은 내 거야.','발밑 조심해.','얼음땡, 알지?','틈이 보이지?','박자를 타 봐.','반이나 왔네.','우산은 없지?','발이 가볍네.','눈이 좀 돌걸.','이번이 마지막이야.'];
  const keys = new Set(), commands = $$('#commands button');
  const player = { x:200, y:87, vy:0, moving:false };
  let mode, hp, kr, poisonClock, hits, turn, heroes, attackBonus, wave, t, length, cooldown, pause,
      last, frame, index, choice, options, pointer, jump, next, wait;
  let warmed = new Set(), aimPoints = {}, caught = 0, invincible = 0;
  const active = () => dlg.open && !pause;
  const isBlue = () => wave===0 ? t<1.07 : patterns[wave][2];
  const bare = () => $('.battle-body').focus({preventScroll:true});
  function earned(){
    try { return localStorage.getItem('mp.duel')==='won' || Number(localStorage.getItem('mp.will'))>=1013; }
    catch {return false;}
  }
  $('.invite .prize').hidden = !earned();
  function updateAudio() {
    const on = $('#effects').getAttribute('aria-pressed')==='true';
    $('#battle-audio').textContent=on?'♫':'×♪';
    $('#battle-audio').setAttribute('aria-pressed',String(on));
  }
  $('#battle-audio').onclick=()=>{ $('#effects').click(); updateAudio(); bare(); };
  const mixDialog=$('#mixer');
  window.addEventListener('open-mixer',()=>{
    if(!dlg.open)return;
    clearInput();
    if(mode==='dodge' && !pause)togglePause();
  });
  mixDialog.addEventListener('close',()=>{last=performance.now();updateAudio();});
  function hud(){
    $('#turn').textContent='TURN '+pad(turn);
    $('.enemy-hp progress').value=hits;
    $('.enemy-hp span').textContent=hits+' / 10';
    $('#life').textContent=hp+' / 92';
    $('#life').style.color=kr?'#ff75fc':hp<=18?'#ff5555':white;
    $('#stock').textContent='KR '+pad(kr);
    $('#hero-stat').textContent='영웅 ×'+heroes+'  ·  AT +'+attackBonus;
    $('#stock').style.color=kr?'#ff75fc':'#aaa';
    $('#health').value=hp;
    const healthy = 100*(hp-kr)/Math.max(1,hp);
    $('#health').style.setProperty('--bar',kr?'linear-gradient(to right, #ffe935 '+healthy+'%, #f357ec '+healthy+'%)':gold);
  }
  function clearInput() {
    keys.clear(); pointer=null; jump=false;
  }
  function state(value,text='',hint=''){
    mode=value; dlg.dataset.state=mode;
    clearInput();
    $('#commands').hidden=mode!=='menu';
    $('#choices').hidden=mode!=='options';
    $('#message').classList.remove('paused');
    $('#message').textContent=text;
    $('#time-left').hidden=mode!=='dodge';
    $('#help').textContent=hint;
    $('#combat-controls').hidden=!['intro','dodge','resolve','options'].includes(mode);
    $('#special').disabled=mode==='resolve'||mode==='dodge';
    $('#end-controls').hidden=mode!=='win' && mode!=='lost';
    $('#freeze').disabled=mode!=='dodge';
    ctx.clearRect(0,0,W,H);
    if (mode!=='dodge') $('#field').style.touchAction='auto';
    bare();
    hud();
  }
  function setup(){
    cancelAnimationFrame(frame);
    hp=92; kr=poisonClock=hits=wave=index=0; turn=1;
    heroes=8; attackBonus=0;
    pause=false; last=performance.now(); wait=0;
    $('#freeze').textContent='Ⅱ';
    $('#freeze').setAttribute('aria-label','일시 정지');
    $('#damage').textContent='';
    musicSwitch(true);
    $('#pattern-num').textContent='HARD';
    $('#pattern').textContent='마지막 방';
    $('#bubble').textContent='내가 열 번 피하면 네가 이긴 거야.';
    state('intro','* 파란 하트는 ↑ 또는 터치로 점프.\n* 빨간 하트는 자유롭게 이동.\n* 샌즈의 공격을 버티고 열 번 반격하자!', '방향키 / WASD 이동 · Enter 결정 · P 일시 정지');
    $('#special').textContent='시작하기  ▶';
    updateAudio(); sound('encounter');
    frame=requestAnimationFrame(loop);
  }
  function open(){
    if (dlg.open) return;
    dlg.showModal();
    setup();
  }
  $$('[data-battle]').forEach(b=>b.onclick=open);
  $$('#duel .quit').forEach(b=>b.onclick=()=>dlg.close());
  const musicSwitch = on => window.dispatchEvent(new CustomEvent('fight-music',{detail:on}));
  dlg.onclose=()=>{musicSwitch(false);cancelAnimationFrame(frame);clearInput();};
  $('#again').onclick=setup;
  function end(win){
    musicSwitch(false);
    $('#bubble').textContent=win?'휴… 많이도 피했네.':'천천히 해. 기다릴게.';
    $('#pattern').textContent=win?'승리':'다시 도전';
    $('#pattern-num').textContent=win?'CLEAR':'GAME OVER';
    state(win?'win':'lost',win?'* 샌즈가 열 번째 공격도 피했다.\n* 약속대로 길을 열어 주었다.':'* 의지를 잃지 마, SeiKa!\n* 다시 일어날 수 있어.', win?'보상은 마지막 방에서 다시 받을 수 있습니다.':'Enter로 다시 도전');
    $('#end-controls .prize').hidden=!win;
    if(win){
      try {localStorage.setItem('mp.duel','won');}catch{}
      $('.invite .prize').hidden=false;
      sound('win');
      $('#end-controls .prize').click();
    } else sound('lost');
  }
  function select(n){
    index=(n+4)%4;
    commands.forEach((b,i)=>b.classList.toggle('aimed',i===index));
    $('#help').textContent=['공격하면 샌즈가 회피합니다.','샌즈의 상태와 다음 패턴을 확인합니다.','영웅 ×'+heroes+'  ·  HP 40 회복  ·  전투 중 AT +4','살려주거나 싸움을 그만둡니다.'][index];
  }
  function menu(msg){
    state('menu',msg || '* 샌즈가 다음 공격을 준비한다.\n* 무엇을 할까?');
    $('#bubble').textContent=hits===5?'이쯤에서 그만할까?':hits>=8?'후우…':'네 차례야.';
    commands[3].classList.toggle('ready',hits===5);
    select(0);
  }
  function highlight(n){
    choice=(n+options.length)%options.length;
    $$('#choices button').forEach((b,i)=>b.classList.toggle('aimed',i===choice));
  }
  function submenu(items){
    options=items;
    state('options','','↑ ↓ 선택 · Enter 결정 · X 취소');
    const box=$('#choices');
    box.replaceChildren();
    options.forEach(([label,callback],i)=>{
      const btn=document.createElement('button');
      btn.textContent=label;
      btn.onclick=callback;
      btn.onpointerenter=()=>{if(choice!==i)sound('move');highlight(i);};
      box.append(btn);
    });
    highlight(0);
    $('#special').textContent='← 돌아가기';
  }
  function resolve(msg,fn,seconds=1.22){
    state('resolve',msg);
    $('#special').textContent='…';
    next=fn; wait=seconds;
  }
  function reply(){turn++; startWave();}
  function strike(){
    hits++; hud();
    const foe=$('.opponent img'), sign=$('#damage');
    sign.textContent='MISS';
    if(!reduce){
      $('.slash').animate([
        {opacity:0,transform:'rotate(29deg) scaleY(.1)'},
        {opacity:1,transform:'rotate(29deg) scaleY(1)',offset:.36},
        {opacity:0,transform:'rotate(29deg) scaleY(.9) translateY(12%)'}
      ],{duration:320,easing:'ease-out'});
      foe.animate([{transform:'translateX(0)'},{transform:'translateX(48%)',offset:.18},{transform:'translateX(48%)',offset:.65},{transform:'translateX(0)'}],{duration:640,easing:'ease-out'});
      sign.animate([{transform:'translate(-50%,40%)',opacity:0},{transform:'translate(-50%,-20%)',opacity:1,offset:.2},{transform:'translate(-50%,-75%)',opacity:0}],{duration:800});
    }
    sound('swipe');
    $('#bubble').textContent=hits===10?'약속은 약속이지.':hits%2?'조금 느렸네.':'어이쿠.';
    resolve('* 빗나갔다!  샌즈 회피 '+hits+' / 10',()=>{
      sign.textContent='';
      if(hits===10) end(true); else reply();
    },.86);
    $('#special').textContent='MISS';
    if(hits<10) $('#help').textContent=patterns[hits][1];
  }
  function act(i){
    if(mode!=='menu')return;
    if(i===0){strike();return;}
    sound('ok');
    if(i===1)submenu([['살펴보기',()=>menu('* 샌즈   ATK 1   DEF 1\n* 한 번에 1씩. 보라색 KR은 나중에 체력을 깎는다.')],
      ['다음 공격 읽기',()=>menu('* '+patterns[hits][0]+'\n* '+patterns[hits][1])]]);
    if(i===2){
      if(!heroes){menu('* 영웅을 전부 먹었다.');return;}
      submenu([['영웅  ×'+heroes,()=>{
        const recovered=Math.min(40,92-hp);
        hp+=recovered; heroes--; attackBonus+=4;
        sound('heal');
        resolve('* 영웅을 먹었다.  HP +'+recovered+'\n* 공격력 +4   (누적 +'+attackBonus+')',reply,1.35);
      }]]);
      const info=document.createElement('p');
      info.id='effect-info';
      info.textContent='HP 40 회복 · 이번 전투 동안 공격력 +4';
      $('#choices').append(info);
      $('#help').textContent='공격력 보너스는 중첩됩니다. 샌즈는 여전히 회피합니다.';
    }
    if(i===3)submenu([['살려주기',()=>{
      if(hits===5){
        $('#bubble').textContent='정말 믿은 거야?';
        resolve('* 샌즈가 악수를 청한다.\n* 발밑에서 뼈가 솟아오른다!',()=>{hp=0;kr=0;end(false);},1.6);
      }else resolve('* 아직 열 번을 피하지 못했다.\n* 샌즈가 고개를 젓는다.',reply);
    }],['도망치기',()=>dlg.close()]]);
  }
  commands.forEach((b,i)=>{
    b.onpointerenter=()=>{if(mode==='menu'){if(index!==i)sound('move');select(i);}};
    b.onclick=()=>act(i);
  });

  // Board geometry uses a fixed coordinate system independent of display size.
  const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
  function heart(x,y,color){
    const bits=[0x66,0xff,0xff,0xff,0x7e,0x3c,0x18];
    for(let j=0;j<bits.length;j++)for(let i=0;i<8;i++)if(bits[j]&(128>>i))rect(x-8+i*2,y-7+j*2,2,2,color);
  }
  function harm(){
    if(cooldown>0||invincible>0||mode!=='dodge')return;
    cooldown=.045; caught++;
    hp=Math.max(0,hp-1);
    kr=Math.min(kr+1,32,Math.max(0,hp-1));
    if(caught%2===1)sound('damage');
    hud();
    if(!hp)end(false);
  }
  function drawBone(x,y,len,c){
    rect(x-3,y+3,6,len-6,c);
    for(const yy of [y,y+len-7]){
      rect(x-6,yy+1,5,6,c);rect(x+1,yy+1,5,6,c);rect(x-4,yy+2,8,4,c);
    }
  }
  function bone(x,y,len,ice=false){
    if(x<-10||x>W+10||len<4||y>H||y+len<0)return;
    drawBone(x,y,len,ice?cyan:white);
    if(Math.abs(player.x-x)<7 && player.y>y-3 && player.y<y+len+3 && (!ice||player.moving)) harm();
  }
  // Each cannon has a moving lower jaw, a charged lens and a recoil phase.
  // The emitter and its collision line share one world-space axis.
  const pi=Math.PI;
  const boxPad=()=>[42,0,0,0,0,91,26,84,69,35][wave] || 0;
  const tau=pi*2;
  const skullArt=[
    '                  ww      ',
    '                wwww      ',
    '           wwwwwwwd    www',
    '       wwwwwwwwwdd  wwwww ',
    '      wwwwwwwwwwwwwwwwdd  ',
    '    wwwwwwwwwwwwwwwwdd    ',
    '   wwwwwwwwwwwwwwwdd      ',
    '  wwwwwdwwwwwwwwwww       ',
    '  wwwwdwwwwwddwwwwww      ',
    '  wwwdwwwwdxxxxdwwwww     ',
    '  wwwwwwdxxxxxxxdwwww     ',
    '  wdwwwdxxxcccxxxdwww     ',
    '  dwwwdxxxccwwcxxdwww     ',
    '  wwwdxxxxccwcxxxdwwww    ',
    '  wwwdxxxxxcxxxxdwwdwww   ',
    '   wwwdxxxxxxxdwwwwddww   ',
    '    dwwdddddwwwwwwwwwdd   ',
    '    wdwwwwwwwwwdwwwww     ',
    '    wwwdwwwwwwdwwww       ',
    '    wwd  wwwd   ww        ',
    '    wd    wd              '
  ];
  // Pre-render a single mirrored head plate so rotated edges stay crisp.
  const plate=document.createElement('canvas');
  plate.width=56;plate.height=24;
  const g=plate.getContext('2d');
  for(let pass=0;pass<2;pass++)skullArt.forEach((row,y)=>[...row].forEach((c,i)=>{
    if(c===' ')return;
    const x=28+i;
    g.fillStyle=pass?({w:'#fff',d:'#9eb5ce',c:'#02eaff',x:'#030810'})[c]:'#000';
    const r=pass?0:1;
    for(const xx of [x,55-x])g.fillRect(xx-r,y+1-r,1+2*r,1+2*r);
  }));
  g.fillStyle='#f6faff';g.fillRect(24,5,8,7);g.fillRect(26,3,4,13);
  g.fillStyle='#a7c2de';g.fillRect(27,6,2,7);
  g.fillStyle='#050509';g.fillRect(25,15,6,6);
  ctx.imageSmoothingEnabled=false;
  function cannon(x,y,dir,charge,fire,power,size){
    ctx.save();
    ctx.translate(Math.round(x),Math.round(y));
    ctx.rotate(dir-pi/2);
    const s=size*(.69+.31*Math.min(1,charge*3));
    ctx.scale(s,s);ctx.globalAlpha=Math.min(1,charge*5);
    const gape=fire?1:charge*charge;
    ctx.translate(0,(reduce?0:(charge-1)*14)-power*4);
    const v=4+9*gape;
    for(const sign of [-1,1]){
      ctx.save();
      ctx.scale(sign,1);
      ctx.translate(6,0);ctx.rotate(-gape*.35);
      rect(1,-4,9,10+v,'#020307');
      rect(4,0,4,6+v,'#dfeaff');
      rect(1,5+v,6,3,white);rect(-1,2+v,3,5,white);
      rect(2,v,2,4,cyan);
      ctx.restore();
    }
    rect(-20,-12,40,11,'#000');
    ctx.drawImage(plate,-28,-20);
    const r=3+gape*5;
    rect(-r,3,r*2,2*r,'#064485');rect(1-r,4,r*2-2,2*r-2,cyan);
    rect(-r*.55,4+r*.4,r*1.1,r*1.1,white);
    if(!fire && !reduce){
      for(let j=0;j<6;j++){
        const a=j*pi/3+t*5,dr=6+16*(1-charge);
        rect(Math.cos(a)*dr,10+Math.sin(a)*dr,2,2,cyan);
      }
    }
    ctx.restore();
  }
  function beam(id,start,angle,width=16,lead=.53,hold=.26,origin=null,spin=0,pair=false,audible=true){
    const age=t-start;
    if(age<0||age>lead+hold+.12)return;
    const a=aimPoints[id] ||= origin || [player.x,player.y];
    const fire=age>=lead && age<lead+hold;
    const progress=clamp((age-lead)/hold,0,1);
    angle+=spin*progress;
    const ux=Math.cos(angle),uy=Math.sin(angle);
    const d=Math.abs((player.x-a[0])*uy-(player.y-a[1])*ux);
    const charge=Math.min(age/lead,1);
    const power=fire?Math.min(1,progress*12,(1-progress)*8):0;
    // Pick the far end of the ray when tracking the heart.
    const reach=(dx,dy)=>Math.min(Math.abs(dx)<.001?1e4:((dx>0?W:0)-a[0])/dx,Math.abs(dy)<.001?1e4:((dy>0?H:0)-a[1])/dy);
    const pos=reach(ux,uy), neg=reach(-ux,-uy);
    const side=pos>neg?1:-1;
    const show=(k,dist)=>{
      // Inset along the firing axis to keep horns and recoil inside the field.
      const edge=(component,base,limit)=>Math.abs(component)<.001||base<30||base>limit-30?1e4:((component>0?limit-30:30)-base)/component;
      const inset=Math.max(0,Math.min(dist,edge(k*ux,a[0],W),edge(k*uy,a[1],H)));
      const x=clamp(a[0]+k*ux*inset,25,W-25);
      const y=clamp(a[1]+k*uy*inset,25,H-25);
      const scale=wave===9 ? .74 : pair ? .86 : 1.01;
      cannon(x,y,angle+(k>0?pi:0),charge,fire,power,scale*(age>lead+hold?1-(age-lead-hold)/.12:1));
    };
    if(audible && !warmed.has('load'+id)){
      warmed.add('load'+id);
      sound('charge');
    }
    ctx.save();ctx.translate(a[0],a[1]);ctx.rotate(angle);
    if(age<lead){
      rect(-455,-width/2,910,width,'rgba(255,40,50,.125)');
      for(let n=-451;n<450;n+=12)rect(n+Math.floor(charge*12),-1,7,2,charge>.78?'#ffb450':'#fa4242');
    }else if(fire){
      if(audible && !warmed.has(id)){warmed.add(id);sound('fire');}
      const r=width*(.35+.15*power);
      rect(-460,-r-6,920,2*r+12,'#29cafa44');
      rect(-460,-r-2,920,2*r+4,cyan);
      rect(-460,-r,920,2*r,white);
      if(d<r+3)harm();
    }
    ctx.restore();
    show(side,side>0?pos:neg);
    if(pair)show(-side,side<0?pos:neg);
  }

  const slamOrder=[0,1,2,3,1,0,2];
  const slamDelay=1.16;
  const awayFromWall=['up','left','down','right'];
  const gravity=()=>wave===7?slamOrder[Math.floor(t/slamDelay)%slamOrder.length]:0;
  const jumpSpeed=366;
  const bridgeSpeed=161;
  function ledges(){
    const result=[];
    for(let j=0;j<11;j++){
      const x=181+j*143-t*bridgeSpeed;
      if(x>-92 && x<W)result.push({x,y:[134,84,113,70,129][j%5],w:88});
    }
    return result;
  }
  function across(x,y,len){
    if(x>W||x+len<0)return;
    rect(x,y-3,len,6,white);
    for(const dx of [x,x+len-7]){
      rect(dx,y-6,7,5,white);rect(dx,y+1,7,5,white);
    }
    if(player.x>x-3 && player.x<x+len+3 && Math.abs(player.y-y)<7)harm();
  }
  function spikes(side,age,delay=.57,hold=.32){
    const flip=side===2||side===3;
    const axis=side===1||side===3;
    const margin=boxPad();
    if(age<0||age>=delay+hold)return;
    if(age<delay){
      const depth=39;
      const x=axis?(flip?margin:W-margin-depth):margin;
      const y=axis?0:(flip?0:H-depth);
      const w=axis?depth:W-margin*2;
      const h=axis?H:depth;
      rect(x,y,w,h,'#550615');
      rect(x+2,y+2,w-4,h-4,'#200207');
      if(axis)rect(x+(flip?depth-2:0),0,2,H,red);
      else rect(x,y+(flip?depth-2:0),w,2,red);
      const midX=x+w/2,midY=y+h/2;
      rect(midX-2,midY-11,4,13,red);rect(midX-2,midY+5,4,4,red);
      rect(x,y+h-3,w*age/delay,3,'#ff3242');
    }else{
      const size=40*Math.min(1,(age-delay)*21,(delay+hold-age)*16);
      if(axis){
        for(let j=4;j<H;j+=12)across(flip?margin:W-margin-size,j,size);
      }else for(let x=margin+3;x<W-margin;x+=12)bone(x,flip?-5:H-size,size+5);
    }
  }
  function tunnel(start,duration,speed,space,reverse=false){
    const age=t-start;
    if(age<0||age>duration)return;
    for(let n=0;n*14<speed*duration;n++){
      const dx=age*speed-n*14;
      if(dx<0)break;
      if(dx>W)continue;
      const x=reverse?W-dx:dx;
      const center=87+37*Math.sin(n*.164)+10*Math.sin(n*.3);
      const half=space/2+3*Math.cos(n*.38);
      bone(x,-9,center-half+9);
      bone(x,center+half,H-center-half+9);
    }
  }
  function wheel(start,duration,turns){
    // Rotating beams have a constant angular velocity and a visible lead-in.
    for(let k=0;k<2;k++){
      beam('rot'+k,start,pi/4+k*pi/2,12,.86,duration,[200,87],turns*tau,true);
    }
  }
  // The finale uses the same heart speed, damage and clock as the other waves.
  const finale={
    barrage:4.6, orbit:8.5, spin:9.5, turn:2.6, escape:17.4,
    gates:[[200,87],[259,58],[201,116],[143,66],[210,111],[260,54],[200,87]],
    firstLead:.86, lead:.55, hold:.21, lastHold:.52
  };
  const gateStep=finale.lead+finale.hold;
  const finalLength=finale.escape+finale.firstLead+
    (finale.gates.length-1)*gateStep+finale.lastHold+.16;
  const finalCues=[
    [0,1,'뼈 틈을 따라가며 빨간 조준선을 피해!','이번이 마지막이야.'],
    [finale.barrage,2,'교차선에서 벗어나! 위아래도 조심해.','눈 돌리지 마.'],
    [finale.orbit,3,'원 안에서 광선 사이로 시계 방향 회전!','같이 돌아 볼까?'],
    [finale.spin+finale.turn-.65,3,'곧 반시계 방향으로 반전!','반대로.'],
    [finale.spin+finale.turn,3,'반시계 방향으로! 원이 좁아져.','따라오고 있어?'],
    [finale.spin+2*finale.turn-.65,3,'곧 시계 방향으로 한 번 더 반전!','한 번 더.'],
    [finale.spin+2*finale.turn,3,'시계 방향으로! 중심 가까이 돌아.','아직 안 끝났어.'],
    [finale.escape,4,'금색 칸으로! 뼈가 사라지면 다시 이동해.','일곱 번만 더.']
  ];
  function finalSignals(prev){
    for(const [at,n,hint,line] of finalCues){
      if(prev>at || t<=at)continue;
      $('#pattern-num').textContent='FINAL · '+n+'/4';
      $('#special').textContent=hint;
      $('#bubble').textContent=line;
      if(at)sound('change');
    }
  }
  function finalTunnel(){
    // Each column travels left with a fixed opening. There is always a traversable gap.
    for(let i=0;i<=93;i++){
      const x=W-300*t+12*i;
      if(x<boxPad()-6 || x>W-boxPad()+6)continue;
      const center=87+36*Math.sin(i*.132)+8*Math.sin(i*.24);
      const gap=27-6*i/93;
      bone(x,-6,center-gap+6);
      bone(x,center+gap,H-center-gap+6);
    }
    for(let j=0;j<3;j++)beam('lock'+j,.85+j*1.21,pi/2,21,.52,.22);
  }
  function finalOrbit(){
    const {orbit,spin,turn}=finale;
    const age=clamp(t-spin,0,turn*3);
    // Integrate the three constant speeds so the rays never teleport on reversal.
    const theta=2.55*Math.min(age,turn)-2.95*clamp(age-turn,0,turn)+3.38*Math.max(0,age-2*turn);
    const radius=86-30*age/(turn*3);
    const firing=t>=spin && t<spin+3*turn;
    const warning=[turn,turn*2].some(at=>age>=at-.65 && age<at);
    const direction=(age>=turn && age<2*turn?-1:1)*(warning?-1:1);
    const color=warning?gold:firing?red:'#ff9930';
    ctx.save();
    ctx.translate(200,87);
    ctx.beginPath();ctx.rect(-200,-87,W,H);ctx.arc(0,0,radius,0,tau);
    ctx.fillStyle=firing?'#59072080':'#5a18192b';ctx.fill('evenodd');
    ctx.beginPath();ctx.arc(0,0,radius,0,tau);
    ctx.strokeStyle=color;ctx.lineWidth=2;
    if(!firing)ctx.setLineDash([4,4]);
    ctx.stroke();
    ctx.restore();
    if(firing && Math.hypot(player.x-200,player.y-87)>radius)harm();
    for(let j=0;j<3;j++){
      beam('orbit'+j,orbit,theta+pi/6+j*tau/3,13,spin-orbit,turn*3,[200,87],0,false,j===0);
    }
    // Keep the advance warning readable even as a beam passes behind it.
    for(const side of [-1,1]){
      ctx.save();ctx.translate(200+side*131,87);ctx.scale(1,direction*side);
      rect(-12,-10,24,20,'#090006');
      for(let i=0;i<5;i++){
        rect(i*2-9,i*2-4,4,3,color);rect(5-i*2,i*2-4,4,3,color);
      }
      ctx.restore();
    }
  }
  function finalGates(){
    const {escape,firstLead,hold,lead,gates,lastHold}=finale;
    const age=t-escape;
    const first=firstLead+hold;
    const i=age<first?0:1+Math.min(gates.length-2,Math.floor((age-first)/gateStep));
    const elapsed=i===0?age:age-first-(i-1)*gateStep;
    const charge=i===0?firstLead:lead;
    const last=i===gates.length-1;
    if(elapsed>=charge+(last?lastHold:hold))return;
    const [x,y]=gates[i], half=26-i;
    const left=x-half,right=x+half,top=y-half,bottom=y+half;
    const firing=elapsed>=charge;
    const tag=(firing?'shut':'mark')+i;
    if(!warmed.has(tag)){
      warmed.add(tag);
      sound(firing?'gravity':'charge');
      if(!firing)$('#bubble').textContent=last?'거기서 버텨!':(gates.length-i)+'…';
    }
    const edge=boxPad();
    const fill=firing?'#570919':'#2c0610';
    rect(edge,0,left-edge,H,fill);rect(right,0,W-edge-right,H,fill);
    rect(left,0,half*2,top,fill);rect(left,bottom,half*2,H-bottom,fill);
    if(firing){
      const ink=reduce?'#a26b76':'#f1b9bb';
      for(let bx=edge+5;bx<W-edge;bx+=12){
        if(bx<left || bx>right)drawBone(bx,0,H,ink);
        else {drawBone(bx,0,top,ink);drawBone(bx,bottom,H-bottom,ink);}
      }
      rect(left,top,2*half,2*half,'#000');
      // A single exact boundary also covers seams between bone columns.
      if(Math.abs(player.x-x)>half-3 || Math.abs(player.y-y)>half-3)harm();
    }else{
      for(let bx=edge;bx<W-edge;bx+=12){
        if(bx<left||bx>right){
          rect(bx,0,4,10,red);rect(bx,H-10,4,10,red);
        }else{rect(bx,top-10,4,10,red);rect(bx,bottom,4,10,red);}
      }
      const r=half+18*(1-elapsed/charge);
      for(const dx of [-1,1])for(const dy of [-1,1]){
        rect(x+dx*r-2,y+dy*r-2,4,4,red);
      }
    }
    rect(left,top,2*half,2,gold);rect(left,bottom-2,2*half,2,gold);
    rect(left,top,2,2*half,gold);rect(right-2,top,2,2*half,gold);
    if(!firing)rect(left,top-5,2*half*(1-elapsed/charge),3,gold);
  }
  function finalAttack(){
    if(t<finale.barrage)finalTunnel();
    else if(t<finale.orbit){
      for(let k=0;k<3;k++)spikes(k%2?0:2,t-finale.barrage-k*1.28,.64,.43);
      for(let j=0;j<6;j++){
        const start=finale.barrage+j*.64;
        const angle=pi*[0,.25,.125,.375,0,.25][j];
        beam('crossA'+j,start,angle,20,.43,.18);
        beam('crossB'+j,start,angle+pi/2,20,.43,.18,null,0,false,false);
      }
    }else if(t<finale.escape)finalOrbit();
    else finalGates();
  }


  function attacks(){
    const m=boxPad();
    if(m){
      rect(0,0,m,H,'#030509');rect(W-m,0,m,H,'#030509');
      rect(m-2,0,2,H,white);rect(W-m,0,2,H,white);
    }
    switch(wave){
      case 0:
        spikes(0,t,.75,.29);
        beam('aim',.96,pi/2,19,.64,.31);
        tunnel(1.38,3.2,227,73,true);
        for(let j=0;j<3;j++){
          const a=j===0?pi/4:j===1?0:-pi/4;
          beam('l'+j,4.35+j*.89,a,18,.55,.28);
          beam('r'+j,4.35+j*.89,a+pi/2,18,.55,.28);
        }
        break;
      case 1:
        ledges().forEach(p=>{
          rect(p.x,p.y,p.w,6,'#bdffe0');rect(p.x+2,p.y+1,p.w-4,4,'#00190d');rect(p.x,p.y,p.w,2,'#4ef69b');
        });
        for(let j=0;j<12;j++){
          const x=368+j*143-t*bridgeSpeed;
          for(let k=-1;k<=1;k++)bone(x+k*15,128,60);
          if(j%3===0)bone(x+88,-6,55);
        }
        beam('b1',3.04,pi/2,18,.66,.25);
        beam('b2',6.03,pi/2,18,.58,.28);
        break;
      case 2:
        for(let j=0;j<7;j++){
          const x=-10+(t-j*1.01)*245;
          bone(x,-10,H+20,true);
          bone(x-96,j%2?62:-12,129);
          bone(x-114,j%2?62:-12,129);
        }
        break;
      case 3:
        tunnel(0,3.68,248,58);
        tunnel(3.81,3.99,272,56,true);
        break;
      case 4:
        for(let j=0;j<6;j++){
          const x=410-(t-j*1.24)*252;
          bone(x,137,52);bone(x+16,141,48);
          bone(x+143,-10,H+20,true);
          if(j===2||j===4)bone(x+34,142,50);
        }
        break;
      case 5:
        for(let j=0;j<10;j++){
          const a=[0,.25,.125,.375][j%4]*pi;
          const start=.12+j*.795;
          beam('a'+j,start,a,17,.49,.24);
          beam('b'+j,start,a+pi/2,17,.49,.24);
        }
        break;
      case 6:
        for(let j=0;j<9;j++){
          const y=-44+(t-j*.83)*165;
          for(let k=0;k<8;k++)bone(24+k*50+Math.sin(j*2.1+k)*17,y,33);
        }
        for(let j=0;j<9;j++){
          const x=(t-.25-j*.795)*229;
          across(j%2?W-x:x-72,[82,127,48,109][j%4],72);
        }
        for(let j=0;j<3;j++)beam('v'+j,1.04+j*2.3,pi/2,16,.62,.23);
        break;
      case 7:
        spikes(gravity(),t%slamDelay,.62,.32);
        break;
      case 8:
        wheel(.18,6.2,1.55);
        break;
      case 9:
        finalAttack();
        break;
    }
  }

  function startWave(){
    wave=hits;
    length=[7.12,7.86,7.77,7.85,7.94,8.08,8.08,8.04,7.48,finalLength][wave];
    t=caught=cooldown=0; invincible=.3; warmed=new Set();aimPoints={};
    player.x=200;player.y=wave===1?127:isBlue()?floor:87;player.vy=0;player.ledge=wave===1;player.dir=0;
    player.slamJumped=false;
    state('dodge','',isBlue()?'← → 이동 · ↑ / 터치 점프':'방향키 / WASD 또는 화면을 드래그해서 회피');
    if(wave===7)$('#help').textContent='벽 반대 방향 · ↑ · Space · 터치로 점프';
    $('#pattern-num').textContent='HARD · '+pad(wave+1);
    $('#pattern').textContent=patterns[wave][0];
    $('#bubble').textContent=chatter[wave];
    $('#special').textContent=patterns[wave][1];
    $('#field').style.touchAction='none';
    sound('wave');
  }
  function move(dt){
    const p=player, x=p.x,y=p.y;
    const dx=pointer?pointer.x-x:+keys.has('right')-keys.has('left');
    const dy=pointer?pointer.y-y:+keys.has('down')-keys.has('up');
    const margin=boxPad();
    if(isBlue()){
      const dir=gravity(), side=dir%2, g=dir>1?-1:1;
      const axis=side?'x':'y', other=side?'y':'x';
      const wall=side?(g>0?W-margin-8:margin+8):(g>0?floor:8);
      if(dir!==p.dir){
        p.dir=dir;p.vy=g*895;p.ledge=false;p.slamJumped=false;
        sound('gravity');
      }
      // A press during the forced flight belongs to this wall until contact.
      const slam=wave===7;
      const wantsJump=slam ? !p.slamJumped && (jump || keys.has(awayFromWall[dir])) : jump;
      const grounded=p.ledge || Math.abs(p[axis]-wall)<.1;
      jump=slam && wantsJump && !grounded;
      if(wantsJump && grounded){
        p.vy=-(slam?343:jumpSpeed)*g;p.ledge=false;
        if(slam)p.slamJumped=true;
        sound('jump');
      }
      if(p.ledge)p.x-=bridgeSpeed*dt;
      p.ledge=false;
      // Extend only the rebound so a jump on contact clears the retracting spikes.
      p.vy+=(slam && p.slamJumped?620:945)*g*dt;
      const d=side?dy:dx;
      p[other]+=pointer?clamp(d,-dt*195,dt*195):d*dt*195;
      p[axis]+=p.vy*dt;
      if(wave===1 && p.vy>=0)for(const step of ledges()){
        if(p.x>=step.x-3 && p.x<=step.x+step.w+3 && y<=step.y-7 && p.y>=step.y-7){
          p.y=step.y-7;p.vy=0;p.ledge=true;break;
        }
      }
      if((p[axis]-wall)*g>=0){p[axis]=wall;p.vy=0;}
    }else{
      const len=Math.hypot(dx,dy)||1;
      const speed=pointer?Math.min(len,195*dt):195*dt;
      p.x+=dx/len*speed;p.y+=dy/len*speed;
    }
    p.x=clamp(p.x,margin+8,W-margin-8);p.y=clamp(p.y,8,floor);
    p.moving=Math.hypot(x-p.x,y-p.y)>.025;
  }

  function update(dt){
    if(kr>0 && !['lost','win'].includes(mode)){
      poisonClock+=dt;
      if(poisonClock>=(kr>14?.064:kr>6?.105:.185)){poisonClock=0;kr--;hp=Math.max(1,hp-1);hud();}
    }
    if(mode==='resolve'){
      wait-=dt;
      if(wait<=0)next();
    }else if(mode==='dodge'){
      const prev=t;
      cooldown-=dt;invincible-=dt;t+=dt;
      if(wave===0 && prev<1.07 && t>=1.07){
        $('#special').textContent='빨간 하트! 뼈 사이를 지나 광선을 피해!';
        $('#help').textContent='방향키 / WASD 또는 드래그로 이동';
        sound('change');
      }
      if(wave===9)finalSignals(prev);
      move(dt);ctx.clearRect(0,0,W,H);attacks();
      if(mode!=='dodge'){ctx.clearRect(0,0,W,H);return;}
      if(cooldown>.033 && !reduce)rect(0,0,W,H,'#c412232f');
      heart(player.x,player.y,cooldown>.025?'#ffbbbd':isBlue()?'#387bff':red);
      $('#time-left').style.transform='scaleX('+Math.max(0,1-t/length)+')';
      if(t>=length)menu(caught?'* 샌즈가 네 반응을 살핀다.\n* 이제 반격할 차례다.':'* 한 번도 맞지 않았다!\n* 반격할 차례다.');
    }
  }
  function loop(now){
    if(!dlg.open)return;
    let dt=Math.min(.08,(now-last)/1000);
    last=now;
    while(dt>0 && !pause && !mixDialog.open){const step=Math.min(dt,1/90);update(step);dt-=step;}
    frame=requestAnimationFrame(loop);
  }
  function togglePause(){
    if(mode!=='dodge')return;
    pause=!pause;clearInput();last=performance.now();
    $('#freeze').textContent=pause?'▶':'Ⅱ';
    $('#freeze').setAttribute('aria-label',pause?'계속하기':'일시 정지');
    $('#message').textContent=pause?'* 잠시 쉬는 중.':'';
    $('#message').classList.toggle('paused',pause);
    $('#special').disabled=!pause;
    if(pause){$('#special').dataset.hint=$('#special').textContent;$('#special').textContent='계속하기  ▶';}
    else $('#special').textContent=$('#special').dataset.hint;
    bare();
  }
  $('#freeze').onclick=togglePause;
  const back=()=>{menu();sound('back');};
  function confirm(){
    if(pause){togglePause();return;}
    if(mode==='intro'){musicSwitch(true);startWave();}
    else if(mode==='menu')act(index);
    else if(mode==='options') options[choice][1]();
    else if(mode==='lost')setup();
    else if(mode==='win')dlg.close();
  }
  $('#special').onclick=()=>mode==='options'?back():confirm();
  const directions={arrowleft:'left',a:'left',arrowright:'right',d:'right',arrowup:'up',w:'up',arrowdown:'down',s:'down'};
  dlg.addEventListener('keydown',e=>{
    const k=e.key.toLowerCase(), dir=directions[k];
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(k==='m'&&!e.repeat){e.preventDefault();$('#battle-track').click();bare();return;}
    if(k==='escape'||k==='x'){
      e.preventDefault();
      if(!e.repeat){
        if(mode==='options')back();
        else if(mode==='dodge' && !pause)togglePause();
        else dlg.close();
      }
      return;
    }
    if(k==='p'){e.preventDefault();if(!e.repeat)togglePause();return;}
    if(dir){
      e.preventDefault(); if(pause)return;
      if(mode==='dodge'){
        if(!e.repeat && (dir==='up'||(wave===7 && dir===awayFromWall[gravity()])))jump=true;
        keys.add(dir);
      }else if(mode==='menu'||mode==='options'){
        const d=['left','up'].includes(dir)?-1:1;
        bare();
        if(mode==='menu')select(index+d);else highlight(choice+d);
        sound('move');
      }
    }else if(['enter','z',' '].includes(k)){
      if(e.target.closest('button,a') && k!=='z')return;
      e.preventDefault();
      if(!e.repeat){
        if(mode==='dodge'&&!pause&&isBlue())jump=true;
        else confirm();
      }
    }
  });
  window.addEventListener('keyup',e=>keys.delete(directions[e.key.toLowerCase()]));
  function hide(){clearInput();if(active()&&mode==='dodge')togglePause();}
  window.addEventListener('blur',hide);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();});
  function target(e){
    const b=canvas.getBoundingClientRect();
    pointer={id:e.pointerId,x:(e.clientX-b.left)*W/b.width,y:(e.clientY-b.top)*H/b.height};
  }
  canvas.onpointerdown=e=>{
    if(!active()||mode!=='dodge')return;
    canvas.setPointerCapture(e.pointerId);target(e);jump=true;
  };
  canvas.onpointermove=e=>{if(pointer?.id===e.pointerId)target(e);};
  canvas.onlostpointercapture=()=>{pointer=null;};
  if(location.hash==='#duel')open();
})();
