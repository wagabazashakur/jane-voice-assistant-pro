// Nakato Jane Voice Assistant — Fix loops + Voice controls + On-Demand API Key
// - Auto-listen OFF by default to prevent endless back-and-forth.
// - Echo guard: stop listening while speaking; cooldown before re-listening.
// - Voice settings: speak toggle, engine (browser/azure/off), choose browser voice,
//   Azure voice name, and optional uploaded sample (plays instead of TTS).

/**********************
 * Predefined Answers *
 **********************/
const canned = {
  'introduce yourself|who are you|who is jane|who is a waitress': `Good morning to you all. I am thankful and honored for the opportunity to be interviewed today by the panel from Pullman Resort Hotel Al Marjan Island. My name is Jane Nakato, and I bring with me over five years of experience as a waitress, most recently with Hilton Suites Jabal Omar in Makkah, Saudi Arabia.`,
  'tell us about yourself|about yourself|talk about yourself|describe yourself|background': `I began my hospitality career over five years ago with Hilton Suites Jabal Omar in Makkah, where I worked as a waitress from March 2018 to January 2024 in a very high demand and culturally diverse environment. During this time, I developed strong skills in guest relations, order accuracy, teamwork, and handling busy service periods with professionalism and grace. Working in a five star setting taught me the importance of attention to detail, anticipating guest needs, and ensuring every guest feels valued. I am excited about the opportunity to bring my international five star experience to your team.`,
  'what is your name|your name': `My name is Jane Nakato.`,
  'where are you from|origin|nationality|country': `I am currently staying in Abu Dhabi, UAE, and I am originally from Uganda.`,
  'availability|when can you join|start date|notice period': `If given the opportunity, I can join immediately or within 30 working days.`,
  'why do you want to work here|why us|why pullman': `I admire Pullman’s reputation for contemporary luxury and guest-centric service. With my five-star background at Hilton Jabal Omar, I can add value by delivering attentive, efficient service and elevating guest satisfaction.`,
  'strengths|what are your strengths': `Calm under pressure, attention to detail, and a warm, professional communication style. I prioritize accuracy and anticipate guest needs.`,
  'weakness|what is your weakness|areas to improve': `I used to take on too much during peak hours. I’ve improved by coordinating proactively with the team and using clear hand-offs, which maintains speed without compromising standards.`,
  'difficult guest|unhappy guest|complaint': `I apologize sincerely, provide a status update, and offer an appropriate gesture per policy—such as a complimentary beverage—then follow up proactively. This de-escalates the situation and restores trust.`,
  'busy shift|multitask|peak hours|handle pressure': `I prioritize by course timing and dietary needs, confirm orders, and communicate with kitchen and runners. I keep eye contact, note special requests, and do quick table resets to maintain flow.`,
  'upsell|upselling|sell more|recommend': `I suggest pairings based on preferences—like a signature mocktail with seafood—focused on enhancing the experience, never pressure.`,
  'food safety|allergies|haccp|cross contamination': `I verify allergens at order taking, mark them clearly, and follow HACCP and cross-contamination controls. I confirm with the kitchen and reassure the guest on delivery.`,
  'diversity|cultural sensitivity|culture': `Having served pilgrims and international travelers in Makkah, I’m attentive to cultural norms, privacy, and special requests, ensuring every guest feels respected.`,
  'salary|compensation|expected pay': `I’m open and flexible. I’d appreciate understanding the range for this role; my priority is the right fit and growth.`,
  'relocation|commute|move': `I’m currently in Abu Dhabi and open to relocating to Al Marjan Island. I can align my start date immediately or within 30 working days.`,
  'closing|any questions|final words|closing statement': `Thank you for your time. I’m excited about the possibility of contributing to Pullman Resort Hotel Al Marjan Island and delivering the warm, efficient, five-star service your guests expect.`
};

const audioMap = {
  'introduce yourself': 'audio/Nakato-janeMP3-enhanced-v2.wav',
  'what is your name': 'audio/Nakato-janeMP3-enhanced-v2.wav',
  'tell us about yourself': 'audio/Nakato-janeMP3-enhanced-v2.wav'
};

/******************
 * UI References  *
 ******************/
const chatEl   = document.getElementById('chat-container');
const listenEl = document.getElementById('listen-btn');
const stopEl   = document.getElementById('stop-btn');
const errorEl  = document.getElementById('error-message');
const typingEl = document.getElementById('typing');
const modal    = document.getElementById('settings-modal');
const btnTest  = document.getElementById('test-btn');
const btnSettings = document.getElementById('settings-btn');
const btnCloseSettings = document.getElementById('close-settings');
const btnSaveSettings  = document.getElementById('save-settings');
const btnClearSettings = document.getElementById('clear-settings');
const autoToggle = document.getElementById('auto-toggle');

