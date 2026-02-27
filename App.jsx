import React, { useState, useRef, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Dimensions, Animated, Easing, Switch } from 'react-native';
import Svg, { Polyline, Line, Circle, Path, Rect } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { Audio } from 'expo-av';

const Txt = (props) => <Text {...props} style={[{ color: '#fff' }, props.style]} />;

/* ═══ TABLET HELPERS ═══ */
const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const IS_TABLET = Math.min(SCREEN_W, SCREEN_H) >= 600;
const S = IS_TABLET ? 1.45 : 1; // universal scale factor
const sp = (v) => Math.round(v * S); // scale pixels
const fs = (v) => Math.round(v * (IS_TABLET ? 1.3 : 1)); // scale fonts (less aggressive)

/* ═══ DATA ═══ */
const MODES = [
  { id: 'memory', name: 'Memory Draw', icon: '🧠', desc: 'Запомни узор за 2 сек', color: '#6C5CE7' },
  { id: 'fade', name: 'Fade Trace', icon: '👻', desc: 'Узор исчезает пока рисуешь', color: '#00B894' },
  { id: 'mirror', name: 'Blind Mirror', icon: '🪞', desc: 'Дорисуй вторую половину', color: '#E17055' },
  { id: 'speed', name: 'Speed Recall', icon: '⚡', desc: 'Запомни серию фигур', color: '#0984E3' },
  { id: 'ghost', name: 'Ghost Path', icon: '🌀', desc: 'Повтори маршрут линии', color: '#FDCB6E' },
];

const PATTERNS = {
  memory: [
    // star
    (s) => {
      const cx = s/2, cy = s/2, r = s*0.38, ir = s*0.15, pts = [];
      for (let i = 0; i < 5; i++) {
        const aO = -Math.PI/2 + i*2*Math.PI/5, aI = aO + Math.PI/5;
        pts.push([cx + r*Math.cos(aO), cy + r*Math.sin(aO)]);
        pts.push([cx + ir*Math.cos(aI), cy + ir*Math.sin(aI)]);
      }
      return pts;
    },
    // triangle
    (s) => [[s/2, s*0.12], [s*0.88, s*0.88], [s*0.12, s*0.88], [s/2, s*0.12]],
    // diamond
    (s) => [[s/2, s*0.08], [s*0.88, s/2], [s/2, s*0.92], [s*0.12, s/2], [s/2, s*0.08]],
    // arrow
    (s) => [[s/2, s*0.15], [s*0.85, s*0.45], [s*0.65, s*0.45], [s*0.65, s*0.85], [s*0.35, s*0.85], [s*0.35, s*0.45], [s*0.15, s*0.45], [s/2, s*0.15]],
    // hexagon
    (s) => {
      const cx = s/2, cy = s/2, r = s*0.38, pts = [];
      for (let i = 0; i <= 6; i++) { const a = -Math.PI/2 + i*Math.PI/3; pts.push([cx + r*Math.cos(a), cy + r*Math.sin(a)]); }
      return pts;
    },
    // heart
    (s) => {
      const p = [];
      for (let i = 0; i <= 50; i++) {
        const t = i/50 * Math.PI * 2;
        const x = 16 * Math.pow(Math.sin(t), 3);
        const y = -(13*Math.cos(t) - 5*Math.cos(2*t) - 2*Math.cos(3*t) - Math.cos(4*t));
        p.push([s/2 + x*s/48, s*0.45 + y*s/48]);
      }
      return p;
    },
    // lightning bolt
    (s) => [[s*0.55, s*0.1], [s*0.35, s*0.42], [s*0.55, s*0.42], [s*0.4, s*0.9], [s*0.7, s*0.48], [s*0.5, s*0.48], [s*0.55, s*0.1]],
    // house
    (s) => [[s/2, s*0.12], [s*0.85, s*0.4], [s*0.85, s*0.88], [s*0.15, s*0.88], [s*0.15, s*0.4], [s/2, s*0.12]],
    // hourglass
    (s) => [[s*0.2, s*0.12], [s*0.8, s*0.12], [s/2, s/2], [s*0.8, s*0.88], [s*0.2, s*0.88], [s/2, s/2], [s*0.2, s*0.12]],
    // crescent
    (s) => {
      const p = [];
      for (let i = 0; i <= 30; i++) { const a = -Math.PI/2 + i/30*Math.PI*2; p.push([s/2 + s*0.35*Math.cos(a), s/2 + s*0.35*Math.sin(a)]); }
      for (let i = 30; i >= 0; i--) { const a = -Math.PI/2 + i/30*Math.PI*2; p.push([s*0.38 + s*0.3*Math.cos(a), s/2 + s*0.3*Math.sin(a)]); }
      return p;
    },
    // pentagon
    (s) => {
      const cx = s/2, cy = s/2, r = s*0.38, pts = [];
      for (let i = 0; i <= 5; i++) { const a = -Math.PI/2 + i*2*Math.PI/5; pts.push([cx + r*Math.cos(a), cy + r*Math.sin(a)]); }
      return pts;
    },
    // spiral
    (s) => {
      const p = [], cx = s/2, cy = s/2;
      for (let i = 0; i <= 80; i++) { const t = i/80; const a = t*Math.PI*4; const r = s*0.05 + t*s*0.32; p.push([cx + r*Math.cos(a), cy + r*Math.sin(a)]); }
      return p;
    },
  ],
  fade: [(s) => {
    const p = [];
    for (let i = 0; i <= 40; i++) { const t = i/40; p.push([s*0.15 + t*s*0.7, s/2 + Math.sin(t*Math.PI*3)*s*0.25]); }
    return p;
  }],
  mirror: [(s) => [[s*0.5, s*0.12], [s*0.8, s*0.3], [s*0.65, s*0.55], [s*0.9, s*0.75], [s*0.5, s*0.88]]],
  speed: [
    // square
    (s) => [[s*0.2, s*0.2], [s*0.8, s*0.2], [s*0.8, s*0.8], [s*0.2, s*0.8], [s*0.2, s*0.2]],
    // circle
    (s) => { const cx=s/2,cy=s/2,r=s*0.35,p=[]; for(let i=0;i<=32;i++){const a=i/32*Math.PI*2; p.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);} return p; },
    // triangle
    (s) => [[s/2, s*0.15], [s*0.85, s*0.85], [s*0.15, s*0.85], [s/2, s*0.15]],
    // diamond
    (s) => [[s/2, s*0.1], [s*0.85, s/2], [s/2, s*0.9], [s*0.15, s/2], [s/2, s*0.1]],
    // cross
    (s) => [[s*0.35,s*0.15],[s*0.65,s*0.15],[s*0.65,s*0.35],[s*0.85,s*0.35],[s*0.85,s*0.65],[s*0.65,s*0.65],[s*0.65,s*0.85],[s*0.35,s*0.85],[s*0.35,s*0.65],[s*0.15,s*0.65],[s*0.15,s*0.35],[s*0.35,s*0.35],[s*0.35,s*0.15]],
    // arrow right
    (s) => [[s*0.1,s*0.35],[s*0.6,s*0.35],[s*0.6,s*0.15],[s*0.9,s/2],[s*0.6,s*0.85],[s*0.6,s*0.65],[s*0.1,s*0.65],[s*0.1,s*0.35]],
    // star 4-point
    (s) => [[s/2,s*0.1],[s*0.6,s*0.4],[s*0.9,s/2],[s*0.6,s*0.6],[s/2,s*0.9],[s*0.4,s*0.6],[s*0.1,s/2],[s*0.4,s*0.4],[s/2,s*0.1]],
    // L-shape
    (s) => [[s*0.2,s*0.15],[s*0.45,s*0.15],[s*0.45,s*0.7],[s*0.8,s*0.7],[s*0.8,s*0.85],[s*0.2,s*0.85],[s*0.2,s*0.15]],
    // zigzag
    (s) => [[s*0.1,s*0.3],[s*0.3,s*0.15],[s/2,s*0.3],[s*0.7,s*0.15],[s*0.9,s*0.3],[s*0.9,s*0.7],[s*0.7,s*0.85],[s/2,s*0.7],[s*0.3,s*0.85],[s*0.1,s*0.7],[s*0.1,s*0.3]],
    // hexagon
    (s) => { const cx=s/2,cy=s/2,r=s*0.38,p=[]; for(let i=0;i<=6;i++){const a=-Math.PI/2+i*Math.PI/3; p.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);} return p; },
    // rectangle tall
    (s) => [[s*0.3,s*0.1],[s*0.7,s*0.1],[s*0.7,s*0.9],[s*0.3,s*0.9],[s*0.3,s*0.1]],
    // trapezoid
    (s) => [[s*0.3,s*0.2],[s*0.7,s*0.2],[s*0.85,s*0.8],[s*0.15,s*0.8],[s*0.3,s*0.2]],
    // bowtie
    (s) => [[s*0.15,s*0.2],[s*0.85,s*0.8],[s*0.85,s*0.2],[s*0.15,s*0.8],[s*0.15,s*0.2]],
    // house
    (s) => [[s/2,s*0.1],[s*0.85,s*0.4],[s*0.85,s*0.85],[s*0.15,s*0.85],[s*0.15,s*0.4],[s/2,s*0.1]],
  ],
  ghost: [(s) => {
    const p = [];
    for (let i = 0; i <= 50; i++) { const t = i/50; p.push([s*0.1 + t*s*0.8, s*0.5 + Math.sin(t*Math.PI*2.5)*s*0.3]); }
    return p;
  }],
};

const HISTORY = [{d:'Mon',s:68},{d:'Tue',s:72},{d:'Wed',s:65},{d:'Thu',s:78},{d:'Fri',s:81},{d:'Sat',s:74},{d:'Sun',s:85}];
const RECENT = [{m:'memory',s:87,t:'2 мин'},{m:'fade',s:63,t:'18 мин'},{m:'memory',s:92,t:'1 час'},{m:'speed',s:54,t:'2 часа'},{m:'mirror',s:71,t:'вчера'}];
const DUELS = [
  {id:1,op:'Alex K.',av:'🦊',my:84,th:77,st:'won',t:'3ч назад'},
  {id:2,op:'Maria S.',av:'🐱',my:null,th:91,st:'pending',t:'5ч назад'},
  {id:3,op:'David L.',av:'🐺',my:68,th:72,st:'lost',t:'вчера'},
  {id:4,op:'Sophie R.',av:'🦋',my:93,th:88,st:'won',t:'2д назад'},
];
const ACHS = [
  {i:'🎯',n:'First 90%+',d:'Score 90%+',ok:true},{i:'🔥',n:'Week Warrior',d:'7-day streak',ok:true},
  {i:'⚡',n:'Speed Demon',d:'Under 5s',ok:false},{i:'🪞',n:'Mirror Master',d:'85%+ Mirror',ok:false},
  {i:'🏆',n:'Daily Top 10',d:'Top 10 daily',ok:true},{i:'👻',n:'Ghost Whisperer',d:'80%+ Ghost',ok:false},
  {i:'💯',n:'Perfectionist',d:'100% score',ok:false},{i:'🎮',n:'100 Games',d:'Play 100 games',ok:true},
];
const LEADERS = [
  {r:1,n:'ProMemory',av:'🏅',s:97},{r:2,n:'BrainAce',av:'🧠',s:95},{r:3,n:'VisualKing',av:'👑',s:93},
  {r:4,n:'You',av:'⭐',s:87,me:true},{r:5,n:'SharpEye',av:'🦅',s:85},{r:6,n:'PatternPro',av:'🎯',s:82},
];

