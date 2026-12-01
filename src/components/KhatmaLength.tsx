// Choosing the khatma: seven days (the tasbee), fifteen, thirty, or any number from 3 to 60, and
// where in it today falls. Used in onboarding and in settings.
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { addDays, ar, DAY_NAMES, DAYS, dkey, lengthOf, partIndex, partsOf, PG, unitOf, wirdDate } from '../core/plan';
import { useStore } from '../core/store';
import { MAX_DAYS, MIN_DAYS } from '../quran/divide';
import { F, usePalette } from '../theme';
import { Txt, useTap } from './ui';

const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];
const PRESETS = [7, 15, 30];

function Chip({ label, on, onPress, a11y }: { label: string; on: boolean; onPress: () => void; a11y?: string }) {
  const p = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={a11y || label}
      style={{ paddingHorizontal: 14, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? p.turq : p.chipBorder, backgroundColor: on ? p.turqSoft : p.chip }}>
      <Text maxFontSizeMultiplier={1.15} style={{ fontFamily: on ? F.uiBold : F.ui, fontSize: 14.5, color: on ? p.turqHi : p.ink }}>{label}</Text>
    </Pressable>
  );
}

function Stepper({ value, label, onChange, min, max, a11y }: { value: number; label: string; onChange: (n: number) => void; min: number; max: number; a11y: string }) {
  const p = usePalette(); const tap = useTap();
  const btn = (txt: string, d: number, name: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${a11y}: ${name}`} hitSlop={6} disabled={value + d < min || value + d > max}
      onPress={() => { tap(); onChange(value + d); }}
      style={{ width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: p.chip, borderWidth: 1, borderColor: p.chipBorder, opacity: value + d < min || value + d > max ? 0.4 : 1 }}>
      <Text style={{ color: p.ink, fontSize: 20 }}>{txt}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {btn('−', -1, 'أقل')}
      <Text maxFontSizeMultiplier={1.15} style={{ fontFamily: F.uiBold, fontSize: 16, color: p.gold, minWidth: 84, textAlign: 'center' }}>{label}</Text>
      {btn('+', 1, 'أكثر')}
    </View>
  );
}

export function KhatmaLength({ compact }: { compact?: boolean }) {
  const p = usePalette(); const tap = useTap();
  const { state, setSettings } = useStore(); const s = state.settings;
  const n = lengthOf(s); const custom = !PRESETS.includes(n);
  const today = wirdDate(s, new Date());
  const d = partIndex(s, today);
  // a new length starts today as its first day
  const pick = (k: number) => { tap(); setSettings({ days: k, startDate: dkey(today) }); };
  const setToday = (k: number) => setSettings({ startDate: dkey(addDays(today, -(k - 1))) });
  const part = partsOf(s)[d];
  const perDay = Math.round(part.w / 15);

  return (
    <View>
      <Txt v="h3" style={{ paddingTop: 12 }}>مدة الختمة</Txt>
      <Txt v="label">كل يوم ورده، مقسومًا على الصلوات الخمس.</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 12 }}>
        {PRESETS.map((k) => <Chip key={k} label={k === 7 ? '٧ أيام (التسبيع)' : DAYS(k)} on={n === k} onPress={() => pick(k)} />)}
        <Chip label="عدد آخر" on={custom} onPress={() => pick(custom ? n : 40)} a11y="عدد آخر من الأيام" />
      </View>
      {custom ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12 }}>
          <Txt v="body" style={{ fontFamily: F.uiMed }}>عدد الأيام</Txt>
          <Stepper value={n} label={DAYS(n)} min={MIN_DAYS} max={MAX_DAYS} a11y="عدد الأيام" onChange={(k) => setSettings({ days: k, startDate: dkey(addDays(today, -Math.min(d, k - 1))) })} />
        </View>
      ) : null}
      <Txt v="label" style={{ paddingTop: 10 }}>{`نحو ${PG(perDay)} كل يوم، وجلسة بعد كل صلاة من نحو ${PG(Math.max(1, Math.round(perDay / 5)))}.`}</Txt>

      {n === 7 ? (
        <>
          <Txt v="h3" style={{ paddingTop: 16 }}>يوم الحزب الأول</Txt>
          <Txt v="label">{`اليوم ${DAY_NAMES[today.getDay()]}: ${unitOf(s, d)}.`}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 12 }}>
            {WEEK_ORDER.map((k) => <Chip key={k} label={DAY_NAMES[k]} on={s.startDay === k} onPress={() => { tap(); setSettings({ startDay: k }); }} />)}
          </View>
        </>
      ) : (
        <View style={{ paddingVertical: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Txt v="h3">اليوم هو</Txt>
              <Txt v="label" numberOfLines={2}>{part.name}</Txt>
            </View>
            <Stepper value={d + 1} label={`اليوم ${ar(d + 1)}`} min={1} max={n} a11y="ترتيب اليوم" onChange={setToday} />
          </View>
          {!compact ? <Txt v="label" style={{ paddingTop: 8, fontSize: 12.5 }}>إن كنت بدأت قبل اليوم، اختر رقم يومك لتتابع من حيث أنت.</Txt> : null}
        </View>
      )}
      {!compact ? <Txt v="label" style={{ paddingBottom: 12, fontSize: 12.5, color: p.muted }}>{n === 7 ? 'الأحزاب السبعة المعروفة. ' : 30 % n === 0 ? 'كل يوم يبدأ عند بداية جزء. ' : 'كل يوم يبدأ عند ربع حزب. '}وتبدأ كل جلسة عند سورة أو ربع حزب ما أمكن.</Txt> : null}
    </View>
  );
}