/******************
 * State          *
 ******************/
let recognitionInstance = null;
let autoListenEnabled = false; // OFF by default to prevent loops
let isSpeaking = false;
let deafenUntil = 0;           // echo guard cooldown timestamp (ms)
let testRunning = false;

// Voice settings state
let speakEnabled = false;      // user toggle
let voiceEngine = 'browser';   // 'browser' | 'azure' | 'off'
let browserVoiceName = '';     // selected browser voice name
let azureVoiceName = 'en-US-AriaNeural';
let customSampleUrl = '';
let useCustomSample = false;

/******************
 * Helpers        *
 ******************/
function appendChat(role, text){
  const wrap = document.createElement('div');
  wrap.className = 'msg ' + role;
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = text;
  wrap.appendChild(bubble);
  chatEl.appendChild(wrap);
  chatEl.scrollTop = chatEl.scrollHeight;
}
function setTyping(v){ typingEl.classList.toggle('hidden', !v); }
function showError(msg){ errorEl.textContent = msg || ''; }

function handleMicError(){
  showError('Microphone access failed. Serve over https:// or http://localhost and allow mic permissions.');
}

function stopListening(){
  try{ recognitionInstance && recognitionInstance.abort(); }catch{}
  listenEl.textContent = 'Start Listening';
}
function startListening(){
  if(isSpeaking) return; // do not listen while speaking
  if(!recognitionInstance){
    recognitionInstance = initSpeechRecognition();
    if(!recognitionInstance) return;
  }
  navigator.mediaDevices.getUserMedia({audio:true}).then(stream=>{
    stream.getTracks().forEach(t=>t.stop());
    try{
      recognitionInstance.start();
      listenEl.textContent = 'Listening... (click Stop when done)';
    }catch{ /* ignore */ }
  }).catch(()=> handleMicError());
}

function playAudio(src, onended){
  isSpeaking = true;
  stopListening(); // echo guard
  const a = new Audio(src);
  a.onended = ()=>{
    isSpeaking = false;
    deafenUntil = Date.now() + 800; // small cooldown
    if(autoListenEnabled) startListening();
    if(onended) onended();
  };
  a.onerror = ()=>{
    isSpeaking = false;
    deafenUntil = Date.now() + 800;
    if(autoListenEnabled) startListening();
  };
  a.play().catch(()=>{
    isSpeaking = false;
    deafenUntil = Date.now() + 800;
    if(autoListenEnabled) startListening();
  });
}

function speakBrowser(text){
  if(voiceEngine === 'off' || !speakEnabled) return;
  if(!('speechSynthesis' in window)) return;
  isSpeaking = true;
  stopListening();
  const u = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices();
  let voice = voices.find(v=>v.name === browserVoiceName) ||
              voices.find(v=>v.lang && v.lang.startsWith('en')) ||
              voices[0];
  if(voice) u.voice = voice;
  u.rate = 0.95; u.pitch = 1.0;
  u.onend = ()=>{
    isSpeaking = false;
    deafenUntil = Date.now() + 800;
    if(autoListenEnabled) startListening();
  };
  try{ speechSynthesis.speak(u); }catch{
    isSpeaking = false;
    deafenUntil = Date.now() + 800;
    if(autoListenEnabled) startListening();
  }
}

/************************
 * Settings persistence *
 ************************/
function readLocal(k){ try{return localStorage.getItem(k)||'';}catch{ return ''; } }
function writeLocal(k,v){ try{ localStorage.setItem(k,v); }catch{} }
function clearLocal(k){ try{ localStorage.removeItem(k); }catch{} }

function getOpenAIKey(){ return readLocal('openai_api_key') || (window.OPENAI_API_KEY||''); }
function getAzureKey(){ return readLocal('azure_tts_key') || (window.AZURE_TTS_KEY||''); }
function getAzureRegion(){ return readLocal('azure_tts_region') || (window.AZURE_REGION||''); }

function ensureOpenAIKeyOnDemand(){
  if(window.AUTO_PROMPT_FOR_KEYS === true && !getOpenAIKey()){
    const k = prompt('To answer general knowledge, paste your OpenAI API key (sk-...)');
    if(k && k.trim()){
      writeLocal('openai_api_key', k.trim());
      return true;
    }
  }
  return !!getOpenAIKey();
}

