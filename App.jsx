import React, { useState, useRef, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Dimensions } from 'react-native';
import Svg, { Polyline, Line, Circle } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { Audio } from 'expo-av';
import { useFonts, Outfit_400Regular, Outfit_700Bold } from '@expo-google-fonts/outfit';
import { SpaceMono_400Regular } from '@expo-google-fonts/space-mono';
import AppLoading from 'expo-app-loading';
import Animated, { useSharedValue, useAnimatedProps, withTiming, Easing } from 'react-native-reanimated';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPolyline = Animated.createAnimatedComponent(Polyline);

/* Data (copied/adapted) */
const MODES = [
  { id: 'memory', name: 'Memory Draw', icon: '🧠', desc: 'Запомни узор за 2 сек', color: '#6C5CE7' },
  { id: 'fade', name: 'Fade Trace', icon: '👻', desc: 'Узор исчезает пока рисуешь', color: '#00B894' },
  { id: 'mirror', name: 'Blind Mirror', icon: '🪞', desc: 'Дорисуй вторую половину', color: '#E17055' },
  { id: 'speed', name: 'Speed Recall', icon: '⚡', desc: 'Запомни серию фигур', color: '#0984E3' },
  { id: 'ghost', name: 'Ghost Path', icon: '🌀', desc: 'Повтори маршрут линии', color: '#FDCB6E' },
];

const PATTERNS = {
  memory: [
    (s) => {
      const cx = s/2, cy = s/2, r = s*0.38, ir = s*0.15, pts = [];
      for (let i = 0; i < 5; i++) {
        const aO = -Math.PI/2 + i*2*Math.PI/5, aI = aO + Math.PI/5;
        pts.push([cx + r*Math.cos(aO), cy + r*Math.sin(aO)]);
        pts.push([cx + ir*Math.cos(aI), cy + ir*Math.sin(aI)]);
      }
      return pts;
    },
    (s) => [[s/2, s*0.12], [s*0.88, s*0.88], [s*0.12, s*0.88], [s/2, s*0.12]],
    (s) => [[s/2, s*0.08], [s*0.88, s/2], [s/2, s*0.92], [s*0.12, s/2], [s/2, s*0.08]],
    (s) => [[s/2, s*0.15], [s*0.85, s*0.45], [s*0.65, s*0.45], [s*0.65, s*0.85], [s*0.35, s*0.85], [s*0.35, s*0.45], [s*0.15, s*0.45], [s/2, s*0.15]],
  ],
  fade: [(s) => {
    const p = [];
    for (let i = 0; i <= 40; i++) { const t = i/40; p.push([s*0.15 + t*s*0.7, s/2 + Math.sin(t*Math.PI*3)*s*0.25]); }
    return p;
  }],
  mirror: [(s) => [[s*0.5, s*0.12], [s*0.8, s*0.3], [s*0.65, s*0.55], [s*0.9, s*0.75], [s*0.5, s*0.88]]],
  speed: [
    (s) => [[s*0.2, s*0.2], [s*0.8, s*0.2], [s*0.8, s*0.8], [s*0.2, s*0.8], [s*0.2, s*0.2]],
    (s) => {
      const cx = s/2, cy = s/2, r = s*0.35, p = [];
      for (let i = 0; i <= 32; i++) { const a = i/32*Math.PI*2; p.push([cx + r*Math.cos(a), cy + r*Math.sin(a)]); }
      return p;
    },
    (s) => [[s/2, s*0.15], [s*0.85, s*0.85], [s*0.15, s*0.85], [s/2, s*0.15]],
  ],
  ghost: [(s) => {
    const p = [];
    for (let i = 0; i <= 50; i++) { const t = i/50; p.push([s*0.1 + t*s*0.8, s*0.5 + Math.sin(t*Math.PI*2.5)*s*0.3]); }
    return p;
  }],
};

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
  let total = 0;
  for (const dp of drawn) {
    let min = Infinity;
    for (const op of sampled) {
      const d = Math.hypot(dp[0] - op[0], dp[1] - op[1]);
      if (d < min) min = d;
    }
    total += min;
  }
  return Math.max(0, Math.min(100, Math.round((1 - total / drawn.length / (size * 0.15)) * 100)));
}

