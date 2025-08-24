// v3: robust routing + centered home + orange/yellow theme + koala UI
const $ = (q)=>document.querySelector(q);
const view = $('#view');
const tabs = ['home','quiz','history','settings'];

let DATA=[], order=[], qi=0, correct=0, curChoices=[], settings, session;

function loadSettings(){
  settings = JSON.parse(localStorage.getItem('kj_settings')||'{}');
  settings.tts = settings.tts ?? true;
  settings.rate = settings.rate ?? 0.95;
  settings.sfx = settings.sfx ?? true;
}
function saveSettings(){ localStorage.setItem('kj_settings', JSON.stringify(settings)); }

async function loadData(){
  if(DATA.length) return;
  const res = await fetch('./greetings.json');
  DATA = await res.json();
}

function setActiveTab(name){ tabs.forEach(t=>$('#tab-'+t)?.classList.toggle('active',t===name)); }

function ensureHash(){ if(!location.hash) { location.hash = '#home'; } }

function route(){
  ensureHash();
  const hash = location.hash.replace('#','') || 'home';
  setActiveTab(hash);
  if(hash==='home') return renderHome();
  if(hash==='quiz') return renderQuiz();
  if(hash==='history') return renderHistory();
  if(hash==='settings') return renderSettings();
  renderHome();
}

// ------------ HOME --------------
function renderHome(){
  view.innerHTML = `
    <section class="center">
      <div>
        <div class="hero">
          <img src="assets/koala.svg" alt="koala" class="ko">
          <div>
            <div class="badge-koala">
              <img src="assets/koala.svg" alt="" width="20" height="20"> Koala Nihongo
            </div>
            <h2 style="margin:8px 0 0">あいさつクイズ 30</h2>
            <p class="small" style="margin:6px 0 0">英語 → 日本語の4択で練習。スコアは端末に保存されます。</p>
          </div>
        </div>
        <div class="menu center">
          <a class="btn primary" href="#quiz">▶ クイズを始める</a>
          <a class="btn" href="#history">📊 成績を見る</a>
          <a class="btn" href="#settings">⚙️ 設定</a>
          <button class="btn" id="enableAudio">🔊 音を有効にする</button>
        </div>
      </div>
    </section>
  `;
  $('#enableAudio').addEventListener('click', ()=>{
    // perform a tiny silent synth and unlock WebAudio on mobile
    if('speechSynthesis' in window){
      const u = new SpeechSynthesisUtterance('Ready');
      u.lang = 'en-US'; u.volume = 0; // silent
      speechSynthesis.speak(u);
    }
    settings.sfx = true; saveSettings();
    alert('音を有効化しました。');
  });
}

// ---------- QUIZ ---------------
function shuffle(a){ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]] } return a; }
function sampleChoices(idx){
  const pool = DATA.map((d,i)=>({ja:d.ja, i})).filter(x=>x.i!==idx);
  shuffle(pool);
  const arr = [ {ja:DATA[idx].ja, i:idx}, ...pool.slice(0,3) ];
  return shuffle(arr);
}
function nowISO(){ return new Date().toISOString(); }