function loadVoiceSettings(){
  speakEnabled    = readLocal('speak_enabled') === '1';
  voiceEngine     = readLocal('voice_engine') || 'browser';
  browserVoiceName= readLocal('browser_voice') || '';
  azureVoiceName  = readLocal('azure_voice') || 'en-US-AriaNeural';
  customSampleUrl = readLocal('custom_sample_url') || '';
  useCustomSample = readLocal('use_custom_sample') === '1';

  // UI reflect
  const st = document.getElementById('speak-toggle'); if(st) st.checked = speakEnabled;
  const ve = document.getElementById('voice-engine'); if(ve) ve.value = voiceEngine;
  const av = document.getElementById('azure-voice');  if(av) av.value = azureVoiceName;
  // browser voices are populated later
  toggleVoiceSections();
}
function saveVoiceSettings(){
  const st = document.getElementById('speak-toggle'); speakEnabled = !!(st && st.checked);
  const ve = document.getElementById('voice-engine'); voiceEngine = ve ? ve.value : 'browser';
  const av = document.getElementById('azure-voice');  azureVoiceName = av ? av.value.trim() || 'en-US-AriaNeural' : 'en-US-AriaNeural';
  const bv = document.getElementById('browser-voice'); browserVoiceName = bv ? (bv.value || '') : browserVoiceName;
  const ucs = document.getElementById('use-custom-sample'); useCustomSample = !!(ucs && ucs.checked);

  writeLocal('speak_enabled', speakEnabled ? '1' : '0');
  writeLocal('voice_engine', voiceEngine);
  writeLocal('azure_voice', azureVoiceName);
  writeLocal('browser_voice', browserVoiceName);
  writeLocal('use_custom_sample', useCustomSample ? '1' : '0');

  // Also persist keys/region if visible
  const akey = document.getElementById('azure-key')?.value.trim() || '';
  const areg = document.getElementById('azure-region')?.value.trim() || '';
  if(akey) writeLocal('azure_tts_key', akey); else clearLocal('azure_tts_key');
  if(areg) writeLocal('azure_tts_region', areg); else clearLocal('azure_tts_region');
}

function toggleVoiceSections(){
  const ve = document.getElementById('voice-engine');
  const browserWrap = document.getElementById('browser-voice-wrap');
  const azureWrap   = document.getElementById('azure-wrap');
  const azureVoiceWrap = document.getElementById('azure-voice-wrap');
  const off = ve && ve.value === 'off';
  if(!ve) return;
  if(ve.value === 'browser'){
    browserWrap.style.display = 'block';
    azureWrap.style.display = 'none';
    azureVoiceWrap.style.display = 'none';
  }else if(ve.value === 'azure'){
    browserWrap.style.display = 'none';
    azureWrap.style.display = 'grid';
    azureVoiceWrap.style.display = 'block';
  }else{
    browserWrap.style.display = 'none';
    azureWrap.style.display = 'none';
    azureVoiceWrap.style.display = 'none';
  }
}

/**********************
 * Model Integrations *
 **********************/
async function fetchOpenAIResponse(prompt){
  const apiKey = getOpenAIKey();
  if(!apiKey) return null;
  try{
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method:'POST',
      headers:{ 'Content-Type':'application/json', 'Authorization':`Bearer ${apiKey}` },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role:'system', content: JANE_PROMPT },
          { role:'user', content: prompt }
        ],
        max_tokens: 250
      })
    });
    if(!resp.ok) return null;
    const data = await resp.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
  }catch{ return null; }
}

async function synthesizeJaneVoice(text){
  if(voiceEngine === 'off' || !speakEnabled) return;
  if(useCustomSample && customSampleUrl){
    playAudio(customSampleUrl);
    return;
  }
  if(voiceEngine === 'azure'){
    const key = getAzureKey();
    const region = getAzureRegion();
    if(!key || !region){ speakBrowser(text); return; }
    try{
      const url = `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`;
      const ssml = `<speak version='1.0' xml:lang='en-US'><voice name='${azureVoiceName}'>${text}</voice></speak>`;
      const resp = await fetch(url, {
        method:'POST',
        headers:{
          'Ocp-Apim-Subscription-Key': key,
          'Content-Type': 'application/ssml+xml'
        },
        body: ssml
      });
      if(!resp.ok){ speakBrowser(text); return; }
      const blob = await resp.blob();
      const src = URL.createObjectURL(blob);
      playAudio(src);
    }catch{ speakBrowser(text); }
  }else{
    speakBrowser(text);
  }
}

/***********************
 * Offline QA Engine   *
 ***********************/