function calcScore(orig, drawn, size) {
  if (!drawn || drawn.length < 5 || !orig || orig.length < 2) return 0;
  const sampled = [];
  for (let i = 0; i < orig.length - 1; i++) {
    for (let s = 0; s < 10; s++) {
      const t = s / 10;
      sampled.push([orig[i][0]*(1-t) + orig[i+1][0]*t, orig[i][1]*(1-t) + orig[i+1][1]*t]);
    }
  }
  sampled.push(orig[orig.length - 1]);
  const thresh = size * 0.22;
  // precision: how close drawn points are to original
  let precTotal = 0;
  for (const dp of drawn) {
    let min = Infinity;
    for (const op of sampled) { const d = Math.hypot(dp[0] - op[0], dp[1] - op[1]); if (d < min) min = d; }
    precTotal += min;
  }
  const precision = Math.max(0, 1 - precTotal / drawn.length / thresh);
  // coverage: how much of the original is covered by drawn points
  let covTotal = 0;
  for (const op of sampled) {
    let min = Infinity;
    for (const dp of drawn) { const d = Math.hypot(op[0] - dp[0], op[1] - dp[1]); if (d < min) min = d; }
    covTotal += min;
  }
  const coverage = Math.max(0, 1 - covTotal / sampled.length / thresh);
  return Math.max(0, Math.min(100, Math.round((precision * 0.5 + coverage * 0.5) * 100)));
}