async function renderQuiz(){
  await loadData();
  order = Array.from({length:DATA.length}, (_,i)=>i); shuffle(order);
  qi=0; correct=0;
  session = { total: DATA.length, started: nowISO(), correct: 0 };
  view.innerHTML = `
    <section class="row">
      <div class="small">進捗: <b id="progress">1/${DATA.length}</b></div>
      <div class="small">正解: <b id="score">0</b></div>
      <div class="small k-badge">
        <label><input id="tts" type="checkbox"${settings.tts?' checked':''}> 🔊 朗読</label>
        <span class="sfx"><label><input id="sfx" type="checkbox"${settings.sfx?' checked':''}> 🎵 効果音</label></span>
        <span style="margin-left:6px">速度 <input id="rate" type="range" min="0.7" max="1.3" step="0.05" value="${settings.rate}"></span>
      </div>
    </section>
    <section class="card" style="margin-top:10px">
      <div class="prompt" id="prompt">…</div>
      <div class="sub" id="sub"></div>
      <div class="small" style="margin-top:8px;">
        <button class="btn" id="speakEN">🔊 EN 読み上げ</button>
      </div>
    </section>
    <section class="grid">
      <button class="choice" id="ch0"></button>
      <button class="choice" id="ch1"></button>
      <button class="choice" id="ch2"></button>
      <button class="choice" id="ch3"></button>
    </section>
    <div class="center"><a class="btn" id="nextBtn">次へ ▶</a></div>
  `;
  $('#tts').addEventListener('change', e=>{ settings.tts = e.target.checked; saveSettings(); });
  $('#sfx').addEventListener('change', e=>{ settings.sfx = e.target.checked; saveSettings(); });
  $('#rate').addEventListener('input', e=>{ settings.rate = Number(e.target.value); saveSettings(); });
  for(let k=0;k<4;k++){ $('#ch'+k).addEventListener('click', ()=>choose(k)); }
  $('#nextBtn').addEventListener('click', nextQ);
  $('#speakEN').addEventListener('click', ()=>speakEN($('#prompt').textContent));
  drawQ();
}