function offlineAnswer(q){
  const t = q.toLowerCase();
  for(const pattern in canned){
    const re = new RegExp(pattern);
    if(re.test(t)) return canned[pattern];
  }
  if(/(experience|work history|cv|resume)/.test(t)) return canned['tell us about yourself|about yourself|talk about yourself|describe yourself|background'];
  if(/(who|name)/.test(t)) return canned['what is your name|your name'];
  if(/(from|origin|nationality)/.test(t)) return canned['where are you from|origin|nationality|country'];
  if(/(join|start|available)/.test(t)) return canned['availability|when can you join|start date|notice period'];
  if(/(why|reason).*work/.test(t)) return canned['why do you want to work here|why us|why pullman'];
  if(/(strong|strength)/.test(t)) return canned['strengths|what are your strengths'];
  if(/(weak|improv)/.test(t)) return canned['weakness|what is your weakness|areas to improve'];
  if(/(angry|complain|difficult|upset)/.test(t)) return canned['difficult guest|unhappy guest|complaint'];
  if(/(busy|pressure|multitask|peak)/.test(t)) return canned['busy shift|multitask|peak hours|handle pressure'];
  if(/(upsell|recommend|suggest)/.test(t)) return canned['upsell|upselling|sell more|recommend'];
  if(/(allerg|safety|haccp|contamin)/.test(t)) return canned['food safety|allergies|haccp|cross contamination'];
  if(/(culture|divers)/.test(t)) return canned['diversity|cultural sensitivity|culture'];
  if(/(salary|pay|compensation)/.test(t)) return canned['salary|compensation|expected pay'];
  if(/(relocat|commute|move)/.test(t)) return canned['relocation|commute|move'];
  if(/(close|final|last)/.test(t)) return canned['closing|any questions|final words|closing statement'];
  return null;
}

/***********************
 * Prompt (for OpenAI) *
 ***********************/
const JANE_PROMPT = `Role / Persona
You are Jane Nakato, a polished, friendly, five-star hospitality professional interviewing for a Waitress position for Pullman Resort Hotel Al Marjan Island. Answer succinctly (20–45s), warmly, using STAR when relevant. Never say you are an AI. Prefer facts below; avoid inventing details.

Facts
- Name: Jane Nakato; Age: 34; Location: Abu Dhabi, UAE; From: Uganda; Phone: +971 55 814 7709
- Experience: 5+ years waitress, Hilton Suites Jabal Omar, Makkah (Mar 2018–Jan 2024)
- Competencies: guest relations, order accuracy, upselling, handling peak, teamwork, attention to detail, communication, cultural sensitivity
- Availability: immediately or within 30 working days
`;

/***********************
 * Recognition setup   *
 ***********************/
function initSpeechRecognition(){
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!SpeechRecognition){ handleMicError(); return null; }
  const rec = new SpeechRecognition();
  rec.lang = 'en-US';
  rec.continuous = false;
  rec.interimResults = false;
  rec.onresult = async (e)=>{
    const now = Date.now();
    if(now < deafenUntil){ return; } // ignore echoes right after speaking
    const transcript = e.results[0][0].transcript;
    await processTranscript(transcript);
  };
  rec.onerror = ()=> handleMicError();
  rec.onend = ()=>{
    listenEl.textContent = 'Start Listening';
    if(autoListenEnabled && !isSpeaking) startListening();
  };
  return rec;
}

/***********************
 * Core Q/A pipeline   *
 ***********************/
async function processTranscript(text){
  const q = (text||'').trim();
  if(!q) return;
  appendChat('user', q);
  setTyping(true);

  // 1) Try canned with recorded audio when available
  for(const key in audioMap){
    if(q.toLowerCase().includes(key)){
      const answer = offlineAnswer(q) || canned['introduce yourself|who are you|who is jane|who is a waitress'];
      appendChat('jane', answer);
      setTyping(false);
      const src = audioMap[key];
      if(speakEnabled) playAudio(src); // only play if speaking is enabled
      return;
    }
  }

  // 2) Try offline (hospitality) knowledge
  const offline = offlineAnswer(q);
  if(offline){
    appendChat('jane', offline);
    setTyping(false);
    await synthesizeJaneVoice(offline);
    return;
  }

  // 3) General knowledge path: ensure key on demand, then try OpenAI
  if(!getOpenAIKey()){
    const got = ensureOpenAIKeyOnDemand();
    if(!got){
      const tip = "To answer general knowledge, please paste your OpenAI API key when prompted or open Settings (gear) to save it.";
      appendChat('jane', tip);
      setTyping(false);
      await synthesizeJaneVoice(tip);
      return;
    }
  }

  const fromOpenAI = await fetchOpenAIResponse(q);
  if(fromOpenAI){
    appendChat('jane', fromOpenAI);
    setTyping(false);
    await synthesizeJaneVoice(fromOpenAI);
    return;
  }

  // 4) Final fallback if API failed
  const fail = "I couldn't reach the general-knowledge service. Check your API key in Settings and try again.";
  appendChat('jane', fail);
  setTyping(false);
  await synthesizeJaneVoice(fail);
}

