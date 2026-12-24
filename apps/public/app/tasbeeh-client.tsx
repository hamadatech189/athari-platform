'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'athari-digital-tasbeeh-v1';
const options = ['سُبْحَانَ اللَّهِ', 'الْحَمْدُ لِلَّهِ', 'اللَّهُ أَكْبَرُ', 'لَا إِلَهَ إِلَّا اللَّهُ', 'أَسْتَغْفِرُ اللَّهَ'];
type Saved = { count: number; target: number; phrase: string; total: number; today: number; day: string; best: number };
const todayKey = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const initial: Saved = { count: 0, target: 33, phrase: options[0], total: 0, today: 0, day: '', best: 0 };

const serverSnapshot = { value: initial, ready: false };
let tasbeehSnapshot = serverSnapshot;
function subscribeTasbeeh(onChange: () => void) { const day = todayKey(); let restored: Saved = { ...initial, day }; try { const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'); if (saved && typeof saved === 'object') { const item = saved as Partial<Saved>; restored = { count: Number.isSafeInteger(item.count) && Number(item.count) >= 0 ? Number(item.count) : 0, target: [33, 100, 500, 1000].includes(Number(item.target)) ? Number(item.target) : 33, phrase: options.includes(String(item.phrase)) ? String(item.phrase) : options[0], total: Number.isSafeInteger(item.total) && Number(item.total) >= 0 ? Number(item.total) : 0, today: item.day === day && Number.isSafeInteger(item.today) && Number(item.today) >= 0 ? Number(item.today) : 0, day, best: Number.isSafeInteger(item.best) && Number(item.best) >= 0 ? Number(item.best) : 0 }; } } catch { /* Start with a clean local session if saved data is invalid. */ } tasbeehSnapshot = { value: restored, ready: true }; onChange(); return () => { tasbeehSnapshot = serverSnapshot; }; }
const getTasbeehSnapshot = () => tasbeehSnapshot;
const getServerTasbeehSnapshot = () => serverSnapshot;
export function TasbeehClient() {
  const { value: restored, ready } = useSyncExternalStore(subscribeTasbeeh, getTasbeehSnapshot, getServerTasbeehSnapshot);
  const [edited, setEdited] = useState<Saved | null>(null);
  const value = edited ?? restored;
  const setValue = (update: Saved | ((current: Saved) => Saved)) => setEdited((current) => typeof update === 'function' ? update(current ?? restored) : update);
  const [justCounted, setJustCounted] = useState(false);
  const [sound, setSound] = useState(false);
  const [lastCount, setLastCount] = useState(false);

  useEffect(() => {
    if (ready) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); } catch { /* Persistence is best-effort. */ }
    }
  }, [ready, value]);

  function count() {
    setLastCount(true);
    if (sound) {
      try { const AudioContextClass = window.AudioContext; const context = new AudioContextClass(); const oscillator = context.createOscillator(); const gain = context.createGain(); oscillator.frequency.value = 660; gain.gain.value = 0.035; oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + 0.045); oscillator.onended = () => void context.close(); } catch { /* Audio is optional. */ }
    }
    const day = todayKey();
    setValue((current) => {
      const today = current.day === day ? current.today : 0;
      const count = current.count + 1;
      return { ...current, count, total: current.total + 1, today: today + 1, day, best: Math.max(current.best, count) };
    });
    setJustCounted(true);
    window.setTimeout(() => setJustCounted(false), 130);
    if ('vibrate' in navigator) navigator.vibrate(12);
  }

  const progress = Math.min(100, (value.count / value.target) * 100);
  const undo = () => setValue(current => current.count > 0 ? ({...current,count:current.count-1,total:Math.max(0,current.total-1),today:Math.max(0,(current.day===todayKey()?current.today:0)-1)}) : current);
  const reset = () => { if (window.confirm('هل تريد تصفير الجولة الحالية؟ سيبقى إجمالي ما سجلته محفوظًا.')) { setLastCount(false); setValue(current => ({...current,count:0})); } };
  return (
    <section className="ath-tasbeeh-panel" aria-label="المسبحة الإلكترونية">
      <div className="ath-tasbeeh-heading">
        <span className="ath-gold-seal" aria-hidden="true">ذِكْر</span>
        <div><span className="ath-kicker">وِردك اليومي</span><h2>المسبحة الإلكترونية</h2><p>عداد هادئ وأنيق يحفظ تقدمك على هذا الجهاز تلقائيًا.</p></div>
      </div>
      <label className="ath-tasbeeh-select">الذِّكر
        <select value={value.phrase} onChange={(event) => { setLastCount(false); setValue((current) => ({ ...current, phrase: event.target.value, count: 0 })); }}>
          {options.map((phrase) => <option key={phrase}>{phrase}</option>)}
        </select>
      </label>
      <div className="ath-tasbeeh-orb-wrap">
        <button type="button" className={`ath-tasbeeh-orb${justCounted ? ' is-counted' : ''}`} onClick={count} aria-label={`تسبيحة جديدة، العدد الحالي ${value.count}`}>
          <span className="ath-tasbeeh-orb-label">{value.phrase}</span>
          <strong>{value.count}</strong>
          <small>اضغط للتسبيح</small>
        </button>
      </div>
      <div className="ath-tasbeeh-progress"><div><span>التقدم نحو الهدف</span><b>{value.count.toLocaleString('ar-EG')} / {value.target.toLocaleString('ar-EG')}</b></div><span className="ath-tasbeeh-track"><i style={{ width: `${progress}%` }} /></span></div>
      <div className="ath-tasbeeh-controls">
        <div className="ath-tasbeeh-total"><small>ورد اليوم</small><strong>{(value.day===todayKey()?value.today:0).toLocaleString('ar-EG')}</strong></div>
        <div className="ath-tasbeeh-total"><small>أفضل جولة</small><strong>{value.best.toLocaleString('ar-EG')}</strong></div>
        <label>الهدف
          <select value={value.target} onChange={(event) => { setLastCount(false); setValue((current) => ({ ...current, target: Number(event.target.value), count: 0 })); }}>
            {[33, 100, 500, 1000].map((target) => <option key={target} value={target}>{target.toLocaleString('ar-EG')}</option>)}
          </select>
        </label>
        <div className="ath-tasbeeh-total"><small>إجمالي التسبيحات المحفوظة</small><strong>{value.total.toLocaleString('ar-EG')}</strong></div>
        <button type="button" className="ath-tasbeeh-reset" onClick={reset}>تصفير الجولة</button>
      </div>
      <div className="ath-tasbeeh-actions">
        <button type="button" onClick={undo} disabled={!lastCount || value.count===0}>تراجع عن آخر تسبيحة</button>
        <button type="button" aria-pressed={sound} onClick={()=>setSound(v=>!v)}>{sound?'إيقاف الصوت':'تفعيل صوت خفيف'}</button>
      </div>
      {value.count >= value.target && <p className="ath-tasbeeh-complete" role="status">أحسنت، أتممت الورد المحدد. تقبّل الله منك، ويمكنك مواصلة الذكر دون تصفير العدد.</p>}
      <p className="ath-tasbeeh-note">يُحفظ تقدمك تلقائيًا على هذا الجهاز: الجولة الحالية، وإجمالي التسبيحات، وورد اليوم. لا يتطلب استخدام المسبحة تسجيل الدخول.</p>
    </section>
  );
}