export default function App() {
  const [fontsLoaded] = useFonts({ Outfit_400Regular, Outfit_700Bold, SpaceMono_400Regular });
  if (!fontsLoaded) return <AppLoading />;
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

  const timers = useRef({});
  const containerRef = useRef(null);
  const SIZE = Math.min(Dimensions.get('window').width - 40, 360);
  const fade = useSharedValue(1);
  const ghost = useSharedValue(0);
  const resultProgress = useSharedValue(0);

  const patternAnimatedProps = useAnimatedProps(() => ({ opacity: fade.value }));
  const ghostAnimatedProps = useAnimatedProps(() => ({ opacity: ghost.value }));
  const circleAnimatedProps = useAnimatedProps(() => {
    const c = 2 * Math.PI * 48;
    const prog = resultProgress.value;
    const dash = c * prog;
    return { strokeDasharray: `${dash} ${Math.max(0, c - dash)}`, strokeDashoffset: `${c * (1 - prog)}` };
  });

  useEffect(() => {
    return () => {
      clearTimeout(timers.current.main);
      cancelAnimationFrame(timers.current.fade);
      cancelAnimationFrame(timers.current.ghost);
    };
  }, []);

  const play = useCallback((m) => {
    clearTimeout(timers.current.main);
    cancelAnimationFrame(timers.current.fade);
    cancelAnimationFrame(timers.current.ghost);
    setMode(m);
    setGameActive(true);
    setPhase('showing');
    setDrawn([]);
    setScore(null);
    fade.value = 1;
    ghost.value = 0;
    setSIdx(0);

    const pats = PATTERNS[m.id] || PATTERNS.memory;
    const p = pats[Math.floor(Math.random() * pats.length)](SIZE);
    setPattern(p);

    if (m.id === 'speed') {
      const all = PATTERNS.speed.map(fn => fn(SIZE));
      setSPats(all);
      let i = 0;
      const next = () => {
        if (i < all.length) {
          setPattern(all[i]); setSIdx(i); i++;
          timers.current.main = setTimeout(next, 1000);
        } else {
          setPattern(all[0]); setSIdx(0); setPhase('drawing');
        }
      };
      next();
      return;
    }

    if (m.id === 'ghost') {
      ghost.value = withTiming(1, { duration: 1200, easing: Easing.out(Easing.cubic) });
      timers.current.ghost = setTimeout(() => setPhase('drawing'), 1400);
      return;
    }

    timers.current.main = setTimeout(() => {
      if (m.id === 'fade') {
        setPhase('drawing');
        fade.value = withTiming(0, { duration: 1400, easing: Easing.out(Easing.cubic) });
      } else {
        setPhase('drawing');
      }
    }, m.id === 'fade' ? 1200 : 1600);
  }, []);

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
    if (mode?.id === 'speed' && sIdx < sPats.length - 1) {
      setSIdx(i => i + 1); setPattern(sPats[sIdx + 1]); setDrawn([]); return;
    }
    const target = mode?.id === 'mirror' ? [...pattern, ...pattern.map(p => [SIZE - p[0], p[1]])] : pattern;
    const s = calcScore(target, drawn, SIZE);
    setScore(s);
    setPhase('result');
    if (s >= 60) setMemScore(prev => prev + Math.floor(s / 10));
    resultProgress.value = withTiming(s / 100, { duration: 800, easing: Easing.out(Easing.cubic) });
    triggerEffects(s);
  };

  const renderPattern = () => {
    if (!pattern) return null;
    if (mode?.id === 'mirror') {
      return (
        <>
          <Line x1={SIZE/2} y1={0} x2={SIZE/2} y2={SIZE} stroke={'rgba(255,255,255,0.15)'} strokeWidth={2} />
          <AnimatedPolyline animatedProps={patternAnimatedProps} points={toPointsString(pattern)} fill="none" stroke={'rgba(255,255,255,0.9)'} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    }
    if (mode?.id === 'ghost') {
      return <AnimatedPolyline animatedProps={ghostAnimatedProps} points={toPointsString(pattern)} fill="none" stroke={'rgba(108,92,231,0.9)'} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />;
    }
    return <AnimatedPolyline animatedProps={patternAnimatedProps} points={toPointsString(pattern)} fill="none" stroke={`rgba(255,255,255,0.9)`} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />;
  };

  const sColor = score >= 80 ? '#00E676' : score >= 50 ? '#FFD600' : '#FF5252';

  if (gameActive) return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={exitGame}><Text style={{ fontSize: 22 }}>←</Text></TouchableOpacity>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 18 }}>{mode?.icon}</Text>
          <Text style={{ fontSize: 16, fontWeight: '700' }}>{mode?.name}</Text>
        </View>
        <View style={styles.level}><Text style={{ fontWeight: '700' }}>Lv.1</Text></View>
      </View>

      <View style={{ height: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
        {phase === 'showing' && <View style={styles.badge}><Text style={{ color: '#6C5CE7' }}>👁️ Memorize</Text></View>}
        {phase === 'drawing' && <View style={[styles.badge, { backgroundColor: 'rgba(0,184,148,0.12)' }]}><Text style={{ color: '#00B894' }}>✏️ Draw!</Text></View>}
        {phase === 'result' && <View style={[styles.badge, { backgroundColor: sColor + '22' }]}><Text style={{ color: sColor }}>{score >= 90 ? '🔥 Incredible!' : score >= 70 ? '✨ Nice!' : score >= 50 ? '👀 Not bad' : '😅 Try again!'}</Text></View>}
      </View>

      <View style={{ alignItems: 'center' }}>
        <View
          style={[styles.svgWrap, { width: SIZE, height: SIZE, borderColor: phase === 'drawing' ? (mode?.color || '#6C5CE7') + '60' : 'rgba(255,255,255,0.08)' }]}
          onStartShouldSetResponder={onResponderStart}
          onMoveShouldSetResponder={() => drawing}
          onResponderGrant={onResponderStart}
          onResponderMove={onResponderMove}
          onResponderRelease={onResponderEnd}
        >
          <Svg width={SIZE} height={SIZE}>
            { (phase === 'showing' || (phase === 'drawing' && (mode?.id === 'fade' || mode?.id === 'mirror')) || (phase === 'showing' && mode?.id === 'ghost')) && renderPattern() }
            { phase === 'result' && pattern && <Polyline points={toPointsString(pattern)} fill="none" stroke={'rgba(108,92,231,0.3)'} strokeWidth={3} strokeDasharray={[6,4]} strokeLinecap="round" /> }
            { phase === 'drawing' && mode?.id === 'mirror' && <Line x1={SIZE/2} y1={0} x2={SIZE/2} y2={SIZE} stroke={'rgba(255,255,255,0.1)'} strokeWidth={2} strokeDasharray={[6,6]} /> }
            { drawn.length > 1 && <Polyline points={toPointsString(drawn)} fill="none" stroke={phase === 'result' ? sColor : '#fff'} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /> }
          </Svg>
        </View>

        {phase === 'result' && score !== null && (
          <View style={{ marginTop: 20, alignItems: 'center', width: SIZE }}>
            <View style={{ width: 110, height: 110, marginBottom: 12, alignItems: 'center', justifyContent: 'center' }}>
              <Svg width={110} height={110} style={{ transform: [{ rotate: '-90deg' }] }}>
                <Circle cx={55} cy={55} r={48} stroke={'rgba(255,255,255,0.06)'} strokeWidth={7} fill="none" />
                <AnimatedCircle cx={55} cy={55} r={48} stroke={sColor} strokeWidth={7} strokeLinecap="round" fill="none" animatedProps={circleAnimatedProps} />
              </Svg>
              <View style={{ position: 'absolute', alignItems: 'center' }}>
                <Text style={{ fontSize: 28, fontWeight: '900', color: sColor }}>{score}%</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              {[
                { l: 'Memory', v: score >= 70 ? 'Strong' : 'Weak', c: score >= 70 ? '#00E676' : '#FF5252' },
                { l: 'Precision', v: score >= 60 ? 'Good' : 'Low', c: score >= 60 ? '#00B894' : '#FDCB6E' },
                { l: 'Flow', v: drawn.length > 30 ? 'Smooth' : 'Rough', c: drawn.length > 30 ? '#6C5CE7' : '#E17055' },
              ].map(m => (
                <View key={m.l} style={[styles.statCard, { backgroundColor: 'rgba(255,255,255,0.03)' }]}>
                  <Text style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', fontWeight: '600' }}>{m.l}</Text>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: m.c }}>{m.v}</Text>
                </View>
              ))}
            </View>

            <View style={{ flexDirection: 'row', marginTop: 12, width: '100%', justifyContent: 'space-between' }}>
              <TouchableOpacity onPress={() => play(mode)} style={[styles.primaryBtn, { backgroundColor: mode?.color || '#6C5CE7', flex: 1, marginRight: 8 }]}>
                <Text style={{ color: '#fff', fontWeight: '800' }}>Try Again</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={exitGame} style={[styles.card, { width: 50, alignItems: 'center', justifyContent: 'center' }]}>
                <Text style={{ fontSize: 18 }}>📤</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </View>
  );

  /* Tab content: simplified home with modes */
  return (
    <View style={{ flex: 1, backgroundColor: '#0A0A1A' }}>
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <View>
            <Text style={{ color: '#6C5CE7', letterSpacing: 3, fontWeight: '700' }}>MEMORY</Text>
            <Text style={{ fontSize: 30, fontWeight: '900' }}>Trace</Text>
          </View>
          <View style={[styles.card, { padding: 8 }]}>
            <Text>🔥 <Text style={{ fontWeight: '700' }}>3</Text></Text>
          </View>
        </View>

        <View style={[styles.largeCard, { marginBottom: 18 }]}>
          <Text style={{ color: 'rgba(255,255,255,0.6)', fontWeight: '700' }}>YOUR MEMORY SCORE</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text style={{ fontSize: 44, fontWeight: '900' }}>{memScore}</Text>
            <Text style={{ color: '#00E676', fontWeight: '700' }}>+12 today</Text>
          </View>
          <Text style={{ color: 'rgba(255,255,255,0.4)' }}>Visual memory like a 24 year old</Text>
        </View>

        <Text style={{ color: 'rgba(255,255,255,0.4)', marginBottom: 8, fontWeight: '700' }}>TRAINING MODES</Text>
        {MODES.map(m => (
          <TouchableOpacity key={m.id} onPress={() => play(m)} style={[styles.card, { padding: 14, marginBottom: 8 }]}> 
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: m.color + '22', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 20 }}>{m.icon}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700' }}>{m.name}</Text>
                <Text style={{ color: 'rgba(255,255,255,0.4)' }}>{m.desc}</Text>
              </View>
              <Text style={{ color: 'rgba(255,255,255,0.2)' }}>›</Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.tabBar}>
        {[{ key: 'home', icon: '🏠' }, { key: 'stats', icon: '📊' }, { key: 'duel', icon: '⚔️' }, { key: 'profile', icon: '👤' }].map(t => (
          <TouchableOpacity key={t.key} onPress={() => setTab(t.key)} style={{ alignItems: 'center' }}>
            <Text style={{ fontSize: 20, opacity: tab === t.key ? 1 : 0.35 }}>{t.icon}</Text>
            <Text style={{ fontSize: 10, fontWeight: '700', color: tab === t.key ? '#6C5CE7' : '#fff' }}>{t.key}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A', paddingTop: 40, alignItems: 'center' },
  header: { width: '100%', maxWidth: 420, paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  level: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  badge: { backgroundColor: 'rgba(108,92,231,0.12)', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6 },
  svgWrap: { backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 24, borderWidth: 2, overflow: 'hidden' },
  card: { backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  largeCard: { backgroundColor: 'linear-gradient(145deg, rgba(108,92,231,0.12), rgba(108,92,231,0.05))', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: 'rgba(108,92,231,0.12)' },
  statCard: { flex: 1, borderRadius: 12, padding: 12, marginHorizontal: 6, alignItems: 'center' },
  primaryBtn: { padding: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tabBar: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)', flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 12, backgroundColor: '#0A0A1A' },
});