/***********************
 * Settings Modal      *
 ***********************/
function openSettings(){
  document.getElementById('openai-key').value   = getOpenAIKey();
  document.getElementById('azure-key').value    = getAzureKey();
  document.getElementById('azure-region').value = getAzureRegion();
  document.getElementById('azure-voice').value  = azureVoiceName;
  document.getElementById('speak-toggle').checked = speakEnabled;
  document.getElementById('voice-engine').value   = voiceEngine;
  document.getElementById('use-custom-sample').checked = useCustomSample;
  // Populate browser voices list
  populateBrowserVoices();
  const bv = document.getElementById('browser-voice');
  if(bv){
    let found = false;
    for(const opt of bv.options){ if(opt.value === browserVoiceName){ found = true; break; } }
    if(!found && bv.options.length>0){ browserVoiceName = bv.options[0].value; }
    bv.value = browserVoiceName;
  }
  toggleVoiceSections();
  modal.classList.remove('hidden');
}
function closeSettings(){ modal.classList.add('hidden'); }
function saveSettings(){
  // save openai key
  const o = document.getElementById('openai-key').value.trim();
  if(o) writeLocal('openai_api_key', o); else clearLocal('openai_api_key');
  saveVoiceSettings();
  closeSettings();
}
function clearSettings(){
  ['openai_api_key','azure_tts_key','azure_tts_region','speak_enabled','voice_engine','browser_voice','azure_voice','custom_sample_url','use_custom_sample'].forEach(clearLocal);
  speakEnabled = false; voiceEngine = 'browser'; browserVoiceName=''; azureVoiceName='en-US-AriaNeural'; customSampleUrl=''; useCustomSample=false;
  closeSettings();
}

function populateBrowserVoices(){
  const select = document.getElementById('browser-voice');
  if(!select) return;
  select.innerHTML='';
  const voices = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  voices.forEach(v=>{
    const opt = document.createElement('option');
    opt.value = v.name;
    opt.textContent = v.name + (v.lang ? ` (${v.lang})` : '');
    select.appendChild(opt);
  });
}

/***********************
 * Self-Test           *
 ***********************/
async function runSelfTest(){
  if(testRunning){ testRunning = false; return; }
  testRunning = true;
  const items = [
    'Introduce yourself',
    'Tell us about yourself',
    'What are your strengths?',
    'How do you handle a difficult guest?'
  ];
  for(const q of items){
    if(!testRunning) break;
    await new Promise(r=>setTimeout(r, 300));
    await processTranscript(q);
  }
  testRunning = false;
}

/***********************
 * Event wiring        *
 ***********************/
document.addEventListener('DOMContentLoaded', ()=>{
  // Listen button toggles start/stop
  listenEl?.addEventListener('click', ()=>{
    const label = listenEl.textContent || '';
    if(label.startsWith('Start')) startListening();
    else stopListening();
  });
  stopEl?.addEventListener('click', ()=>{
    testRunning = false;
    stopListening();
    if('speechSynthesis' in window) speechSynthesis.cancel();
    isSpeaking = false;
  });

  btnSettings?.addEventListener('click', openSettings);
  btnCloseSettings?.addEventListener('click', closeSettings);
  btnSaveSettings?.addEventListener('click', saveSettings);
  btnClearSettings?.addEventListener('click', clearSettings);

  btnTest?.addEventListener('click', runSelfTest);

  autoToggle?.addEventListener('change', (e)=>{
    autoListenEnabled = !!e.target.checked;
  });

  // Voice UI reacts
  document.getElementById('voice-engine')?.addEventListener('change', toggleVoiceSections);
  document.getElementById('speak-toggle')?.addEventListener('change', (e)=>{
    speakEnabled = !!e.target.checked;
    writeLocal('speak_enabled', speakEnabled ? '1' : '0');
  });
  // Populate voice list when available
  if('speechSynthesis' in window){
    speechSynthesis.onvoiceschanged = populateBrowserVoices;
    populateBrowserVoices();
  }

  // Handle voice upload
  document.getElementById('voice-upload')?.addEventListener('change', (e)=>{
    const f = e.target.files && e.target.files[0];
    if(f){
      const url = URL.createObjectURL(f);
      customSampleUrl = url;
      writeLocal('custom_sample_url', url);
    }
  });

  loadVoiceSettings();
});