function speakEN(text){
  try{
    if(!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US'; u.rate = settings.rate;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }catch(e){}
}
function speakJA(text){
  try{
    if(!settings.tts || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP'; u.rate = settings.rate;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }catch(e){}
}

// lightweight SFX using WebAudio oscillator (no external files)
let audioCtx=null;
function playSFX(ok=true){
  if(!settings.sfx) return;
  try{
    if(!audioCtx){ audioCtx = new (window.AudioContext||window.webkitAudioContext)(); }
    const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
    o.type='sine'; o.frequency.value = ok ? 880 : 180;
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.2, audioCtx.currentTime+0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime+0.2);
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime+0.22);
    if(!ok){
      // add a second lower tone
      const o2 = audioCtx.createOscillator(); const g2 = audioCtx.createGain();
      o2.type='square'; o2.frequency.value = 120; g2.gain.setValueAtTime(0.0001,audioCtx.currentTime);
      g2.gain.exponentialRampToValueAtTime(0.15,audioCtx.currentTime+0.02);
      g2.gain.exponentialRampToValueAtTime(0.0001,audioCtx.currentTime+0.25);
      o2.connect(g2).connect(audioCtx.destination); o2.start(); o2.stop(audioCtx.currentTime+0.27);
    }
  }catch(e){}
}

function drawQ(){
  const idx = order[qi];
  const q = DATA[idx];
  curChoices = sampleChoices(idx);
  // Card: EN only
  $('#prompt').textContent = q.en;
  $('#sub').textContent = ''; // keep empty per requirement
  for(let k=0;k<4;k++){
    const b = $('#ch'+k);
    b.textContent = curChoices[k].ja; // choices as JA only
    b.disabled=false; b.classList.remove('correct','wrong');
  }
  $('#progress').textContent = `${qi+1}/${DATA.length}`;
  $('#score').textContent = `${correct}`;
}

function choose(k){
  const idxCorrect = order[qi];
  const is = curChoices[k].i === idxCorrect;
  if(is){ correct++; $('#ch'+k).classList.add('correct'); playSFX(true); speakJA(DATA[idxCorrect].ja); }
  else{
    $('#ch'+k).classList.add('wrong'); playSFX(false);
    const good = curChoices.findIndex(c=>c.i===idxCorrect);
    if(good>=0) $('#ch'+good).classList.add('correct');
  }
  for(let t=0;t<4;t++){ $('#ch'+t).disabled=true; }
  $('#score').textContent = `${correct}`;
}

function nextQ(){
  if(qi<DATA.length-1){ qi++; drawQ(); }
  else{
    const acc = Math.round(correct/DATA.length*100);
    const item = {mode:'greetings-30', started: session?.started || nowISO(), finished: nowISO(), total: DATA.length, correct, accuracy: acc};
    const arr = JSON.parse(localStorage.getItem('kj_history')||'[]'); arr.unshift(item);
    localStorage.setItem('kj_history', JSON.stringify(arr));
    location.hash = '#history';
  }
}

// --------- HISTORY ----------
function renderHistory(){
  const arr = JSON.parse(localStorage.getItem('kj_history')||'[]');
  const rows = arr.map(r=>`<tr><td>${new Date(r.started).toLocaleString()}</td><td>${r.correct}/${r.total}</td><td>${r.accuracy}%</td></tr>`).join('') || `<tr><td colspan="3" class="small">まだ履歴がありません。</td></tr>`;
  view.innerHTML = `
    <section class="center">
      <div class="menu">
        <div class="badge-koala"><img src="assets/koala.svg" width="20" height="20" alt="">スコア履歴</div>
        <table class="table"><thead><tr><th>日時</th><th>スコア</th><th>正答率</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="center" style="gap:10px;margin-top:8px">
          <button class="btn" id="export">CSVエクスポート</button>
          <button class="btn" id="clear">履歴クリア</button>
        </div>
      </div>
    </section>
  `;
  $('#export').addEventListener('click', exportCSV);
  $('#clear').addEventListener('click', ()=>{ if(confirm('履歴を削除しますか？')){ localStorage.removeItem('kj_history'); renderHistory(); } });
}
function exportCSV(){
  const arr = JSON.parse(localStorage.getItem('kj_history')||'[]'); if(!arr.length){ alert('履歴がありません'); return; }
  const header=['started','correct','total','accuracy']; const lines=[header.join(',')].concat(arr.map(r=>header.map(k=>r[k]).join(',')));
  const blob = new Blob([lines.join('\n')], {type:'text/csv'}); const url = URL.createObjectURL(blob);
  const a=document.createElement('a'); a.href=url; a.download='koala_history.csv'; a.click(); URL.revokeObjectURL(url);
}

// -------- SETTINGS ----------
function renderSettings(){
  loadSettings();
  view.innerHTML = `
    <section class="center">
      <div class="menu">
        <div class="badge-koala"><img src="assets/koala.svg" width="20" height="20" alt="">設定</div>
        <label class="btn"><input type="checkbox" id="tts" ${settings.tts?'checked':''}> 🔊 日本語読み上げ</label>
        <label class="btn"><input type="checkbox" id="sfx" ${settings.sfx?'checked':''}> 🎵 効果音</label>
        <div class="btn">速度 <input id="rate" type="range" min="0.7" max="1.3" step="0.05" value="${settings.rate}"></div>
        <small class="small">※ ホーム画面で「音を有効にする」を押すとモバイルでも確実に鳴ります。</small>
        <div class="btn">アイコン画像：<code>assets/koala.svg</code> を上書きすると変更できます。</div>
        <button class="btn" id="reset">学習データ初期化</button>
      </div>
    </section>
  `;
  $('#tts').addEventListener('change', e=>{ settings.tts = e.target.checked; saveSettings(); });
  $('#sfx').addEventListener('change', e=>{ settings.sfx = e.target.checked; saveSettings(); });
  $('#rate').addEventListener('input', e=>{ settings.rate = Number(e.target.value); saveSettings(); });
  $('#reset').addEventListener('click', ()=>{ if(confirm('履歴と設定を削除しますか？')){ localStorage.clear(); alert('削除しました'); } });
}

// ---------- init ----------
window.addEventListener('hashchange', route);
document.addEventListener('DOMContentLoaded', ()=>{ loadSettings(); route(); });
window.addEventListener('load', ()=>{ // safety
  if(!view.innerHTML) route();
});

// PWA
if('serviceWorker' in navigator){ navigator.serviceWorker.register('./sw.js').catch(()=>{}); }
