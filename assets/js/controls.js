(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const read = key => { try { return localStorage.getItem('mp.' + key); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem('mp.' + key, value); } catch {} };

  // Original synthesized samples. A short, low-rate mono buffer keeps each cue crisp.
  const effects = $('#effects'), bank=new Map(), liveSounds=new Set();
  let context, enabled = read('effects') !== 'off';
  effects.setAttribute('aria-pressed',String(enabled));
  const rate=22050;
  function makeSample(name){
    const mix=new Float32Array(rate*1.6);
    let end=0, seed=19097;
    function voice(wave,from,to,ms,amp,at=0,decay=1.3){
      const offset=Math.round(at*rate/1000),len=Math.round(ms*rate/1000);
      let phase=0, random=0;
      end=Math.max(end,offset+len);
      for(let i=0;i<len;i++){
        const t=i/len, hz=from*Math.pow(to/from,t);
        phase+=hz/rate;
        if(phase>=1){
          phase-=1;
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          random=seed/2147483648-1;
        }
        const v=wave==='noise'?random:wave==='tri'?4*Math.abs(phase-.5)-1:
          wave==='pulse'?(phase<.25?1:-1/3):wave==='saw'?phase*2-1:(phase<.5?1:-1);
        mix[offset+i]+=amp*v*Math.min(1,i/28)*Math.pow(1-t,decay);
      }
    }
    function riff(notes,step,len,amp){
      notes.forEach((hz,i)=>{
        voice('pulse',hz,hz,len,amp,i*step);
        voice('tri',hz/2,hz/2,len*1.25,amp*.6,i*step);
      });
    }
    switch(name){
      case 'move':
        voice('pulse',980,1260,34,.15);
        voice('tri',490,390,43,.09);
        break;
      case 'ok': riff([554,831],34,65,.17);break;
      case 'back': riff([659,415],38,75,.14);break;
      case 'encounter':
        [0,135].forEach(at=>{
          voice('tri',195,53,145,.32,at);
          voice('noise',3600,260,55,.12,at);
        });
        riff([330,494,659],60,90,.11);break;
      case 'wave':voice('pulse',277,554,105,.12);voice('tri',139,277,122,.15);break;
      case 'jump':voice('tri',250,910,120,.18);voice('pulse',505,1460,86,.05);break;
      case 'change':riff([554,831,1109],34,75,.13);break;
      case 'swipe':
        voice('noise',1100,12200,122,.21);
        voice('saw',1320,107,160,.14);
        voice('tri',650,80,190,.17,18);
        voice('pulse',487,256,127,.09,135);
        break;
      case 'damage':
        voice('noise',9200,1300,78,.19);
        voice('square',227,68,89,.105);
        voice('tri',138,49,100,.19);
        break;
      case 'heal':
        riff([523,659,784,1047,1319],54,165,.14);
        voice('tri',262,523,385,.1);
        voice('pulse',1568,1568,215,.065,272);break;
      case 'gravity':
        voice('saw',784,60,154,.13);
        voice('noise',5500,280,157,.2,85);
        voice('tri',158,38,220,.28,72);break;
      case 'charge':
        voice('pulse',184,1120,307,.075,0,.5);
        voice('tri',153,898,307,.10);
        voice('noise',700,8500,285,.055);break;
      case 'fire':
        voice('noise',13600,320,357,.235);
        voice('saw',640,58,285,.12);
        voice('square',252,43,244,.10);
        voice('tri',137,35,395,.20,12);break;
      case 'win':riff([392,494,587,784,988,1175,1568],83,272,.16);break;
      case 'lost':
        voice('noise',8600,300,126,.22);
        voice('pulse',930,149,173,.16);
        riff([440,370,294,196,110],143,280,.145);break;
      default: return;
    }
    const buffer=context.createBuffer(1,end,rate);
    buffer.copyToChannel(mix.subarray(0,end),0);
    bank.set(name,buffer);
    return buffer;
  }
  function cue(name){
    if(!enabled || !window.AudioContext)return;
    try{
      context ||= new AudioContext();
      if(context.state==='suspended')context.resume().catch(()=>{});
      const buffer=bank.get(name)||makeSample(name);
      if(!buffer)return;
      const source=context.createBufferSource();
      source.buffer=buffer;
      if(!fxGain){
        fxGain=context.createGain();
        fxGain.gain.value=levels.effects/100;
        fxGain.connect(context.destination);
      }
      source.connect(fxGain);
      source.onended=()=>liveSounds.delete(source);
      liveSounds.add(source);
      source.start();
    }catch{ /* Music and navigation remain available without Web Audio. */ }
  }
  function setEffects(on){
    enabled=on;
    effects.setAttribute('aria-pressed',String(enabled));
    $('label[for="mix-effects"]').textContent=enabled?'효과음':'효과음 (꺼짐)';
    if(!enabled)liveSounds.forEach(node=>node.stop());
  }
  effects.onclick=()=>{
    if(!enabled && !levels.effects)adjust($('#mix-effects'),75);
    else {
      setEffects(!enabled);
      write('effects',enabled?'on':'off');
      syncVolume?.postMessage(['mute-effects',!enabled]);
    }
    if(enabled)cue('ok');
  };

  // The record is separate from the effects switch. No third-party requests until play.
  const record = $('#record'), music = $('#music'), stream = $('#stream');
  const audio = $('#audio'), status = $('#music-status'), file = $('#music-file');
  let objectURL = '';
  const standalone = new URLSearchParams(location.search).get('player') === '1';
  const detach = $('#detach');
  detach.onclick = e => {
    e.preventDefault();
    const win = window.open(detach.href, 'monkeyPatchRecord', 'popup,width=440,height=590');
    if (win) { power(false); win.focus(); }
    else status.textContent = '별도 창을 열려면 팝업을 허용해 주세요.';
  };
  function power(on) {
    music.hidden = !on;
    if (standalone) record.lastElementChild.textContent = on ? '음악 끄기' : '음악 켜기';
    record.setAttribute('aria-expanded', String(on));
    record.setAttribute('aria-label', on ? 'Undertale OST 끄기' : 'Undertale OST 켜기');
    recordWidget=null;
    if (!on) {
      yt=undefined; audio.pause();
      stream.replaceChildren();
      return;
    }
    if (objectURL) {
      audio.hidden = false;
      audio.play().catch(() => { status.textContent = '아래 재생 버튼을 눌러 주세요.'; });
      return;
    }
    const offline = location.protocol === 'file:';
    const frame = document.createElement('iframe');
    frame.title = 'Toby Fox — Undertale';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    if(offline){
      frame.className='soundcloud';
      status.textContent='음악을 불러오는 중…';
      stream.replaceChildren(frame);
      loadAPI().then(Widget=>{
        if(!frame.isConnected)return;
        frame.src=cloudURL('226900040');
        const w=Widget(frame);
        w.bind(Widget.Events.READY,()=>{
          if(!frame.isConnected)return;
          recordWidget=w;
          w.setVolume(levels.music);
          if(!music.hidden)w.play();
          status.textContent='소리 설정은 V · 재생되지 않으면 ▶를 눌러 주세요.';
        });
        w.bind(Widget.Events.FINISH,()=>{
          if(frame.isConnected && !music.hidden){w.seekTo(0);w.play();}
        });
        w.bind(Widget.Events.ERROR,()=>{if(frame.isConnected)status.textContent='Bandcamp에서 듣거나 내 음원을 선택해 주세요.';});
      }).catch(()=>{if(frame.isConnected)status.textContent='Bandcamp에서 듣거나 내 음원을 선택해 주세요.';});
    }else{
      frame.src='https://www.youtube-nocookie.com/embed/1HIKNbnV8nw?loop=1&playlist=1HIKNbnV8nw&playsinline=1&enablejsapi=1';
      frame.className='youtube';
      stream.replaceChildren(frame);
      bindPlayer(frame,player=>{
        yt=player;
        yt.setVolume(levels.music);
        if(!music.hidden)yt.playVideo();
      });
      status.textContent='재생되지 않으면 ▶ 또는 Bandcamp를 눌러 주세요.';
    }
  }
  record.onclick = () => power(music.hidden);
  $('#music .close').onclick = () => { power(false); record.focus(); };
  $('#pick').onclick = () => file.click();
  file.onchange = () => {
    const track = file.files[0];
    if (!track) return;
    stream.replaceChildren();
    yt=undefined;
    if (objectURL) URL.revokeObjectURL(objectURL);
    objectURL = URL.createObjectURL(track);
    audio.src = objectURL;
    status.textContent = track.name;
    file.value = '';
    power(true);
  };

  // The normal player stays mounted when the YouTube controller is ready.
  // Local audio can resume at its precise playback position.
  let yt, suspended = null;
  function bindPlayer(frame,onReady){
    const connect = () => {
      if (!frame.isConnected || !window.YT?.Player) return;
      new YT.Player(frame,{host:'https://www.youtube-nocookie.com',events:{
        onReady(e){ if(frame.isConnected)onReady(e.target); }
      }});
    };
    if (window.YT?.Player) connect();
    else {
      window.onYouTubeIframeAPIReady=connect;
      if (!$('#mp-youtube-api')) {
        const script=document.createElement('script');
        script.src='https://www.youtube.com/iframe_api';
        script.id='mp-youtube-api';
        document.head.append(script);
      }
    }
  }
  function suspendNormal(){
    if(suspended || music.hidden)return;
    if(objectURL){
      suspended={kind:'local',play:!audio.paused};
      yt=undefined; audio.pause();
    }else if(recordWidget){
      const memo=suspended={kind:'cloud',play:true};
      recordWidget.isPaused(paused=>{memo.play=!paused;});
      recordWidget.pause();
    }else if(yt?.getPlayerState){
      const state=yt.getPlayerState();
      suspended={kind:'youtube',play:state!==2 && state!==0};
      yt.pauseVideo();
    }else{
      suspended={kind:'embed'};
      stream.replaceChildren();
    }
    music.hidden=true;
  }
  function restoreNormal(){
    const memo=suspended;
    suspended=null;
    if(!memo)return;
    music.hidden=false;
    if(memo.kind==='youtube' && yt?.playVideo){
      if(memo.play)yt.playVideo();
    }else if(memo.kind==='cloud' && recordWidget){
      if(memo.play)recordWidget.play();
    }else if(memo.kind==='local'){
      if(memo.play)audio.play().catch(()=>{status.textContent='▶ 버튼으로 이어 들을 수 있습니다.';});
    }else power(true);
  }

  const channel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('mp-soundtrack'):null;
  let fighting=false;
  if(standalone){
    channel?.addEventListener('message',e=>{
      if(e.data==='pause')suspendNormal();
      if(e.data==='resume')restoreNormal();
    });
  }
  // A public audio widget is created only while a battle is open.
  const track=$('#duel-bgm'), switcher=$('#battle-track'), picker=$('#duel-file');
  const mixer=$('#mixer'), sliders=[...mixer.querySelectorAll('input')];
  const levels={};
  let fxGain, recordWidget, battleWidget;
  const syncVolume=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('mp-mixer'):null;
  function setLevel(slider,value){
    const key=slider.id.slice(4);
    slider.value=value;
    const level=slider.valueAsNumber;
    levels[key]=level;
    slider.style.setProperty('--level',level+'%');
    slider.setAttribute('aria-valuetext',level+'%');
    slider.previousElementSibling.value=level+'%';
    if(key==='music'){
      audio.volume=level/100;
      recordWidget?.setVolume(level);
      yt?.setVolume?.(level);
    }else if(key==='battle'){
      if(track)track.volume=level/100;
      battleWidget?.setVolume(level);
    }else{
      setEffects(level>0 && read('effects')!=='off');
      if(fxGain)fxGain.gain.setTargetAtTime(level/100,context.currentTime,.008);
    }
  }
  function refreshLevels(){
    for(const slider of sliders){
      const stored=read(slider.id);
      setLevel(slider,stored===null?slider.defaultValue:stored);
    }
  }
  function adjust(slider,value){
    if(slider.id==='mix-effects')write('effects',value>0?'on':'off');
    setLevel(slider,value);
    write(slider.id,slider.value);
    syncVolume?.postMessage([slider.id,slider.value]);
  }
  refreshLevels();
  syncVolume?.addEventListener('message',({data})=>{
    if(data[0]==='mute-effects'){setEffects(!data[1]);return;}
    const slider=sliders.find(s=>s.id===data[0]);
    if(slider)setLevel(slider,data[1]);
  });
  window.addEventListener('pageshow',e=>{if(e.persisted)refreshLevels();});
  for(const slider of sliders){
    slider.oninput=()=>adjust(slider,slider.valueAsNumber);
    if(slider.id==='mix-effects')slider.onchange=()=>cue('move');
  }
  $('#mix-reset').onclick=()=>{
    sliders.forEach(s=>adjust(s,Number(s.defaultValue)));
    cue('ok');
  };
  $('#mix-close').onclick=$('#mix-done').onclick=()=>mixer.close();
  function openMixer(){
    if(mixer.open)return;
    window.dispatchEvent(new Event('open-mixer'));
    mixer.showModal();
    const key=$('#duel')?.open?'battle':'music';
    $('#mix-'+key).focus({preventScroll:true});
  }
  document.querySelectorAll('.open-mix').forEach(button=>button.onclick=openMixer);
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey || e.metaKey || e.altKey || e.isComposing)return;
    if(e.key.toLowerCase()==='v' && !e.repeat &&
        (mixer.open || !e.target.closest('input,textarea,select,[contenteditable]'))){
      e.preventDefault();
      if(mixer.open)mixer.close();else openMixer();
    }
    if(mixer.open)e.stopPropagation();
  },true);
  mixer.addEventListener('close',()=>{
    if($('#duel')?.open)$('.battle-body').focus({preventScroll:true});
  });
  let api;
  function loadAPI(){
    if(window.SC?.Widget)return Promise.resolve(window.SC.Widget);
    if(!api)api=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='https://w.soundcloud.com/player/api.js';
      script.onload=()=>window.SC?.Widget?resolve(window.SC.Widget):reject();
      script.onerror=()=>{script.remove();reject();};
      document.head.append(script);
    });
    return api.catch(error=>{api=null;throw error;});
  }
  function cloudURL(id){
    const params=new URLSearchParams({
      url:'https://api.soundcloud.com/tracks/'+id,auto_play:false,visual:false,
      color:'#ff982f',show_artwork:false,show_comments:false,show_reposts:false,
      show_teaser:false,buying:false,sharing:false,download:false
    });
    return 'https://w.soundcloud.com/player/?'+params;
  }
  if(track && !standalone){
    const root=$('#duel'), panel=$('#duel-stream'), slot=$('#cloud-player');
    let source=track.dataset.track || '', object='', enabled=true, waiting=false;
    let widget, generation=0, timer, ready=false, loading=false, failed=false;

    function paint(){
      switcher.disabled=!fighting;
      const label=failed?'음악 다시 연결':waiting?'전투 음악 재생':enabled?'전투 음악 끄기':'전투 음악 켜기';
      switcher.title=label+' (M)';
      switcher.setAttribute('aria-label',label);
      switcher.setAttribute('aria-pressed',String(enabled && fighting && !waiting && !failed));
      switcher.classList.toggle('needs-input',failed || waiting);
      switcher.textContent=failed?'↻ OST':waiting?'▶ OST':'OST';
      panel.hidden=!fighting || (!!source && !failed) || (!enabled && !widget && !failed);
      $('#cloud-error').hidden=!failed;
    }
    function stop(){
      generation++;
      clearTimeout(timer);
      waiting=ready=loading=failed=false;
      if(widget){
        widget.pause();
        widget=battleWidget=null;
      }
      slot.replaceChildren();
      track.pause();
      if(track.readyState)track.currentTime=0;
      paint();
    }
    function fail(id){
      if(id!==generation || !fighting)return;
      stop();
      failed=true;
      api=null;
      paint();
    }
    async function stream(){
      loading=true;
      const id=++generation;
      const live=()=>id===generation && fighting;
      timer=setTimeout(()=>fail(id),16000);
      try{
        const Widget=await loadAPI();
        if(!live())return;
        const frame=document.createElement('iframe');
        frame.title='MEGALOVANIA · Toby Fox · SoundCloud';
        frame.allow='autoplay; encrypted-media';
        frame.src=cloudURL('226899939');
        slot.replaceChildren(frame);
        const w=widget=Widget(frame);
        let played=false;
        w.bind(Widget.Events.READY,()=>{
          if(!live())return;
          clearTimeout(timer);
          ready=true;
          battleWidget=w;
          w.setVolume(levels.battle);
          w.getDuration(ms=>{if(ms>0 && ms<150000)fail(id);});
          if(enabled){
            timer=setTimeout(()=>{if(live() && enabled){waiting=true;paint();}},3500);
            w.play();
          }else w.pause();
        });
        w.bind(Widget.Events.PLAY,()=>{
          if(!live())return;
          clearTimeout(timer);
          ready=enabled=played=true;
          waiting=false;
          paint();
        });
        w.bind(Widget.Events.PAUSE,()=>{
          if(!live() || waiting)return;
          // Initial buffering can briefly report a pause before the first play.
          w.isPaused(paused=>{if(live() && paused && !waiting && played){enabled=false;paint();}});
        });

        w.bind(Widget.Events.FINISH,()=>{
          if(!live())return;
          played=false;
          enabled=true;
          w.seekTo(0);
          w.play();
        });
        w.bind(Widget.Events.ERROR,()=>fail(id));
      }catch{fail(id);}
    }
    function play(){
      if(!enabled || !fighting)return;
      waiting=failed=false;
      paint();
      if(!source){
        if(ready)widget.play();
        else if(!loading)stream();
        return;
      }
      const id=++generation;
      if(track.getAttribute('src')!==source)track.src=source;
      track.play().catch(err=>{
        if(id!==generation || !enabled)return;
        if(err.name!=='NotAllowedError')return fail(id);
        waiting=true;
        paint();
      });
    }
    root.addEventListener('keydown',e=>{
      if(waiting && ['Enter',' ','z'].includes(e.key) && !e.target.closest('button,a'))play();
    },true);
    $('#cloud-pick').onclick=()=>picker.click();
    picker.onchange=()=>{
      const file=picker.files[0];
      if(!file)return;
      stop();
      if(object)URL.revokeObjectURL(object);
      source=object=URL.createObjectURL(file);
      picker.value='';
      enabled=true;
      play();
      $('.battle-body').focus({preventScroll:true});
    };
    switcher.onclick=()=>{
      if(!fighting)return;
      if(waiting || failed || !enabled){
        enabled=true;
        play();
      }else{
        enabled=false;
        if(source){generation++;track.pause();}
        else if(!ready)stop();
        else {clearTimeout(timer);widget.pause();}
        paint();
      }
      $('.battle-body').focus({preventScroll:true});
    };
    function switchTrack(on){
      if(fighting===on){if(on && waiting)play();return;}
      fighting=on;
      if(on){
        suspendNormal();
        channel?.postMessage('pause');
        paint();
        play();
      }else{
        stop();
        restoreNormal();
        channel?.postMessage('resume');
      }
    }
    window.addEventListener('fight-music',e=>switchTrack(e.detail));
    window.addEventListener('pagehide',()=>{if(fighting){stop();channel?.postMessage('resume');}});
    window.addEventListener('pageshow',e=>{if(e.persisted && fighting){channel?.postMessage('pause');play();}});
    paint();
  }

  if (standalone) {
    document.title = 'Undertale · SeiKa';
    document.body.classList.add('player-only');
    const deck = document.createElement('main');
    deck.className = 'deck';
    deck.append(record, music);
    document.body.replaceChildren($('.symbols'),deck,mixer);
    power(true);
    document.addEventListener('keydown', e => {
      if (e.key.toLowerCase() === 'm' && !e.repeat && !e.ctrlKey && !e.metaKey) record.click();
      if (e.key === 'Escape') power(false);
    });
    return;
  }
  const links = [...document.querySelectorAll('.actions a')];
  const current = Math.max(0, links.findIndex(a => a.matches('.current,[aria-current]')));
  let selected = current;
  function select(index, keyboard = false) {
    const next = (index + links.length) % links.length;
    if (next !== selected && (keyboard || context)) cue('move');
    selected = next;
    links.forEach((a, i) => a.classList.toggle('chosen', i === selected));
    if (keyboard) {
      links[next].focus({preventScroll:true});
      links[next].scrollIntoView({block:'nearest'});
    }
  }
  select(current);
  links.forEach((a,index) => {
    a.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') select(index); });
    a.addEventListener('focus', () => select(index));
    a.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      select(index);
      cue('ok');
      const enter = () => {
        if (a.hash === '#categories' && $('#categories') && a.pathname === location.pathname) {
          location.hash = 'categories';
          $('#categories').scrollIntoView({block:'start'});
          $('#categories a')?.focus({preventScroll:true});
        } else location.assign(a.href);
      };
      if (enabled) setTimeout(enter, 90);
      else enter();
    });
  });
  const rows = '.row, .categories a, .categories summary, .cat-card';
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey ||
        e.target.closest('input, textarea, select, audio, [contenteditable], dialog') || $('dialog[open]')) return;
    const key = e.key;
    if (key.toLowerCase() === 'm' && !e.repeat) { record.click(); return; }
    if (key.toLowerCase() === 'b' && !e.repeat) { document.querySelector('[data-battle]')?.click(); return; }
    if (key === 'Escape') {
      if (!music.hidden) power(false);
      select(current, true);
      return;
    }
    if (e.target.closest('#music')) return;
    const inMenu = e.target.closest('.actions a');
    const idle = e.target === document.body || e.target === document.documentElement;
    const listItem = e.target.closest(rows);
    if (listItem && ['ArrowUp','ArrowDown'].includes(key)) {
      const candidates = [...listItem.parentElement.closest('.categories, .recent, #posts-container, .categories-grid, section').querySelectorAll(rows)]
        .filter(node => node.getClientRects().length);
      const next = candidates[candidates.indexOf(listItem) + (key === 'ArrowDown' ? 1 : -1)];
      e.preventDefault();
      if (next) { next.focus(); cue('move'); }
      else select(selected,true);
      return;
    }
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key)) {
      if (key === 'ArrowUp' || key === 'ArrowDown') {
        if (!inMenu && (!idle || scrollY > 50 || $('.post-body'))) return;
      }
      e.preventDefault();
      select(selected + (['ArrowLeft','ArrowUp'].includes(key) ? -1 : 1), true);
    } else if (key === 'Enter' && (idle || inMenu)) {
      e.preventDefault();
      if (!e.repeat) links[selected].click();
    }
  });
  if (location.hash === '#categories') $('#categories a')?.focus({preventScroll:true});

  window.addEventListener('battle-sound', e => cue(e.detail));
})();