/* ═══ MAIN COMPONENT ═══ */
export default function App() {
  const [tab, setTab] = useState('home');
  const [gameActive, setGameActive] = useState(false);
  const [mode, setMode] = useState(null);
  const [phase, setPhase] = useState('ready');
  const [pattern, setPattern] = useState(null);
  const [drawn, setDrawn] = useState([]);
  const [drawing, setDrawing] = useState(false);
  const [score, setScore] = useState(null);
  const [memScore, setMemScore] = useState(742);
  const [sIdx, setSIdx] = useState(0);
  const [sPats, setSPats] = useState([]);
  const speedLevelRef = useRef(0);
  const speedScoresRef = useRef([]);
  const [patternOpacity, setPatternOpacity] = useState(1);
  const [ghostOpacity, setGhostOpacity] = useState(0);
  const [resultProg, setResultProg] = useState(0);
  const [notif, setNotif] = useState(true);
  const [sound, setSound] = useState(true);
  const [hapticOn, setHapticOn] = useState(true);
  const [pro, setPro] = useState(false);
  const [passThreshold, setPassThreshold] = useState(60);
  const [dTab, setDTab] = useState('active');
  const [sTab, setSTab] = useState('week');
  const [topFilter, setTopFilter] = useState('All');
  const [showStreak, setShowStreak] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);
  const [planType, setPlanType] = useState('yearly');
  const [onboardStep, setOnboardStep] = useState(0); // 0=splash, 1=age, 2=rating, 3=interests, -1=done
  const [onboardAge, setOnboardAge] = useState(null);
  const [onboardRating, setOnboardRating] = useState(null);
  const [onboardInterest, setOnboardInterest] = useState(null);

  const timers = useRef({});
  const mainScrollRef = useRef(null);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const ghostAnim = useRef(new Animated.Value(0)).current;
  const resultAnim = useRef(new Animated.Value(0)).current;

  const SIZE = Math.min(SCREEN_W - sp(32), IS_TABLET ? 820 : 440);
  const DRAW_H = IS_TABLET ? SIZE - 200 + sp(70) : SIZE + sp(70);
  const CIRC = 2 * Math.PI * sp(48);
  const SPEED_LEVELS = [2, 3, 5, 6];

  const makePattern = (fn) => {
    const pts = fn(SIZE);
    if (DRAW_H >= SIZE) return pts;
    const scaleY = DRAW_H / SIZE;
    return pts.map(([x, y]) => [x, y * scaleY]);
  };

  useEffect(() => {
    const fadeId = fadeAnim.addListener(({ value }) => setPatternOpacity(value));
    const ghostId = ghostAnim.addListener(({ value }) => setGhostOpacity(value));
    const resultId = resultAnim.addListener(({ value }) => setResultProg(value));
    return () => {
      fadeAnim.removeListener(fadeId);
      ghostAnim.removeListener(ghostId);
      resultAnim.removeListener(resultId);
      clearTimeout(timers.current.main);
    };
  }, []);

  const startRound = useCallback((m, existingPattern) => {
    clearTimeout(timers.current.main);
    fadeAnim.stopAnimation();
    ghostAnim.stopAnimation();
    resultAnim.stopAnimation();
    setMode(m);
    setGameActive(true);
    setPhase('showing');
    setDrawn([]);
    setScore(null);
    fadeAnim.setValue(1);
    ghostAnim.setValue(0);
    resultAnim.setValue(0);
    setPatternOpacity(1);
    setGhostOpacity(0);
    setResultProg(0);
    setSIdx(0);

    const pats = PATTERNS[m.id] || PATTERNS.memory;
    const raw = existingPattern || pats[Math.floor(Math.random() * pats.length)](SIZE);
    const p = existingPattern ? raw : makePattern(() => raw);
    setPattern(p);

    if (m.id === 'speed') {
      const count = SPEED_LEVELS[Math.min(speedLevelRef.current, SPEED_LEVELS.length - 1)];
      const shuffled = [...PATTERNS.speed].sort(() => Math.random() - 0.5);
      const all = shuffled.slice(0, count).map(fn => makePattern(fn));
      setSPats(all);
      speedScoresRef.current = [];
      let i = 0;
      const next = () => {
        if (i < all.length) {
          setPattern(all[i]); setSIdx(i); i++;
          timers.current.main = setTimeout(next, 1500);
        } else {
          setPattern(all[0]); setSIdx(0); setPhase('drawing');
        }
      };
      next();
      return;
    }

    if (m.id === 'ghost') {
      Animated.timing(ghostAnim, { toValue: 1, duration: 1200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
      timers.current.main = setTimeout(() => setPhase('drawing'), 1400);
      return;
    }

    timers.current.main = setTimeout(() => {
      if (m.id === 'fade') {
        setPhase('drawing');
        Animated.timing(fadeAnim, { toValue: 0, duration: 1400, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
      } else {
        setPhase('drawing');
      }
    }, m.id === 'fade' ? 1500 : 2000);
  }, []);

  const play = useCallback((m) => startRound(m, null), [startRound]);

  const triggerEffects = useCallback(async (s) => {
    try {
      if (s >= 70) await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      else if (s >= 50) await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      else await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } catch (e) {}
    try {
      const url = s >= 70 ? 'https://actions.google.com/sounds/v1/cartoon/clang_and_wobble.ogg' : 'https://actions.google.com/sounds/v1/alarms/beep_short.ogg';
      const { sound } = await Audio.Sound.createAsync({ uri: url });
      await sound.playAsync();
    } catch (e) {}
  }, []);

  const exitGame = () => { clearTimeout(timers.current.main); setGameActive(false); setPhase('ready'); };

  const toPointsString = (pts) => pts.map(p => `${p[0]},${p[1]}`).join(' ');

  const onResponderStart = (e) => {
    if (phase !== 'drawing') return false;
    setDrawing(true);
    const { locationX, locationY } = e.nativeEvent;
    setDrawn([[locationX, locationY]]);
    return true;
  };
  const onResponderMove = (e) => {
    if (!drawing) return;
    const { locationX, locationY } = e.nativeEvent;
    setDrawn(prev => [...prev, [locationX, locationY]]);
  };
  const onResponderEnd = () => {
    if (!drawing) return;
    setDrawing(false);
    if (mode?.id === 'speed') {
      const shapeScore = calcScore(pattern, drawn, SIZE);
      speedScoresRef.current = [...speedScoresRef.current, shapeScore];
      if (sIdx < sPats.length - 1) {
        setSIdx(i => i + 1); setPattern(sPats[sIdx + 1]); setDrawn([]); return;
      }
      // Last shape — compute average
      const avg = Math.round(speedScoresRef.current.reduce((a, b) => a + b, 0) / speedScoresRef.current.length);
      setScore(avg);
      setPhase('result');
      if (avg >= 60) {
        setMemScore(prev => prev + Math.floor(avg / 10));
        if (speedLevelRef.current < SPEED_LEVELS.length - 1) speedLevelRef.current += 1;
      }
      Animated.timing(resultAnim, { toValue: avg / 100, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
      triggerEffects(avg);
      return;
    }
    const target = mode?.id === 'mirror' ? [...pattern, ...pattern.map(p => [SIZE - p[0], p[1]])] : pattern;
    const s = calcScore(target, drawn, SIZE);
    setScore(s);
    setPhase('result');
    if (s >= 60) setMemScore(prev => prev + Math.floor(s / 10));
    Animated.timing(resultAnim, { toValue: s / 100, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    triggerEffects(s);
  };

  const renderPattern = () => {
    if (!pattern) return null;
    if (mode?.id === 'mirror') {
      return (
        <>
          <Line x1={SIZE/2} y1={0} x2={SIZE/2} y2={SIZE} stroke={'rgba(255,255,255,0.15)'} strokeWidth={2} />
          <Polyline opacity={patternOpacity} points={toPointsString(pattern)} fill="none" stroke={'rgba(255,255,255,0.9)'} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    }
    if (mode?.id === 'ghost') {
      return <Polyline opacity={ghostOpacity} points={toPointsString(pattern)} fill="none" stroke={'rgba(108,92,231,0.9)'} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />;
    }
    return <Polyline opacity={patternOpacity} points={toPointsString(pattern)} fill="none" stroke={'rgba(255,255,255,0.9)'} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />;
  };

  const sColor = score >= 80 ? '#00E676' : score >= 50 ? '#FFD600' : '#FF5252';
  const dash = CIRC * resultProg;

  /* ═══ ONBOARDING ═══ */
  if (onboardStep === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: '#1B0843', alignItems: 'center', justifyContent: 'center' }}>
        <Txt style={{ fontSize: fs(48) }}>🧠</Txt>
        <Txt style={{ fontSize: fs(36), fontWeight: '900', marginTop: sp(16), letterSpacing: 1 }}>Memory Trace</Txt>
        <TouchableOpacity onPress={() => setOnboardStep(1)} style={{ position: 'absolute', bottom: sp(80), backgroundColor: 'rgba(108,92,231,0.4)', borderRadius: sp(30), paddingHorizontal: sp(40), paddingVertical: sp(16) }}>
          <Txt style={{ fontSize: fs(16), fontWeight: '800' }}>Get Started</Txt>
        </TouchableOpacity>
      </View>
    );
  }

  if (onboardStep === 1) {
    const ages = [
      { label: 'Under 25', icon: '🐣' },
      { label: '25 - 34', icon: '🐥' },
      { label: '35 - 44', icon: '🐨' },
      { label: '45 - 54', icon: '🐢' },
      { label: '55+', icon: '🦉' },
    ];
    return (
      <View style={{ flex: 1, backgroundColor: '#1B0843', paddingTop: sp(70), paddingHorizontal: sp(24) }}>
        <View style={{ maxWidth: IS_TABLET ? 800 : undefined, alignSelf: IS_TABLET ? 'center' : undefined, width: IS_TABLET ? '100%' : undefined }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: sp(20) }}>
          <TouchableOpacity onPress={() => setOnboardStep(0)} style={{ width: sp(44), height: sp(44), borderRadius: sp(22), backgroundColor: 'rgba(108,92,231,0.25)', alignItems: 'center', justifyContent: 'center' }}>
            <Txt style={{ fontSize: fs(20) }}>‹</Txt>
          </TouchableOpacity>
          <View style={{ flex: 1, height: sp(6), borderRadius: sp(3), backgroundColor: 'rgba(108,92,231,0.3)', marginLeft: sp(16) }}>
            <View style={{ width: '25%', height: '100%', borderRadius: sp(3), backgroundColor: '#E8566D' }} />
          </View>
        </View>

        <Txt style={{ fontSize: fs(26), fontWeight: '900', marginBottom: sp(8) }}>How old are you?</Txt>
        <Txt style={{ fontSize: fs(14), color: 'rgba(255,255,255,0.5)', marginBottom: sp(28) }}>This helps us personalize your training</Txt>

        {ages.map(a => {
          const sel = onboardAge === a.label;
          return (
            <TouchableOpacity key={a.label} onPress={() => setOnboardAge(a.label)} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: sel ? 'rgba(108,92,231,0.3)' : 'rgba(108,92,231,0.15)', borderRadius: sp(22), padding: sp(18), marginBottom: sp(12), borderWidth: 2, borderColor: sel ? '#00E676' : 'transparent' }}>
              <Txt style={{ fontSize: fs(28), marginRight: sp(14) }}>{a.icon}</Txt>
              <Txt style={{ fontSize: fs(16), fontWeight: '700' }}>{a.label}</Txt>
            </TouchableOpacity>
          );
        })}
        </View>

        {onboardAge && (
          <TouchableOpacity onPress={() => setOnboardStep(2)} style={{ position: 'absolute', bottom: sp(50), left: sp(24), right: sp(24), padding: sp(18), borderRadius: sp(28), alignItems: 'center', backgroundColor: '#5B4FCF' }}>
            <Txt style={{ fontSize: fs(17), fontWeight: '800' }}>Continue</Txt>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  if (onboardStep === 2) {
    const ratings = [
      { label: 'Very Poor', stars: 1 },
      { label: 'Poor', stars: 2 },
      { label: 'Fair', stars: 3 },
      { label: 'Good', stars: 4 },
      { label: 'Excellent', stars: 5 },
    ];
    return (
      <View style={{ flex: 1, backgroundColor: '#1B0843', paddingTop: sp(70), paddingHorizontal: sp(24) }}>
        <View style={{ maxWidth: IS_TABLET ? 800 : undefined, alignSelf: IS_TABLET ? 'center' : undefined, width: IS_TABLET ? '100%' : undefined }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: sp(20) }}>
          <TouchableOpacity onPress={() => setOnboardStep(1)} style={{ width: sp(44), height: sp(44), borderRadius: sp(22), backgroundColor: 'rgba(108,92,231,0.25)', alignItems: 'center', justifyContent: 'center' }}>
            <Txt style={{ fontSize: fs(20) }}>‹</Txt>
          </TouchableOpacity>
          <View style={{ flex: 1, height: sp(6), borderRadius: sp(3), backgroundColor: 'rgba(108,92,231,0.3)', marginLeft: sp(16) }}>
            <View style={{ width: '50%', height: '100%', borderRadius: sp(3), backgroundColor: '#E8566D' }} />
          </View>
        </View>

        <Txt style={{ fontSize: fs(26), fontWeight: '900', marginBottom: sp(8), textAlign: 'center' }}>How would you rate your{'\n'}overall memory?</Txt>
        <Txt style={{ fontSize: fs(14), color: 'rgba(255,255,255,0.5)', marginBottom: sp(28), textAlign: 'center' }}>This helps us set your difficulty level</Txt>

        {ratings.map(r => {
          const sel = onboardRating === r.label;
          return (
            <TouchableOpacity key={r.label} onPress={() => setOnboardRating(r.label)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: sel ? 'rgba(108,92,231,0.3)' : 'rgba(108,92,231,0.15)', borderRadius: sp(22), padding: sp(18), marginBottom: sp(12), borderWidth: 2, borderColor: sel ? '#00E676' : 'transparent' }}>
              <Txt style={{ fontSize: fs(16), fontWeight: '700' }}>{r.label}</Txt>
              <View style={{ flexDirection: 'row', gap: sp(4) }}>
                {[1, 2, 3, 4, 5].map(s => (
                  <Txt key={s} style={{ fontSize: fs(20) }}>{s <= r.stars ? '⭐' : '★'}</Txt>
                ))}
              </View>
            </TouchableOpacity>
          );
        })}
        </View>

        {onboardRating && (
          <TouchableOpacity onPress={() => setOnboardStep(3)} style={{ position: 'absolute', bottom: sp(50), left: sp(24), right: sp(24), padding: sp(18), borderRadius: sp(28), alignItems: 'center', backgroundColor: '#5B4FCF' }}>
            <Txt style={{ fontSize: fs(17), fontWeight: '800' }}>Continue</Txt>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  if (onboardStep === 3) {
    const interests = [
      { label: 'Pattern Memory', icon: '🧩' },
      { label: 'Speed Training', icon: '⚡' },
      { label: 'Brain Games', icon: '🧠' },
      { label: 'Focus & Attention', icon: '🎯' },
    ];
    return (
      <View style={{ flex: 1, backgroundColor: '#1B0843', paddingTop: sp(70), paddingHorizontal: sp(24) }}>
        <View style={{ maxWidth: IS_TABLET ? 800 : undefined, alignSelf: IS_TABLET ? 'center' : undefined, width: IS_TABLET ? '100%' : undefined }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: sp(20) }}>
          <TouchableOpacity onPress={() => setOnboardStep(2)} style={{ width: sp(44), height: sp(44), borderRadius: sp(22), backgroundColor: 'rgba(108,92,231,0.25)', alignItems: 'center', justifyContent: 'center' }}>
            <Txt style={{ fontSize: fs(20) }}>‹</Txt>
          </TouchableOpacity>
          <View style={{ flex: 1, height: sp(6), borderRadius: sp(3), backgroundColor: 'rgba(108,92,231,0.3)', marginLeft: sp(16) }}>
            <View style={{ width: '75%', height: '100%', borderRadius: sp(3), backgroundColor: '#E8566D' }} />
          </View>
        </View>

        <Txt style={{ fontSize: fs(26), fontWeight: '900', marginBottom: sp(8) }}>What are you interested in?</Txt>
        <Txt style={{ fontSize: fs(14), color: 'rgba(255,255,255,0.5)', marginBottom: sp(28) }}>Choose what excites you most</Txt>

        {interests.map(i => {
          const sel = onboardInterest === i.label;
          return (
            <TouchableOpacity key={i.label} onPress={() => setOnboardInterest(i.label)} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: sel ? 'rgba(108,92,231,0.3)' : 'rgba(108,92,231,0.15)', borderRadius: sp(22), padding: sp(18), marginBottom: sp(12), borderWidth: 2, borderColor: sel ? '#00E676' : 'transparent' }}>
              <Txt style={{ fontSize: fs(28), marginRight: sp(14) }}>{i.icon}</Txt>
              <Txt style={{ fontSize: fs(16), fontWeight: '700' }}>{i.label}</Txt>
            </TouchableOpacity>
          );
        })}
        </View>

        {onboardInterest && (
          <TouchableOpacity onPress={() => setOnboardStep(-1)} style={{ position: 'absolute', bottom: sp(50), left: sp(24), right: sp(24), padding: sp(18), borderRadius: sp(28), alignItems: 'center', backgroundColor: '#5B4FCF' }}>
            <Txt style={{ fontSize: fs(17), fontWeight: '800' }}>Continue</Txt>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  /* ═══ GAME SCREEN ═══ */
  if (gameActive) return (
    <View style={st.container}>
      <View style={st.header}>
        <TouchableOpacity onPress={exitGame}><Txt style={{ fontSize: fs(22) }}>←</Txt></TouchableOpacity>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp(8) }}>
          <Txt style={{ fontSize: fs(18) }}>{mode?.icon}</Txt>
          <Txt style={{ fontSize: fs(16), fontWeight: '700' }}>{mode?.name}</Txt>
        </View>
        <View style={st.level}><Txt style={{ fontWeight: '700' }}>Lv.1</Txt></View>
      </View>

      <View style={{ height: sp(28), alignItems: 'center', justifyContent: 'center', marginBottom: sp(18) }}>
        {phase === 'showing' && <View style={st.badge}><Txt style={{ color: '#6C5CE7' }}>👁️ Memorize</Txt></View>}
        {phase === 'drawing' && <View style={[st.badge, { backgroundColor: 'rgba(0,184,148,0.12)' }]}><Txt style={{ color: '#00B894' }}>✏️ Draw!</Txt></View>}
        {phase === 'result' && <View style={[st.badge, { backgroundColor: sColor + '22' }]}><Txt style={{ color: sColor }}>{score >= 90 ? '🔥 Incredible!' : score >= 70 ? '✨ Nice!' : score >= 50 ? '👀 Not bad' : '😅 Try again!'}</Txt></View>}
      </View>

      <View style={{ alignItems: 'center' }}>
        <View
          style={[st.svgWrap, { width: SIZE, height: DRAW_H, borderColor: phase === 'drawing' ? (mode?.color || '#6C5CE7') + '60' : 'rgba(255,255,255,0.08)' }]}
          onStartShouldSetResponder={onResponderStart}
          onMoveShouldSetResponder={() => drawing}
          onResponderGrant={onResponderStart}
          onResponderMove={onResponderMove}
          onResponderRelease={onResponderEnd}
        >
          <Svg width={SIZE} height={DRAW_H}>
            { (phase === 'showing' || (phase === 'drawing' && (mode?.id === 'fade' || mode?.id === 'mirror')) || (phase === 'showing' && mode?.id === 'ghost')) && renderPattern() }
            { phase === 'result' && pattern && <Polyline points={toPointsString(pattern)} fill="none" stroke={'rgba(108,92,231,0.3)'} strokeWidth={3} strokeDasharray={[6,4]} strokeLinecap="round" /> }
            { phase === 'drawing' && mode?.id === 'mirror' && <Line x1={SIZE/2} y1={0} x2={SIZE/2} y2={SIZE} stroke={'rgba(255,255,255,0.1)'} strokeWidth={2} strokeDasharray={[6,6]} /> }
            { drawn.length > 1 && <Polyline points={toPointsString(drawn)} fill="none" stroke={phase === 'result' ? sColor : '#fff'} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /> }
          </Svg>
        </View>

        {phase === 'result' && score !== null && (
          <View style={{ marginTop: sp(20), alignItems: 'center', width: SIZE }}>
            <View style={{ width: sp(110), height: sp(110), marginBottom: sp(12), alignItems: 'center', justifyContent: 'center' }}>
              <Svg width={sp(110)} height={sp(110)} style={{ transform: [{ rotate: '-90deg' }] }}>
                <Circle cx={sp(55)} cy={sp(55)} r={sp(48)} stroke={'rgba(255,255,255,0.06)'} strokeWidth={sp(7)} fill="none" />
                <Circle cx={sp(55)} cy={sp(55)} r={sp(48)} stroke={sColor} strokeWidth={sp(7)} strokeLinecap="round" fill="none" strokeDasharray={`${dash} ${Math.max(0, CIRC - dash)}`} />
              </Svg>
              <View style={{ position: 'absolute', alignItems: 'center' }}>
                <Txt style={{ fontSize: fs(28), fontWeight: '900', color: sColor }}>{score}%</Txt>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: sp(10) }}>
              {[
                { l: 'Memory', v: score >= 70 ? 'Strong' : 'Weak', c: score >= 70 ? '#00E676' : '#FF5252' },
                { l: 'Precision', v: score >= 60 ? 'Good' : 'Low', c: score >= 60 ? '#00B894' : '#FDCB6E' },
                { l: 'Flow', v: drawn.length > 30 ? 'Smooth' : 'Rough', c: drawn.length > 30 ? '#6C5CE7' : '#E17055' },
              ].map(m => (
                <View key={m.l} style={[st.statCard, { backgroundColor: 'rgba(255,255,255,0.03)' }]}>
                  <Txt style={{ fontSize: fs(11), color: 'rgba(255,255,255,0.4)', fontWeight: '600' }}>{m.l}</Txt>
                  <Txt style={{ fontSize: fs(14), fontWeight: '700', color: m.c }}>{m.v}</Txt>
                </View>
              ))}
            </View>

            <View style={{ flexDirection: 'row', marginTop: sp(12), width: '100%', gap: sp(8) }}>
              <TouchableOpacity onPress={() => startRound(mode, pattern)} style={[st.primaryBtn, { backgroundColor: mode?.color || '#6C5CE7', flex: 1 }]}>
                <Txt style={{ color: '#fff', fontWeight: '800', fontSize: fs(16) }}>Try Again</Txt>
              </TouchableOpacity>
              {score >= passThreshold && (
                <TouchableOpacity onPress={() => play(mode)} style={[st.primaryBtn, { backgroundColor: '#00E676', flex: 1 }]}>
                  <Txt style={{ color: '#0A0A1A', fontWeight: '800', fontSize: fs(16) }}>Next →</Txt>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}
      </View>
    </View>
  );

  /* ═══ TAB: HOME ═══ */
  const renderHome = () => (
    <View style={{ padding: sp(20) }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: sp(-15), marginBottom: sp(20) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp(14) }}>
          <TouchableOpacity onPress={() => setShowStreak(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: sp(4) }}>
            <Txt style={{ fontSize: fs(22) }}>🔥</Txt>
            <Txt style={{ fontSize: fs(18), fontWeight: '900' }}>3</Txt>
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp(4) }}>
            <Txt style={{ fontSize: fs(18) }}>💎</Txt>
            <Txt style={{ fontSize: fs(18), fontWeight: '900' }}>{memScore}</Txt>
          </View>
        </View>
        <TouchableOpacity onPress={() => setShowPaywall(true)} style={{ backgroundColor: '#FDCB6E', borderRadius: sp(20), paddingHorizontal: sp(16), paddingVertical: sp(8), flexDirection: 'row', alignItems: 'center', gap: sp(6) }}>
          <Txt style={{ fontSize: fs(14) }}>🔓</Txt>
          <Txt style={{ fontWeight: '800', fontSize: fs(13), color: '#1a1a2e' }}>Unlock</Txt>
        </TouchableOpacity>
      </View>
      <View style={{ height: sp(200) }} />

      {(() => {
        const streak = 3;
        const dayNames = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
        const today = (new Date().getDay() + 6) % 7; // 0=Mon
        const daysToGo = 7 - streak;
        return (
          <View style={{ borderWidth: 1.5, borderColor: '#6C5CE7', borderRadius: sp(20), padding: sp(16), marginBottom: sp(18), backgroundColor: 'rgba(108,92,231,0.06)' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: sp(14) }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp(6) }}>
                <Txt style={{ fontSize: fs(18) }}>🔥</Txt>
                <Txt style={{ fontSize: fs(16), fontWeight: '800' }}>{streak} Day Streak</Txt>
              </View>
              <Txt style={{ fontSize: fs(12), color: 'rgba(255,255,255,0.4)', fontWeight: '600' }}>{daysToGo} days to go</Txt>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              {dayNames.map((d, i) => {
                const done = i < streak;
                const isToday = i === today;
                const isLast = i === 6;
                return (
                  <View key={i} style={{ alignItems: 'center', gap: sp(6) }}>
                    <View style={{ width: sp(38), height: sp(38), borderRadius: sp(12), backgroundColor: done ? 'rgba(253,203,110,0.15)' : isToday ? 'rgba(108,92,231,0.2)' : 'rgba(255,255,255,0.04)', alignItems: 'center', justifyContent: 'center', borderWidth: isToday ? 1.5 : 0, borderColor: '#6C5CE7' }}>
                      <Txt style={{ fontSize: fs(16) }}>{done ? '🔥' : isLast ? '🏆' : isToday ? '💎' : '○'}</Txt>
                    </View>
                    <Txt style={{ fontSize: fs(10), fontWeight: '700', color: isToday ? '#fff' : done ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.25)' }}>{d}</Txt>
                  </View>
                );
              })}
            </View>
          </View>
        );
      })()}


      <Txt style={{ color: 'rgba(255,255,255,0.4)', marginBottom: sp(14), fontWeight: '600', letterSpacing: 2, fontSize: fs(12) }}>TRAINING MODES</Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: sp(-20), paddingLeft: sp(20) }} contentContainerStyle={{ paddingRight: sp(20), gap: sp(12) }}>
        {MODES.map(m => (
          <TouchableOpacity key={m.id} onPress={() => play(m)} style={{ width: sp(140), height: sp(170), borderRadius: sp(20), backgroundColor: m.color + '18', borderWidth: 1, borderColor: m.color + '30', padding: sp(16), justifyContent: 'space-between' }}>
            <View style={{ width: sp(46), height: sp(46), borderRadius: sp(14), backgroundColor: m.color + '30', alignItems: 'center', justifyContent: 'center' }}>
              <Txt style={{ fontSize: fs(22) }}>{m.icon}</Txt>
            </View>
            <View>
              <Txt style={{ fontWeight: '800', fontSize: fs(14), marginBottom: sp(4) }}>{m.name}</Txt>
              <Txt style={{ color: 'rgba(255,255,255,0.45)', fontSize: fs(11), lineHeight: sp(15) }}>{m.desc}</Txt>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* ── FILTERS + TOP 10 SECTION ── */}
      {(() => {
        const filters = ['All', 'Picked', 'Patterns', 'Speed', 'Focus', 'Hard'];
        const allTops = [
          { n: 1, title: 'Star Pattern', sub: 'Memory Draw', color: '#6C5CE7', icon: '⭐', tag: 'Patterns', modeIdx: 0 },
          { n: 2, title: 'Speed Blitz', sub: 'Speed Recall', color: '#0984E3', icon: '⚡', tag: 'Speed', modeIdx: 3 },
          { n: 3, title: 'Ghost Trail', sub: 'Ghost Path', color: '#FDCB6E', icon: '🌀', tag: 'Focus', modeIdx: 4 },
          { n: 4, title: 'Mirror Shape', sub: 'Blind Mirror', color: '#E17055', icon: '🪞', tag: 'Hard', modeIdx: 2 },
          { n: 5, title: 'Fade Master', sub: 'Fade Trace', color: '#00B894', icon: '👻', tag: 'Focus', modeIdx: 1 },
          { n: 6, title: 'Diamond Rush', sub: 'Memory Draw', color: '#6C5CE7', icon: '💎', tag: 'Patterns', modeIdx: 0 },
          { n: 7, title: 'Lightning', sub: 'Speed Recall', color: '#0984E3', icon: '🔥', tag: 'Speed', modeIdx: 3 },
          { n: 8, title: 'Hex Grid', sub: 'Memory Draw', color: '#E17055', icon: '🔷', tag: 'Hard', modeIdx: 0 },
        ];
        const tops = topFilter === 'All' ? allTops
          : topFilter === 'Picked' ? allTops.filter((_, i) => i < 3)
          : allTops.filter(t => t.tag === topFilter);
        return (
          <View style={{ marginTop: sp(56) }}>
            {/* Filter pills */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: sp(-20), paddingLeft: sp(20), marginBottom: sp(22) }} contentContainerStyle={{ paddingRight: sp(20), gap: sp(10) }}>
              {filters.map(f => {
                const active = topFilter === f;
                return (
                  <TouchableOpacity key={f} onPress={() => setTopFilter(f)} style={{ paddingHorizontal: sp(18), paddingVertical: sp(10), borderRadius: sp(20), backgroundColor: active ? '#6C5CE7' : 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: active ? '#6C5CE7' : 'rgba(255,255,255,0.08)' }}>
                    <Txt style={{ fontSize: fs(13), fontWeight: '700', color: active ? '#fff' : 'rgba(255,255,255,0.5)' }}>{f === 'Picked' ? '💜 Picked' : f}</Txt>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            {/* Top 10 — title scrolls with cards */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: sp(-20), paddingLeft: sp(20) }} contentContainerStyle={{ paddingRight: sp(20), gap: sp(6), alignItems: 'center' }}>
              <View style={{ width: sp(100), marginRight: sp(10) }}>
                <Txt style={{ fontSize: fs(30), fontWeight: '900', lineHeight: fs(34) }}>Top 10</Txt>
                <Txt style={{ color: 'rgba(255,255,255,0.4)', fontSize: fs(13), marginTop: sp(4), lineHeight: fs(18) }}>Trending{'\n'}Challenges</Txt>
              </View>
              {tops.map((t) => (
                <TouchableOpacity key={t.n} onPress={() => play(MODES[t.modeIdx])} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Txt style={{ fontSize: fs(58), fontWeight: '900', color: 'rgba(255,255,255,0.08)', marginRight: sp(-6), zIndex: 1 }}>{t.n}</Txt>
                  <View style={{ width: sp(120), height: sp(140), borderRadius: sp(18), backgroundColor: t.color + '20', borderWidth: 1, borderColor: t.color + '30', padding: sp(12), justifyContent: 'space-between' }}>
                    <View style={{ width: sp(40), height: sp(40), borderRadius: sp(12), backgroundColor: t.color + '35', alignItems: 'center', justifyContent: 'center' }}>
                      <Txt style={{ fontSize: fs(18) }}>{t.icon}</Txt>
                    </View>
                    <View>
                      <Txt style={{ fontWeight: '800', fontSize: fs(12) }}>{t.title}</Txt>
                      <Txt style={{ color: 'rgba(255,255,255,0.4)', fontSize: fs(10), marginTop: sp(2) }}>{t.sub}</Txt>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        );
      })()}

      <TouchableOpacity onPress={() => setOnboardStep(0)} style={{ marginTop: 40, alignSelf: 'center' }}>
        <Txt style={{ color: 'rgba(255,255,255,0.25)', fontSize: 12 }}>Preview Onboarding</Txt>
      </TouchableOpacity>
    </View>
  );

  /* ═══ TAB: STATS ═══ */
  const renderStats = () => {
    const avg = Math.round(HISTORY.reduce((a, b) => a + b.s, 0) / HISTORY.length);
    const best = Math.max(...HISTORY.map(h => h.s));
    return (
      <View style={{ padding: sp(20) }}>
        <Txt style={{ fontSize: fs(26), fontWeight: '900', marginBottom: sp(24) }}>Statistics</Txt>

        <View style={{ flexDirection: 'row', gap: sp(10), marginBottom: sp(24) }}>
          {[{ l: 'Avg', v: `${avg}%`, c: '#6C5CE7' }, { l: 'Best', v: `${best}%`, c: '#00E676' }, { l: 'Games', v: '39', c: '#FDCB6E' }].map(x => (
            <View key={x.l} style={[st.card, { flex: 1, padding: sp(14), alignItems: 'center' }]}>
              <Txt style={{ fontSize: fs(11), color: 'rgba(255,255,255,0.4)', fontWeight: '600', marginBottom: sp(6) }}>{x.l}</Txt>
              <Txt style={{ fontSize: fs(20), fontWeight: '900', color: x.c }}>{x.v}</Txt>
            </View>
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: sp(6), marginBottom: sp(18) }}>
          {['week', 'month', 'all'].map(t => (
            <TouchableOpacity key={t} onPress={() => setSTab(t)} style={{ paddingHorizontal: sp(14), paddingVertical: sp(7), borderRadius: sp(10), backgroundColor: sTab === t ? '#6C5CE7' : 'rgba(255,255,255,0.04)' }}>
              <Txt style={{ fontSize: fs(13), fontWeight: '600', textTransform: 'capitalize' }}>{t}</Txt>
            </TouchableOpacity>
          ))}
        </View>

        <View style={[st.card, { borderRadius: sp(18), padding: sp(18), marginBottom: sp(24) }]}>
          <Txt style={{ fontSize: fs(13), fontWeight: '700', marginBottom: sp(14), color: 'rgba(255,255,255,0.6)' }}>Average Accuracy</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: sp(6), height: sp(100) }}>
            {HISTORY.map((h, i) => (
              <View key={i} style={{ flex: 1, alignItems: 'center', gap: sp(3) }}>
                <Txt style={{ fontSize: fs(9), fontWeight: '700', color: i === 6 ? '#6C5CE7' : 'rgba(255,255,255,0.4)' }}>{h.s}</Txt>
                <View style={{ width: '100%', height: h.s / best * sp(70), borderRadius: sp(5), backgroundColor: i === 6 ? '#6C5CE7' : 'rgba(108,92,231,0.2)' }} />
                <Txt style={{ fontSize: fs(9), fontWeight: '600', color: i === 6 ? '#fff' : 'rgba(255,255,255,0.3)' }}>{h.d}</Txt>
              </View>
            ))}
          </View>
        </View>

        <Txt style={{ fontSize: fs(12), fontWeight: '600', letterSpacing: 2, color: 'rgba(255,255,255,0.4)', marginBottom: sp(12) }}>MODE PERFORMANCE</Txt>
        {MODES.slice(0, 4).map((m, i) => {
          const ms = [82, 67, 71, 58][i];
          return (
            <View key={m.id} style={[st.card, { borderRadius: sp(14), padding: sp(12), marginBottom: sp(8), flexDirection: 'row', alignItems: 'center', gap: sp(12) }]}>
              <View style={{ width: sp(36), height: sp(36), borderRadius: sp(10), backgroundColor: m.color + '20', alignItems: 'center', justifyContent: 'center' }}>
                <Txt style={{ fontSize: fs(16) }}>{m.icon}</Txt>
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: sp(5) }}>
                  <Txt style={{ fontSize: fs(13), fontWeight: '700' }}>{m.name}</Txt>
                  <Txt style={{ fontSize: fs(13), fontWeight: '800', color: m.color }}>{ms}%</Txt>
                </View>
                <View style={{ width: '100%', height: sp(4), borderRadius: sp(2), backgroundColor: 'rgba(255,255,255,0.06)' }}>
                  <View style={{ width: `${ms}%`, height: '100%', borderRadius: sp(2), backgroundColor: m.color }} />
                </View>
              </View>
            </View>
          );
        })}

        <Txt style={{ fontSize: fs(12), fontWeight: '600', letterSpacing: 2, color: 'rgba(255,255,255,0.4)', marginTop: sp(20), marginBottom: sp(12) }}>RECENT GAMES</Txt>
        {RECENT.map((g, i) => {
          const m = MODES.find(x => x.id === g.m);
          return (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: sp(10), padding: sp(10), borderRadius: sp(10), backgroundColor: 'rgba(255,255,255,0.03)', marginBottom: sp(4) }}>
              <Txt style={{ fontSize: fs(14) }}>{m?.icon}</Txt>
              <Txt style={{ flex: 1, fontSize: fs(13), fontWeight: '600' }}>{m?.name}</Txt>
              <Txt style={{ fontSize: fs(13), fontWeight: '800', color: g.s >= 80 ? '#00E676' : g.s >= 60 ? '#FDCB6E' : '#FF5252' }}>{g.s}%</Txt>
              <Txt style={{ fontSize: fs(11), color: 'rgba(255,255,255,0.25)' }}>{g.t}</Txt>
            </View>
          );
        })}
      </View>
    );
  };

  /* ═══ TAB: DUEL ═══ */
  const renderDuel = () => {
    const stCfg = { won: { c: '#00E676', bg: 'rgba(0,230,118,0.1)', l: 'WON 🎉' }, lost: { c: '#FF5252', bg: 'rgba(255,82,82,0.1)', l: 'LOST 😤' }, pending: { c: '#FDCB6E', bg: 'rgba(253,203,110,0.1)', l: '⏳ YOUR TURN' } };
    const filtered = DUELS.filter(d => dTab === 'active' ? d.st === 'pending' : d.st !== 'pending');
    return (
      <View style={{ padding: sp(20) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: sp(24) }}>
          <Txt style={{ fontSize: fs(26), fontWeight: '900' }}>Duels</Txt>
          <View style={[st.card, { borderRadius: sp(10), paddingHorizontal: sp(12), paddingVertical: sp(6), flexDirection: 'row', alignItems: 'center', gap: sp(5) }]}>
            <Txt style={{ fontSize: fs(14) }}>🏆</Txt><Txt style={{ fontSize: fs(13), fontWeight: '700' }}>12W-3L</Txt>
          </View>
        </View>

        <TouchableOpacity onPress={() => play(MODES[0])} style={{ backgroundColor: '#6C5CE7', borderRadius: sp(18), padding: sp(18), marginBottom: sp(20), alignItems: 'center' }}>
          <Txt style={{ fontSize: fs(26), marginBottom: sp(6) }}>⚔️</Txt>
          <Txt style={{ fontSize: fs(16), fontWeight: '800' }}>Start New Duel</Txt>
          <Txt style={{ fontSize: fs(12), opacity: 0.7, marginTop: sp(4) }}>Challenge a random opponent</Txt>
        </TouchableOpacity>

        <View style={[st.card, { borderRadius: sp(14), padding: sp(14), marginBottom: sp(20), flexDirection: 'row', alignItems: 'center', gap: sp(12), borderStyle: 'dashed' }]}>
          <View style={{ width: sp(40), height: sp(40), borderRadius: sp(10), backgroundColor: 'rgba(108,92,231,0.15)', alignItems: 'center', justifyContent: 'center' }}>
            <Txt style={{ fontSize: fs(18) }}>🔗</Txt>
          </View>
          <View style={{ flex: 1 }}>
            <Txt style={{ fontSize: fs(14), fontWeight: '700' }}>Invite a Friend</Txt>
            <Txt style={{ fontSize: fs(12), color: 'rgba(255,255,255,0.4)' }}>Share a challenge link</Txt>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: sp(6), marginBottom: sp(18) }}>
          {['active', 'history'].map(t => (
            <TouchableOpacity key={t} onPress={() => setDTab(t)} style={{ paddingHorizontal: sp(14), paddingVertical: sp(7), borderRadius: sp(10), backgroundColor: dTab === t ? '#6C5CE7' : 'rgba(255,255,255,0.04)' }}>
              <Txt style={{ fontSize: fs(13), fontWeight: '600', textTransform: 'capitalize' }}>{t}</Txt>
            </TouchableOpacity>
          ))}
        </View>

        {filtered.length === 0 && (
          <View style={{ alignItems: 'center', padding: sp(36) }}>
            <Txt style={{ fontSize: fs(36), marginBottom: sp(10) }}>{dTab === 'active' ? '✨' : '📭'}</Txt>
            <Txt style={{ fontSize: fs(14), fontWeight: '600', color: 'rgba(255,255,255,0.3)' }}>{dTab === 'active' ? 'No pending duels' : 'No completed duels'}</Txt>
          </View>
        )}

        {filtered.map(d => {
          const cfg = stCfg[d.st];
          return (
            <TouchableOpacity key={d.id} onPress={() => d.st === 'pending' && play(MODES[0])} activeOpacity={d.st === 'pending' ? 0.7 : 1} style={[st.card, { borderRadius: sp(16), padding: sp(14), marginBottom: sp(10), borderColor: d.st === 'pending' ? 'rgba(253,203,110,0.3)' : 'rgba(255,255,255,0.06)' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp(12), marginBottom: sp(10) }}>
                <View style={{ width: sp(42), height: sp(42), borderRadius: sp(21), backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' }}>
                  <Txt style={{ fontSize: fs(20) }}>{d.av}</Txt>
                </View>
                <View style={{ flex: 1 }}>
                  <Txt style={{ fontSize: fs(14), fontWeight: '700' }}>{d.op}</Txt>
                  <Txt style={{ fontSize: fs(11), color: 'rgba(255,255,255,0.3)' }}>{d.t}</Txt>
                </View>
                <View style={{ backgroundColor: cfg.bg, borderRadius: sp(8), paddingHorizontal: sp(8), paddingVertical: sp(4) }}>
                  <Txt style={{ fontSize: fs(10), fontWeight: '800', color: cfg.c }}>{cfg.l}</Txt>
                </View>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: sp(10), padding: sp(8), paddingHorizontal: sp(14) }}>
                <View style={{ alignItems: 'center' }}>
                  <Txt style={{ fontSize: fs(10), color: 'rgba(255,255,255,0.3)', fontWeight: '600' }}>YOU</Txt>
                  <Txt style={{ fontSize: fs(18), fontWeight: '900', color: d.my ? (d.my > d.th ? '#00E676' : '#FF5252') : 'rgba(255,255,255,0.2)' }}>{d.my ?? '—'}</Txt>
                </View>
                <Txt style={{ fontSize: fs(14), color: 'rgba(255,255,255,0.12)', fontWeight: '800' }}>VS</Txt>
                <View style={{ alignItems: 'center' }}>
                  <Txt style={{ fontSize: fs(10), color: 'rgba(255,255,255,0.3)', fontWeight: '600' }}>THEM</Txt>
                  <Txt style={{ fontSize: fs(18), fontWeight: '900', color: 'rgba(255,255,255,0.5)' }}>{d.th}</Txt>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}

        <Txt style={{ fontSize: fs(12), fontWeight: '600', letterSpacing: 2, color: 'rgba(255,255,255,0.4)', marginTop: sp(20), marginBottom: sp(12) }}>DAILY LEADERBOARD</Txt>
        <View style={[st.card, { borderRadius: sp(14), overflow: 'hidden' }]}>
          {LEADERS.map((u, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: sp(10), padding: sp(10), paddingHorizontal: sp(14), backgroundColor: u.me ? 'rgba(108,92,231,0.1)' : 'transparent', borderBottomWidth: i < LEADERS.length - 1 ? 1 : 0, borderBottomColor: 'rgba(255,255,255,0.04)' }}>
              <Txt style={{ width: sp(24), textAlign: 'center', fontSize: fs(12), fontWeight: '800', color: u.r <= 3 ? ['#FFD700', '#C0C0C0', '#CD7F32'][u.r-1] : 'rgba(255,255,255,0.3)' }}>{u.r <= 3 ? ['🥇','🥈','🥉'][u.r-1] : `#${u.r}`}</Txt>
              <Txt style={{ fontSize: fs(16) }}>{u.av}</Txt>
              <Txt style={{ flex: 1, fontSize: fs(13), fontWeight: u.me ? '800' : '600', color: u.me ? '#6C5CE7' : '#fff' }}>{u.n}</Txt>
              <Txt style={{ fontSize: fs(14), fontWeight: '800', color: u.me ? '#6C5CE7' : 'rgba(255,255,255,0.5)' }}>{u.s}%</Txt>
            </View>
          ))}
        </View>
      </View>
    );
  };

  /* ═══ TAB: PROFILE ═══ */
  const renderProfile = () => (
    <View style={{ padding: sp(20) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp(16), marginBottom: sp(28) }}>
        <View style={{ width: sp(66), height: sp(66), borderRadius: sp(33), backgroundColor: '#6C5CE7', alignItems: 'center', justifyContent: 'center' }}>
          <Txt style={{ fontSize: fs(28) }}>⭐</Txt>
        </View>
        <View style={{ flex: 1 }}>
          <Txt style={{ fontSize: fs(20), fontWeight: '900' }}>Player_742</Txt>
          <Txt style={{ fontSize: fs(12), color: 'rgba(255,255,255,0.4)', marginTop: sp(2) }}>Member since Feb 2026</Txt>
          <TouchableOpacity onPress={() => setPro(!pro)} style={{ marginTop: sp(6), alignSelf: 'flex-start', backgroundColor: pro ? 'rgba(108,92,231,0.2)' : '#6C5CE7', borderRadius: sp(8), paddingHorizontal: sp(10), paddingVertical: sp(3) }}>
            <Txt style={{ fontSize: fs(10), fontWeight: '800', color: pro ? '#6C5CE7' : '#fff' }}>✨ {pro ? 'PRO MEMBER' : 'UPGRADE TO PRO'}</Txt>
          </TouchableOpacity>
        </View>
      </View>

      <TouchableOpacity onPress={() => play(MODES[0])} style={{ backgroundColor: '#EE5A24', borderRadius: sp(20), padding: sp(18), marginBottom: sp(24) }}>
        <Txt style={{ fontSize: fs(11), fontWeight: '700', letterSpacing: 2, opacity: 0.8, marginBottom: sp(4) }}>DAILY CHALLENGE</Txt>
        <Txt style={{ fontSize: fs(18), fontWeight: '800' }}>Pattern #{new Date().getDate()}</Txt>
        <Txt style={{ fontSize: fs(12), opacity: 0.7, marginTop: sp(4) }}>1,247 attempts today</Txt>
      </TouchableOpacity>

      <View style={{ flexDirection: 'row', gap: sp(8), marginBottom: sp(28) }}>
        {[{ l: 'Level', v: '14' }, { l: 'Streak', v: '3🔥' }, { l: 'Games', v: '187' }, { l: 'Duels', v: '12W' }].map(s => (
          <View key={s.l} style={[st.card, { flex: 1, padding: sp(12), alignItems: 'center' }]}>
            <Txt style={{ fontSize: fs(16), fontWeight: '900' }}>{s.v}</Txt>
            <Txt style={{ fontSize: fs(9), color: 'rgba(255,255,255,0.35)', fontWeight: '600', marginTop: sp(3) }}>{s.l}</Txt>
          </View>
        ))}
      </View>

      <View style={{ backgroundColor: 'rgba(0,230,118,0.08)', borderWidth: 1, borderColor: 'rgba(0,230,118,0.15)', borderRadius: sp(16), padding: sp(18), marginBottom: sp(28) }}>
        <Txt style={{ fontSize: fs(11), color: 'rgba(255,255,255,0.5)', fontWeight: '600', letterSpacing: 1, marginBottom: sp(6) }}>YOUR MEMORY AGE</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: sp(8) }}>
          <Txt style={{ fontSize: fs(40), fontWeight: '900', color: '#00E676' }}>24</Txt>
          <Txt style={{ fontSize: fs(14), color: 'rgba(255,255,255,0.5)' }}>years old</Txt>
        </View>
        <Txt style={{ fontSize: fs(12), color: 'rgba(255,255,255,0.35)', marginTop: sp(3) }}>Better than 73% of users your age</Txt>
      </View>

      <Txt style={{ fontSize: fs(12), fontWeight: '600', letterSpacing: 2, color: 'rgba(255,255,255,0.4)', marginBottom: sp(12) }}>ACHIEVEMENTS</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp(8), marginBottom: sp(28) }}>
        {ACHS.map((a, i) => (
          <View key={i} style={[st.card, { width: '48%', padding: sp(12), opacity: a.ok ? 1 : 0.4, borderColor: a.ok ? 'rgba(108,92,231,0.2)' : 'rgba(255,255,255,0.06)' }]}>
            <Txt style={{ fontSize: fs(22), marginBottom: sp(6) }}>{a.i}</Txt>
            <Txt style={{ fontSize: fs(12), fontWeight: '700' }}>{a.n}</Txt>
            <Txt style={{ fontSize: fs(10), color: 'rgba(255,255,255,0.35)', marginTop: sp(2) }}>{a.d}</Txt>
            {a.ok && <Txt style={{ fontSize: fs(9), color: '#00E676', fontWeight: '700', marginTop: sp(5) }}>✓ UNLOCKED</Txt>}
          </View>
        ))}
      </View>

      <Txt style={{ fontSize: fs(12), fontWeight: '600', letterSpacing: 2, color: 'rgba(255,255,255,0.4)', marginBottom: sp(12) }}>SETTINGS</Txt>
      <View style={[st.card, { borderRadius: sp(14), overflow: 'hidden', marginBottom: sp(20) }]}>
        {[{ l: 'Notifications', v: notif, set: setNotif, ic: '🔔' }, { l: 'Sound', v: sound, set: setSound, ic: '🔊' }, { l: 'Haptics', v: hapticOn, set: setHapticOn, ic: '📳' }].map((x, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: sp(12), padding: sp(13), paddingHorizontal: sp(14), borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.04)' }}>
            <Txt style={{ fontSize: fs(16) }}>{x.ic}</Txt>
            <Txt style={{ flex: 1, fontSize: fs(14), fontWeight: '600' }}>{x.l}</Txt>
            <Switch value={x.v} onValueChange={x.set} trackColor={{ false: 'rgba(255,255,255,0.1)', true: '#6C5CE7' }} thumbColor='#fff' />
          </View>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp(12), padding: sp(13), paddingHorizontal: sp(14) }}>
          <Txt style={{ fontSize: fs(16) }}>🎯</Txt>
          <Txt style={{ flex: 1, fontSize: fs(14), fontWeight: '600' }}>Pass Threshold</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp(8) }}>
            <TouchableOpacity onPress={() => setPassThreshold(v => Math.max(40, v - 10))} style={{ width: sp(28), height: sp(28), borderRadius: sp(8), backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' }}>
              <Txt style={{ fontSize: fs(16), fontWeight: '700' }}>−</Txt>
            </TouchableOpacity>
            <Txt style={{ fontSize: fs(14), fontWeight: '800', color: '#6C5CE7', minWidth: sp(36), textAlign: 'center' }}>{passThreshold}%</Txt>
            <TouchableOpacity onPress={() => setPassThreshold(v => Math.min(90, v + 10))} style={{ width: sp(28), height: sp(28), borderRadius: sp(8), backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' }}>
              <Txt style={{ fontSize: fs(16), fontWeight: '700' }}>+</Txt>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <View style={[st.card, { borderRadius: sp(14), overflow: 'hidden', marginBottom: sp(24) }]}>
        {[{ic:'⭐',t:'Rate App'},{ic:'📤',t:'Share'},{ic:'🔒',t:'Privacy'},{ic:'📄',t:'Terms'},{ic:'💬',t:'Support'}].map((l, i) => (
          <TouchableOpacity key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: sp(12), padding: sp(12), paddingHorizontal: sp(14), borderBottomWidth: i < 4 ? 1 : 0, borderBottomColor: 'rgba(255,255,255,0.04)' }}>
            <Txt style={{ fontSize: fs(14) }}>{l.ic}</Txt>
            <Txt style={{ flex: 1, fontSize: fs(13), fontWeight: '600' }}>{l.t}</Txt>
            <Txt style={{ color: 'rgba(255,255,255,0.15)' }}>›</Txt>
          </TouchableOpacity>
        ))}
      </View>

      <Txt style={{ textAlign: 'center', fontSize: 11, color: 'rgba(255,255,255,0.15)' }}>Memory Trace v1.0.0</Txt>
    </View>
  );

  /* ═══ STREAK SCREEN ═══ */
  /* ═══ PAYWALL SCREEN ═══ */
  if (showPaywall) {
    const features = [
      { icon: '🧠', text: 'Unlimited\ntraining\nmodes' },
      { icon: '📊', text: 'Advanced\nstatistics &\ninsights' },
      { icon: '🏆', text: '500+ Patterns\nto choose\nfrom' },
    ];
    return (
      <View style={{ flex: 1, backgroundColor: '#0A0A1A' }}>
        <ScrollView contentContainerStyle={{ paddingBottom: sp(40) }}>
          {/* Header gradient area */}
          <View style={{ backgroundColor: '#1a1050', paddingTop: sp(60), paddingBottom: sp(30) }}>
            <TouchableOpacity onPress={() => setShowPaywall(false)} style={{ position: 'absolute', top: sp(56), right: sp(20), width: sp(36), height: sp(36), borderRadius: sp(18), backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center', zIndex: 10 }}>
              <Txt style={{ fontSize: fs(18), fontWeight: '700' }}>✕</Txt>
            </TouchableOpacity>

            <Txt style={{ fontSize: fs(26), fontWeight: '900', textAlign: 'center', lineHeight: fs(34), paddingHorizontal: sp(30), marginTop: sp(20) }}>Unlock Your Full{'\n'}Brain Potential</Txt>
            <Txt style={{ fontSize: fs(14), color: 'rgba(255,255,255,0.5)', textAlign: 'center', marginTop: sp(8) }}>with Memory Trace Pro</Txt>

            {/* Feature cards */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: sp(28), paddingLeft: sp(20) }} contentContainerStyle={{ paddingRight: sp(20), gap: sp(12) }}>
              {features.map((f, i) => (
                <View key={i} style={{ width: sp(160), height: sp(180), borderRadius: sp(20), backgroundColor: 'rgba(108,92,231,0.2)', padding: sp(16), justifyContent: 'flex-end' }}>
                  <Txt style={{ fontSize: fs(36), marginBottom: sp(10) }}>{f.icon}</Txt>
                  <Txt style={{ fontSize: fs(14), fontWeight: '700', lineHeight: fs(20) }}>{f.text}</Txt>
                </View>
              ))}
            </ScrollView>

            <View style={{ alignItems: 'center', marginTop: sp(24) }}>
              <Txt style={{ fontSize: fs(16), fontWeight: '800' }}>7 Days <Txt style={{ color: '#00E676', fontWeight: '800', fontSize: fs(16) }}>FREE</Txt></Txt>
              <Txt style={{ fontSize: fs(13), color: 'rgba(255,255,255,0.5)', marginTop: sp(4) }}>⚡ Easy Cancellation</Txt>
            </View>
          </View>

          {/* Pricing section */}
          <View style={{ padding: sp(20), maxWidth: IS_TABLET ? 800 : undefined, alignSelf: IS_TABLET ? 'center' : undefined, width: IS_TABLET ? '100%' : undefined }}>
            <Txt style={{ color: '#00E676', fontWeight: '800', fontSize: fs(16), textAlign: 'center', marginBottom: sp(16) }}>Nothing to pay today</Txt>

            {/* Plan toggle */}
            <View style={{ flexDirection: 'row', gap: sp(10), marginBottom: sp(16) }}>
              <TouchableOpacity onPress={() => setPlanType('monthly')} style={{ flex: 1, padding: sp(16), borderRadius: sp(16), borderWidth: 1.5, borderColor: planType === 'monthly' ? '#6C5CE7' : 'rgba(255,255,255,0.08)', backgroundColor: planType === 'monthly' ? 'rgba(108,92,231,0.1)' : 'rgba(255,255,255,0.03)', alignItems: 'center' }}>
                <View style={{ width: sp(20), height: sp(20), borderRadius: sp(10), borderWidth: 2, borderColor: planType === 'monthly' ? '#6C5CE7' : 'rgba(255,255,255,0.2)', backgroundColor: planType === 'monthly' ? '#6C5CE7' : 'transparent', marginBottom: sp(8) }} />
                <Txt style={{ fontWeight: '800', fontSize: fs(16) }}>Monthly</Txt>
                <Txt style={{ color: 'rgba(255,255,255,0.4)', fontSize: fs(12), marginTop: sp(4) }}>$9.99/mo</Txt>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setPlanType('yearly')} style={{ flex: 1, padding: sp(16), borderRadius: sp(16), borderWidth: 1.5, borderColor: planType === 'yearly' ? '#6C5CE7' : 'rgba(255,255,255,0.08)', backgroundColor: planType === 'yearly' ? 'rgba(108,92,231,0.1)' : 'rgba(255,255,255,0.03)', alignItems: 'center' }}>
                <View style={{ width: sp(20), height: sp(20), borderRadius: sp(10), borderWidth: 2, borderColor: planType === 'yearly' ? '#6C5CE7' : 'rgba(255,255,255,0.2)', backgroundColor: planType === 'yearly' ? '#6C5CE7' : 'transparent', marginBottom: sp(8) }} />
                <Txt style={{ fontWeight: '800', fontSize: fs(16) }}>Yearly</Txt>
                <Txt style={{ color: 'rgba(255,255,255,0.4)', fontSize: fs(12), marginTop: sp(4) }}>$49.99/yr</Txt>
                <View style={{ position: 'absolute', top: sp(-10), right: sp(-6), backgroundColor: '#6C5CE7', borderRadius: sp(10), paddingHorizontal: sp(8), paddingVertical: sp(3) }}>
                  <Txt style={{ fontSize: fs(10), fontWeight: '800' }}>Save 58%</Txt>
                </View>
              </TouchableOpacity>
            </View>

            <Txt style={{ textAlign: 'center', color: 'rgba(255,255,255,0.4)', fontSize: fs(13), marginBottom: sp(20), lineHeight: fs(18) }}>
              {planType === 'yearly' ? '7 Day Free Trial, Then Billed Yearly\nAt $49.99/yr' : '7 Day Free Trial, Then Billed\nMonthly At $9.99/mo'}
            </Txt>

            {/* Continue button */}
            <TouchableOpacity onPress={() => { setPro(true); setShowPaywall(false); }} style={{ backgroundColor: '#FDCB6E', borderRadius: sp(20), padding: sp(18), alignItems: 'center', marginBottom: sp(16) }}>
              <Txt style={{ fontWeight: '900', fontSize: fs(17), color: '#1a1a2e' }}>Continue</Txt>
            </TouchableOpacity>

            <Txt style={{ textAlign: 'center', color: 'rgba(255,255,255,0.25)', fontSize: fs(11), lineHeight: fs(16) }}>Recurring billing. Cancel anytime.{'\n'}Terms of Use · Privacy Policy</Txt>
          </View>
        </ScrollView>
      </View>
    );
  }

  if (showStreak) {
    const streak = 3;
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const todayDate = now.getDate();
    const monthName = now.toLocaleString('en', { month: 'long' });
    const firstDay = (new Date(year, month, 1).getDay() + 6) % 7; // 0=Mon
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const dayLabels = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
    const streakDays = [];
    for (let i = 0; i < streak; i++) streakDays.push(todayDate - i);
    const cells = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    const progressPct = Math.min(100, (streak / 3) * 100);

    return (
      <View style={{ flex: 1, backgroundColor: '#0A0A1A' }}>
        <ScrollView contentContainerStyle={{ paddingBottom: sp(40) }}>
          {/* Purple header */}
          <View style={{ backgroundColor: '#6C5CE7', borderBottomLeftRadius: sp(28), borderBottomRightRadius: sp(28), paddingTop: sp(70), paddingHorizontal: sp(24), paddingBottom: sp(40) }}>
            <TouchableOpacity onPress={() => { setShowStreak(false); setTimeout(() => mainScrollRef.current?.scrollTo({ y: 0, animated: false }), 50); }} style={{ position: 'absolute', top: sp(56), right: sp(20), width: sp(36), height: sp(36), borderRadius: sp(18), backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center', zIndex: 10 }}>
              <Txt style={{ fontSize: fs(18), fontWeight: '700' }}>✕</Txt>
            </TouchableOpacity>
            <Txt style={{ fontSize: fs(28), fontWeight: '900', marginBottom: sp(8) }}>Streaks</Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp(8) }}>
              <Txt style={{ fontSize: fs(64), fontWeight: '900' }}>{streak}</Txt>
              <Txt style={{ fontSize: fs(40) }}>🔥</Txt>
            </View>
          </View>

          <View style={{ padding: sp(20), maxWidth: IS_TABLET ? 800 : undefined, alignSelf: IS_TABLET ? 'center' : undefined, width: IS_TABLET ? '100%' : undefined }}>
            {/* Build your streak card */}
            <View style={{ backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: sp(18), padding: sp(16), flexDirection: 'row', alignItems: 'center', gap: sp(12), marginBottom: sp(16) }}>
              <View style={{ width: sp(42), height: sp(42), borderRadius: sp(21), backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' }}>
                <Txt style={{ fontSize: fs(20) }}>🔥</Txt>
              </View>
              <View style={{ flex: 1 }}>
                <Txt style={{ fontWeight: '800', fontSize: fs(15), marginBottom: sp(3) }}>Build your streak!</Txt>
                <Txt style={{ color: 'rgba(255,255,255,0.5)', fontSize: fs(12), lineHeight: fs(17) }}>Play daily to grow your streak, unlock rewards, and earn more gems!</Txt>
              </View>
              <TouchableOpacity onPress={() => { setShowStreak(false); setTimeout(() => mainScrollRef.current?.scrollTo({ y: 0, animated: false }), 50); }}>
                <Txt style={{ fontSize: fs(18), color: 'rgba(255,255,255,0.3)' }}>✕</Txt>
              </TouchableOpacity>
            </View>

            {/* Challenge card */}
            <View style={{ backgroundColor: 'rgba(108,92,231,0.12)', borderRadius: sp(20), padding: sp(18), marginBottom: sp(20), borderWidth: 1, borderColor: 'rgba(108,92,231,0.2)' }}>
              <Txt style={{ fontWeight: '900', fontSize: fs(18), marginBottom: sp(4) }}>Get a 3 day streak</Txt>
              <Txt style={{ color: 'rgba(255,255,255,0.5)', fontSize: fs(13), marginBottom: sp(16), lineHeight: fs(18) }}>Keep your streak for 3 days to win a treasure chest. 🎁</Txt>
              <View style={{ height: sp(8), borderRadius: sp(4), backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                <View style={{ width: `${progressPct}%`, height: '100%', borderRadius: sp(4), backgroundColor: '#FDCB6E' }} />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: sp(8) }}>
                <Txt style={{ fontSize: fs(12), color: 'rgba(255,255,255,0.4)' }}>🔥 {streak}/3 days</Txt>
                <Txt style={{ fontSize: fs(12), color: 'rgba(255,255,255,0.4)' }}>🏆 Reward</Txt>
              </View>
            </View>

            {/* Calendar */}
            <View style={{ backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: sp(20), padding: sp(18), marginBottom: sp(20) }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: sp(18) }}>
                <Txt style={{ fontSize: fs(17), fontWeight: '800' }}>{monthName} {year}</Txt>
              </View>
              <View style={{ flexDirection: 'row', marginBottom: sp(10) }}>
                {dayLabels.map(d => (
                  <View key={d} style={{ flex: 1, alignItems: 'center' }}>
                    <Txt style={{ fontSize: fs(12), fontWeight: '700', color: 'rgba(255,255,255,0.35)' }}>{d}</Txt>
                  </View>
                ))}
              </View>
              {(() => {
                const rows = [];
                for (let r = 0; r < Math.ceil(cells.length / 7); r++) {
                  const week = cells.slice(r * 7, r * 7 + 7);
                  rows.push(
                    <View key={r} style={{ flexDirection: 'row', marginBottom: sp(6) }}>
                      {week.map((d, ci) => {
                        const isToday = d === todayDate;
                        const isStreak = d && streakDays.includes(d);
                        const isPast = d && d < todayDate;
                        return (
                          <View key={ci} style={{ flex: 1, alignItems: 'center', paddingVertical: sp(6) }}>
                            {d ? (
                              <View style={{ width: sp(34), height: sp(34), borderRadius: sp(17), backgroundColor: isToday ? '#FDCB6E' : isStreak ? 'rgba(108,92,231,0.35)' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                                <Txt style={{ fontSize: fs(14), fontWeight: isToday || isStreak ? '800' : '500', color: isToday ? '#1a1a2e' : isPast ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.3)' }}>{d}</Txt>
                                {isStreak && !isToday && <Txt style={{ fontSize: fs(8), marginTop: -2 }}>🔥</Txt>}
                              </View>
                            ) : <View style={{ width: sp(34), height: sp(34) }} />}
                          </View>
                        );
                      })}
                    </View>
                  );
                }
                return rows;
              })()}
            </View>

            {/* Streak Freeze */}
            <View style={{ backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: sp(20), padding: sp(18), marginBottom: sp(20) }}>
              <Txt style={{ fontWeight: '900', fontSize: fs(17), marginBottom: sp(6) }}>Streak Freeze</Txt>
              <Txt style={{ color: 'rgba(255,255,255,0.45)', fontSize: fs(13), lineHeight: fs(18), marginBottom: sp(14) }}>Protect your streak if you miss a day of playing. Use gems to activate.</Txt>
              <TouchableOpacity style={{ backgroundColor: '#6C5CE7', borderRadius: sp(14), padding: sp(14), alignItems: 'center' }}>
                <Txt style={{ fontWeight: '800', fontSize: fs(14) }}>Activate for 50 💎</Txt>
              </TouchableOpacity>
            </View>

          </View>
        </ScrollView>
      </View>
    );
  }

  /* ═══ MAIN LAYOUT ═══ */
  return (
    <View style={{ flex: 1, backgroundColor: '#0A0A1A' }}>
      <ScrollView ref={mainScrollRef} contentContainerStyle={{ paddingBottom: sp(10), paddingTop: sp(70), maxWidth: IS_TABLET ? 960 : undefined, alignSelf: IS_TABLET ? 'center' : undefined, width: IS_TABLET ? '100%' : undefined }}>
        {tab === 'home' && renderHome()}
        {tab === 'stats' && renderStats()}
        {tab === 'duel' && renderDuel()}
        {tab === 'profile' && renderProfile()}
      </ScrollView>

      <View style={st.tabBar}>
        {[
          { key: 'home', icon: (c, active) => (
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
              <Path d="M2 12.2039C2 9.91549 2 8.77128 2.5192 7.82274C3.0384 6.87421 3.98695 6.28551 5.88403 5.10813L7.88403 3.86687C9.88939 2.62229 10.8921 2 12 2C13.1079 2 14.1106 2.62229 16.116 3.86687L18.116 5.10812C20.0131 6.28551 20.9616 6.87421 21.4808 7.82274C22 8.77128 22 9.91549 22 12.2039V13.725C22 17.6258 22 19.5763 20.8284 20.7881C19.6569 22 17.7712 22 14 22H10C6.22876 22 4.34315 22 3.17157 20.7881C2 19.5763 2 17.6258 2 13.725V12.2039Z" fill={active ? c : 'none'} stroke={c} strokeWidth={1.5} />
            </Svg>
          )},
          { key: 'stats', icon: (c, active) => (
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
              <Path d="M16.25 3.95525C16.25 3.52244 16.2499 3.12561 16.2933 2.8028C16.3411 2.44732 16.4535 2.07159 16.7626 1.76257C17.0716 1.45355 17.4473 1.3411 17.8028 1.29331C18.1256 1.24991 18.5224 1.24995 18.9553 1.25H19.0448C19.4776 1.24995 19.8744 1.24991 20.1972 1.29331C20.5527 1.3411 20.9284 1.45355 21.2374 1.76257C21.5465 2.07159 21.6589 2.44732 21.7067 2.8028C21.7501 3.12561 21.7501 3.52245 21.75 3.95526V17.0448C21.7501 17.4776 21.7501 17.8744 21.7067 18.1972C21.6589 18.5527 21.5465 18.9284 21.2374 19.2374C20.9284 19.5465 20.5527 19.6589 20.1972 19.7067C19.8744 19.7501 19.4776 19.7501 19.0448 19.75H18.9553C18.5224 19.7501 18.1256 19.7501 17.8028 19.7067C17.4473 19.6589 17.0716 19.5465 16.7626 19.2374C16.4535 18.9284 16.3411 18.5527 16.2933 18.1972C16.2499 17.8744 16.25 17.4776 16.25 17.0448V3.95525Z" fill={active ? c : 'none'} stroke={active ? 'none' : c} strokeWidth={1.5} />
              <Path d="M9.25 6.95526C9.24995 6.52244 9.24991 6.12561 9.29331 5.8028C9.3411 5.44732 9.45355 5.07159 9.76257 4.76257C10.0716 4.45355 10.4473 4.3411 10.8028 4.29331C11.1256 4.24991 11.5224 4.24995 11.9553 4.25H12.0448C12.4776 4.24995 12.8744 4.24991 13.1972 4.29331C13.5527 4.3411 13.9284 4.45355 14.2374 4.76257C14.5465 5.07159 14.6589 5.44732 14.7067 5.8028C14.7501 6.12561 14.7501 6.52243 14.75 6.95524V17.0448C14.7501 17.4776 14.7501 17.8744 14.7067 18.1972C14.6589 18.5527 14.5465 18.9284 14.2374 19.2374C13.9284 19.5465 13.5527 19.6589 13.1972 19.7067C12.8744 19.7501 12.4776 19.7501 12.0448 19.75H11.9553C11.5225 19.7501 11.1256 19.7501 10.8028 19.7067C10.4473 19.6589 10.0716 19.5465 9.76257 19.2374C9.45355 18.9284 9.3411 18.5527 9.29331 18.1972C9.24991 17.8744 9.24995 17.4776 9.25 17.0448V6.95526Z" fill={active ? c : 'none'} stroke={active ? 'none' : c} strokeWidth={1.5} />
              <Path d="M2.25 10.9553C2.24995 10.5224 2.24991 10.1256 2.29331 9.8028C2.3411 9.44732 2.45355 9.07159 2.76257 8.76257C3.07159 8.45355 3.44732 8.3411 3.8028 8.29331C4.12561 8.24991 4.52244 8.24995 4.95526 8.25H5.04476C5.47757 8.24995 5.8744 8.24991 6.19721 8.29331C6.5527 8.3411 6.92842 8.45355 7.23744 8.76257C7.54647 9.07159 7.65891 9.44732 7.70671 9.8028C7.75011 10.1256 7.75006 10.5224 7.75001 10.9553V17.0448C7.75006 17.4776 7.75011 17.8744 7.70671 18.1972C7.65891 18.5527 7.54647 18.9284 7.23744 19.2374C6.92842 19.5465 6.5527 19.6589 6.19721 19.7067C5.8744 19.7501 5.47757 19.7501 5.04475 19.75H4.95526C4.52245 19.7501 4.12561 19.7501 3.8028 19.7067C3.44732 19.6589 3.07159 19.5465 2.76257 19.2374C2.45355 18.9284 2.3411 18.5527 2.29331 18.1972C2.24991 17.8744 2.24995 17.4776 2.25 17.0448V10.9553Z" fill={active ? c : 'none'} stroke={active ? 'none' : c} strokeWidth={1.5} />
              <Path d="M2.25 22C2.25 21.5858 2.58579 21.25 3 21.25H21C21.4142 21.25 21.75 21.5858 21.75 22C21.75 22.4142 21.4142 22.75 21 22.75H3C2.58579 22.75 2.25 22.4142 2.25 22Z" fill={c} />
            </Svg>
          )},
          { key: 'duel', icon: (c) => (
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
              <Path d="M6 4l3 3-4 4 2 2 4-4 3 3V4H6z" stroke={c} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
              <Path d="M18 20l-3-3 4-4-2-2-4 4-3-3v8h8z" stroke={c} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          )},
          { key: 'profile', icon: (c) => (
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
              <Circle cx={12} cy={8} r={4.5} stroke={c} strokeWidth={1.8} />
              <Path d="M4 21c0-3.5 3.6-6.5 8-6.5s8 3 8 6.5" stroke={c} strokeWidth={1.8} strokeLinecap="round" />
            </Svg>
          )},
        ].map(t => {
          const active = tab === t.key;
          const color = active ? '#fff' : 'rgba(255,255,255,0.3)';
          return (
            <TouchableOpacity key={t.key} onPress={() => setTab(t.key)} style={{ alignItems: 'center', paddingHorizontal: 16, paddingVertical: 6 }}>
              {t.icon(color, active)}
              {active && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: '#6C5CE7', marginTop: 5 }} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A', paddingTop: sp(70), alignItems: 'center' },
  header: { width: '100%', maxWidth: IS_TABLET ? 920 : 420, paddingHorizontal: sp(20), flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: sp(6) },
  level: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: sp(8), paddingHorizontal: sp(10), paddingVertical: sp(4) },
  badge: { backgroundColor: 'rgba(108,92,231,0.12)', borderRadius: sp(20), paddingHorizontal: sp(14), paddingVertical: sp(6) },
  svgWrap: { backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: sp(24), borderWidth: 2, overflow: 'hidden' },
  card: { backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: sp(12), borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  largeCard: { backgroundColor: 'rgba(108,92,231,0.08)', borderRadius: sp(20), padding: sp(16), borderWidth: 1, borderColor: 'rgba(108,92,231,0.12)' },
  statCard: { flex: 1, borderRadius: sp(12), padding: sp(12), marginHorizontal: sp(6), alignItems: 'center' },
  primaryBtn: { padding: sp(14), borderRadius: sp(12), alignItems: 'center', justifyContent: 'center' },
  tabBar: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)', flexDirection: 'row', justifyContent: 'space-around', paddingTop: sp(10), paddingBottom: sp(34), backgroundColor: 'rgba(10,10,26,0.95)' },
});
