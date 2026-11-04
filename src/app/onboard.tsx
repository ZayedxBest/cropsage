import { router } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type TextInputInstance } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CropAdder, CustomChips, type CropAdderHandle } from "@/components/CropEditor";
import { Expert, SQUAD, type ExpertKind } from "@/components/Expert";
import { CamIcon } from "@/components/icons";
import { Confetti } from "@/components/onboarding/Confetti";
import { MeetExperts } from "@/components/onboarding/MeetExperts";
import { Collapse, ObTile } from "@/components/onboarding/ObTile";
import { LeafPhoto, SPOT_COUNT, spotFractions } from "@/components/photos";
import { ScanLayer } from "@/components/scan/ScanLayer";
import { ScanSteps, type StepState } from "@/components/ScanSteps";
import { BackButton } from "@/components/ui/Bar";
import { Btn, keySkin } from "@/components/ui/Button";
import { buzz } from "@/lib/haptics";
import { HOME } from "@/lib/nav";
import type { StringKey } from "@/i18n";
import { useOnboarded } from "@/state/onboarded";
import { OB_STEPS, obPct, obValid, useOb, type Ob, type ObCrop, type ObFarm } from "@/state/onboarding";
import { CROPS, useProfile, type Focus } from "@/state/profile";
import { useSession } from "@/state/session";
import { body, display, em, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { center, row, start } from "@/theme/rtl";

const EMO: Record<string, string> = { tomato: "🍅", cucumber: "🥒", pepper: "🌶️", palm: "🌴", wheat: "🌾", lettuce: "🥬", other: "✏️" };
const FARMS: [ObFarm, string[]][] = [
  ["greenhouse", ["M3 20V11a9 9 0 0 1 18 0v9z", "M12 2v18M3 14h18"]],
  ["field", ["M3 20c3-4 6-4 9 0 3-4 6-4 9 0", "M6 15V9M12 15V7M18 15V9"]],
  ["garden", ["M7 14h10l-1.5 7h-7z", "M12 14V8M12 8c0-3-2-4-4-4 0 3 2 4 4 4zM12 9c0-2 2-3 4-3 0 2-2 3-4 3z"]],
  ["other", ["M4 20h4L19 9l-4-4L4 16z", "M14 6l4 4"]],
];
const FOCI: [Focus, string[]][] = [
  ["leaves", ["M5 19c0-8 5-14 15-15-1 10-7 15-15 15z", "M5 19l8-8"]],
  ["weeds", ["M12 21v-8", "M12 13c0-4-3-6-7-6 0 4 3 6 7 6z", "M12 11c0-3 2-5 6-5 0 3-2 5-6 5z"]],
];
const MASCOT: ExpertKind[] = ["sprout", "sprout", "hat", "leaf", "sprout"];

// keyframes
const obIn = (x: number) => ({ from: { opacity: 0, transform: [{ translateX: x }] }, to: { opacity: 1, transform: [{ translateX: 0 }] } });
const bubPop = { from: { opacity: 0.6, transform: [{ scale: 0.85 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const hop = {
  "0%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
  "25%": { transform: [{ translateY: 2 }, { scaleX: 1.06 }, { scaleY: 0.9 }] },
  "55%": { transform: [{ translateY: -20 }, { scaleX: 0.96 }, { scaleY: 1.06 }] },
  "80%": { transform: [{ translateY: 0 }, { scaleX: 1.04 }, { scaleY: 0.95 }] },
  "100%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
};
const bump = { "0%": { transform: [{ scale: 1 }] }, "40%": { transform: [{ scale: 1.03 }] }, "100%": { transform: [{ scale: 1 }] } };
const waveHop = {
  "0%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
  "20%": { transform: [{ translateY: -16 }, { scaleX: 0.97 }, { scaleY: 1.04 }] },
  "40%": { transform: [{ translateY: 0 }, { scaleX: 1.04 }, { scaleY: 0.94 }] },
  "60%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
  "100%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
};
const perchIn = { from: { opacity: 0, transform: [{ translateY: 40 }, { scale: 0.4 }] }, to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] } };

/** `obBubbleText()`: what the mascot says when a step opens. */
function bubbleText(o: Ob, t: (k: StringKey) => string) {
  switch (o.step) {
    case 0:
      return o.name.trim() ? t("obNice").replace("{n}", o.name.trim().split(/\s+/)[0]) : t("ob0Bub");
    case 1:
      return o.lastCrop ? t(`react_${o.lastCrop}` as StringKey) : t("ob1Bub");
    case 2:
      return o.farms.length ? t("obGotIt") : t("ob2Bub");
    case 3:
      return o.foci.length ? t("obCovered") : t("ob3Bub");
    case 4:
      return o.demo ? t("ob4Done") : t("ob4Bub");
  }
  return "";
}

/** `onboard()`: the first-time tutorial, steps 0–7. */
export default function Onboard() {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const ob = useOb((s) => s.ob);
  const patch = useOb((s) => s.patch);
  const st = ob.step;

  const [bubble, setBubble] = useState(() => bubbleText(ob, t));
  const [say, setSay] = useState(0);
  const [bounce, setBounce] = useState<Record<string, number>>({});
  const [build, setBuild] = useState<StepState[]>(["now", "idle", "idle"]);
  const adder = useRef<CropAdderHandle>(null);
  const farmInput = useRef<TextInputInstance>(null);

  // Continue nudges when it becomes enabled (not when a new step opens).
  const valid = obValid(ob);
  const [was, setWas] = useState({ valid, st, nudge: 0 });
  if (was.valid !== valid || was.st !== st) {
    setWas({ valid, st, nudge: was.nudge + (valid && !was.valid && was.st === st ? 1 : 0) });
  }

  const obSay = (text: string) => {
    setBubble(text);
    setSay((n) => n + 1);
  };
  const bump1 = (k: string) => setBounce((b) => ({ ...b, [k]: (b[k] ?? 0) + 1 }));

  const obGo = (step: number, dir: "fwd" | "bwd") => {
    const cur = useOb.getState().ob;
    const prevPct = cur.step < OB_STEPS ? obPct(cur.step) : 100;
    const extra = step === 5 && !cur.met.includes(0) ? { met: [...cur.met, 0], sel: 0 } : null;
    patch({ step, dir, prevPct, ...extra });
    setBubble(bubbleText({ ...cur, step, ...extra }, t));
    if (step === 6) setBuild(["now", "idle", "idle"]);
    if (step === 7) buzz([20, 50, 30, 50, 40]);
  };

  const obFinish = () => {
    const o = useOb.getState().ob;
    const p = useProfile.getState();
    p.update({
      ...(o.name.trim() ? { name: o.name.trim() } : null),
      crops: o.crops.filter((x): x is Exclude<ObCrop, "other"> => x !== "other"),
      customCrops: o.custom.slice(),
      farmTypes: o.farms.filter((f): f is Exclude<ObFarm, "other"> => f !== "other"),
      farmOther: o.farms.includes("other") ? o.farmOther.trim() : "",
      focus: o.foci.slice(),
    });
    useOnboarded.getState().setOnboarded(true);
    useSession.setState({ homeMode: o.foci.length === 1 && o.foci[0] === "weeds" ? "weed" : "leaf", splashShown: true });
    router.replace(HOME);
  };

  // Android back steps backwards through the tutorial, like the back arrow.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      const s = useOb.getState().ob.step;
      if (s > 0 && s < 6) {
        buzz(5);
        obGo(s - 1, "bwd");
        return true;
      }
      return false;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Step 6: get things ready, then cheer.
  useEffect(() => {
    if (st !== 6) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    (
      [
        [700, 0],
        [1450, 1],
        [2200, 2],
      ] as const
    ).forEach(([ms, i]) =>
      timers.push(
        setTimeout(() => {
          setBuild((b) => b.map((v, j) => (j === i ? "done" : j === i + 1 ? "now" : v)));
          buzz(8);
        }, ms),
      ),
    );
    timers.push(setTimeout(() => obGo(7, "fwd"), 2750));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st]);

  const next = () => {
    if (!obValid(useOb.getState().ob)) return;
    buzz(8);
    obGo(st + 1, "fwd");
  };

  const titleSize = Math.min(30, Math.max(24, 0.074 * width)) * z;
  const titleStyle = [styles.title, start(rtl), { color: c.ink, fontSize: titleSize, lineHeight: titleSize * 1.1, letterSpacing: em(-0.025, titleSize) }];
  const enterX = (ob.dir === "bwd") !== rtl ? -44 : 44;
  const m = reduceMotion ? 0 : 1;
  const frame = [styles.onboard, { backgroundColor: c.paper, paddingTop: 12 + insets.top, paddingBottom: 18 + insets.bottom }];

  if (st === 6) {
    return (
      <View style={frame}>
        <Animated.View key="build" style={[styles.body, styles.centerBody, !reduceMotion && { animationName: obIn(enterX), animationDuration: "440ms", animationTimingFunction: css.ease, animationFillMode: "both" }]}>
          <View style={[styles.wave, row(rtl)]} accessibilityElementsHidden>
            {SQUAD.map((s, i) => (
              <Animated.View
                key={s.kind}
                style={[
                  { width: 84, height: 84, transformOrigin: "50% 100%" },
                  !reduceMotion && { animationName: waveHop, animationDuration: "1.2s", animationDelay: i * 120, animationTimingFunction: css.pop, animationIterationCount: "infinite" },
                ]}
              >
                <Expert kind={s.kind} size={84} bobbing={false} />
              </Animated.View>
            ))}
          </View>
          <Text accessibilityRole="header" style={[...titleStyle, center(rtl)]}>
            {t("ob6Title")}
          </Text>
          <View style={styles.buildSteps}>
            <ScanSteps steps={[0, 1, 2].map((i) => ({ label: t(`ob6_${i}` as StringKey), state: build[i] }))} />
          </View>
        </Animated.View>
      </View>
    );
  }

  if (st === 7) {
    const nm = ob.name.trim().split(/\s+/)[0];
    return (
      <View style={frame}>
        <Confetti />
        <Animated.View key="done" style={[styles.body, styles.centerBody, styles.done, !reduceMotion && { animationName: obIn(enterX), animationDuration: "440ms", animationTimingFunction: css.ease, animationFillMode: "both" }]}>
          <View style={[styles.cheer, row(rtl)]} accessibilityElementsHidden>
            {SQUAD.map((s, i) => (
              <Animated.View
                key={s.kind}
                style={[
                  { width: 104, height: 104, marginHorizontal: -6, transformOrigin: "50% 100%" },
                  !reduceMotion && {
                    animationName: [perchIn, waveHop],
                    animationDuration: ["600ms", "1.4s"],
                    animationDelay: [i * 90, i * 90 + 900],
                    animationTimingFunction: [css.pop, css.pop],
                    animationIterationCount: [1, "infinite"],
                    animationFillMode: ["both", "none"],
                  },
                ]}
              >
                <Expert kind={s.kind} size={104} bobbing={false} />
              </Animated.View>
            ))}
          </View>
          <Text
            accessibilityRole="header"
            style={[styles.title, center(rtl), { color: c.ink, fontSize: 34 * z, lineHeight: 34 * z * 1.1, letterSpacing: em(-0.025, 34 * z), marginTop: 14, marginBottom: 8 }]}
          >
            {nm ? t("ob7TitleN").replace("{n}", nm) : t("ob7Title")}
          </Text>
          <Text style={[styles.doneSub, center(rtl), { color: c.muted, fontSize: 18 * z }]}>{t("ob7Sub")}</Text>
        </Animated.View>
        <View style={styles.foot}>
          <Animated.View style={!reduceMotion ? { animationName: bump, animationDuration: "440ms", animationTimingFunction: css.pop } : undefined}>
            <Btn variant="frond" label={t("ob7Btn")} fontSize={20} icon={<CamIcon size={26 * z} color="#fff" />} onPress={obFinish} />
          </Animated.View>
        </View>
      </View>
    );
  }

  let title = "";
  let content: ReactNode = null;

  if (st === 0) {
    title = t("ob0Title");
    content = <NameField name={ob.name} onChange={(name) => {
      patch({ name });
      setBubble(bubbleText({ ...ob, name }, t));
    }} onSubmit={() => obGo(1, "fwd")} />;
  }

  if (st === 1) {
    title = t("ob1Title");
    const oOn = ob.crops.includes("other") || ob.custom.length > 0;
    const toggle = (cr: ObCrop) => {
      const o = useOb.getState().ob;
      const on = !o.crops.includes(cr);
      const crops = on ? [...o.crops, cr] : o.crops.filter((x) => x !== cr);
      patch({ crops, lastCrop: on ? cr : crops.length ? o.lastCrop : null });
      buzz(on ? 8 : 4);
      bump1(cr);
      if (cr === "other") {
        if (on) setTimeout(() => adder.current?.focus(), 260);
        else adder.current?.blur();
      }
      if (on) obSay(t(`react_${cr}` as StringKey));
      else if (!crops.length) obSay(t("ob1Bub"));
    };
    content = (
      <>
        <View style={[styles.grid, row(rtl)]}>
          {[...CROPS, "other" as const].map((cr) => (
            <ObTile
              key={cr}
              style={styles.cell}
              emoji={EMO[cr]}
              label={cr === "other" ? t("obOther") : t(`crop_${cr}`)}
              on={cr === "other" ? oOn : ob.crops.includes(cr)}
              bounce={bounce[cr] ?? 0}
              onPress={() => toggle(cr)}
            />
          ))}
        </View>
        <Collapse open={ob.crops.includes("other")}>
          <CropAdder
            ref={adder}
            hidden={!ob.crops.includes("other")}
            list={ob.custom}
            onChange={(custom) => patch({ custom })}
            onAdded={(name) => obSay(t("obAdded").replace("{x}", name))}
          />
        </Collapse>
        <CustomChips list={ob.custom} onChange={(custom) => patch({ custom })} />
        <Hint text={t("ob1Hint")} />
      </>
    );
  }

  if (st === 2 || st === 3) {
    const isF = st === 2;
    title = t(isF ? "ob2Title" : "ob3Title");
    const list = isF ? FARMS : FOCI;
    const arr: string[] = isF ? ob.farms : ob.foci;
    const toggle = (v: string) => {
      const first = !arr.length;
      const on = !arr.includes(v);
      const nextArr = on ? [...arr, v] : arr.filter((x) => x !== v);
      patch(isF ? { farms: nextArr as ObFarm[] } : { foci: nextArr as Focus[] });
      buzz(on ? 8 : 4);
      bump1(v);
      if (isF && v === "other") {
        if (on) setTimeout(() => farmInput.current?.focus(), 260);
        else farmInput.current?.blur();
      }
      if (on && first) obSay(t(isF ? "obGotIt" : "obCovered"));
      else if (!nextArr.length) obSay(t(isF ? "ob2Bub" : "ob3Bub"));
    };
    content = (
      <>
        <View style={styles.list} accessibilityRole="list" accessibilityLabel={title}>
          {list.map(([v, d]) => (
            <ObTile
              key={v}
              icon={d}
              label={v === "other" ? t("obOther") : t(isF ? (`farm_${v}` as StringKey) : (`focus_${v}` as StringKey))}
              on={arr.includes(v)}
              bounce={bounce[v] ?? 0}
              onPress={() => toggle(v)}
            />
          ))}
        </View>
        {isF && (
          <Collapse open={ob.farms.includes("other")}>
            <OtherFarm ref={farmInput} value={ob.farmOther} onChange={(farmOther) => patch({ farmOther })} />
          </Collapse>
        )}
        <Hint text={t("obPickAll")} />
      </>
    );
  }

  if (st === 4) {
    title = t("ob4Title");
    content = <Demo onDone={() => obSay(t("ob4Done"))} />;
  }

  if (st === 5) {
    title = t("ob5Title");
    content = <MeetExperts />;
  }

  return (
    <View style={frame}>
      {/* .ob-top */}
      <View style={[styles.top, row(rtl)]}>
        <View style={st === 0 ? { opacity: 0 } : null} pointerEvents={st === 0 ? "none" : "auto"} accessibilityElementsHidden={st === 0}>
          <BackButton
            onPress={() => {
              if (st > 0) {
                buzz(5);
                obGo(st - 1, "bwd");
              }
            }}
          />
        </View>
        <View
          style={[styles.prog, { backgroundColor: c.film }]}
          accessibilityRole="progressbar"
          accessibilityLabel={t("obStep").replace("{a}", String(st + 1)).replace("{b}", String(OB_STEPS))}
          accessibilityValue={{ min: 1, max: OB_STEPS, now: st + 1 }}
        >
          <Animated.View
            key={rtl ? "rtl" : "ltr"}
            style={[
              styles.progFill,
              keySkin(c.frondHi, c.frond, c.frondDeep, 0, false, 0),
              { boxShadow: "inset 0 3px 0 rgba(255,255,255,0.25)" },
              rtl ? { alignSelf: "flex-end" } : null,
              {
                width: `${obPct(st)}%`,
                transitionProperty: "width",
                transitionDuration: 650 * m,
                transitionTimingFunction: css.slideSoft,
              },
            ]}
          />
        </View>
        <Pressable onPress={obFinish} accessibilityRole="button" style={styles.skip}>
          <Text style={{ color: c.muted, fontFamily: body[600], fontSize: 16 * z }}>{t("obSkip")}</Text>
        </Pressable>
      </View>

      <ScrollView key={st} style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
        <Animated.View style={!reduceMotion && { animationName: obIn(enterX), animationDuration: "440ms", animationTimingFunction: css.ease, animationFillMode: "both" }}>
          {st <= 4 && <Mascot kind={MASCOT[st]} text={bubble} say={say} />}
          <Text accessibilityRole="header" style={titleStyle}>
            {title}
          </Text>
          {content}
        </Animated.View>
      </ScrollView>

      <View style={styles.foot}>
        <Animated.View
          key={was.nudge}
          style={was.nudge > 0 && !reduceMotion ? { animationName: bump, animationDuration: "440ms", animationTimingFunction: css.pop } : undefined}
        >
          <Btn variant="frond" label={t("obContinue")} fontSize={20} disabled={!valid} disabledOpacity={0.38} onPress={next} />
        </Animated.View>
      </View>
    </View>
  );
}

/** `.ob-mascot`: the expert of the step and their speech bubble. */
function Mascot({ kind, text, say }: { kind: ExpertKind; text: string; say: number }) {
  const { c, rtl, z, reduceMotion } = useTheme();
  const { width } = useWindowDimensions();
  return (
    <View style={[styles.mascot, row(rtl)]}>
      <Animated.View
        key={`c${say}`}
        style={[
          { width: 88, height: 88, transformOrigin: "50% 100%", flexShrink: 0 },
          say > 0 && !reduceMotion && { animationName: hop, animationDuration: "480ms", animationTimingFunction: css.pop },
        ]}
        accessibilityElementsHidden
      >
        <Expert kind={kind} size={88} />
      </Animated.View>
      <Animated.View
        key={`b${say}`}
        style={[
          styles.bub,
          { backgroundColor: c.film, maxWidth: Math.min(250, width - 150) },
          rtl
            ? { borderBottomLeftRadius: 22, borderBottomRightRadius: 6, transformOrigin: "100% 100%" }
            : { borderBottomLeftRadius: 6, borderBottomRightRadius: 22, transformOrigin: "0% 100%" },
          say > 0 && !reduceMotion && { animationName: bubPop, animationDuration: "380ms", animationTimingFunction: css.pop },
        ]}
      >
        <Text accessibilityLiveRegion="polite" style={[styles.bubText, start(rtl), { color: c.ink, fontSize: 16 * z, lineHeight: 16 * z * 1.35 }]}>
          {text}
        </Text>
      </Animated.View>
    </View>
  );
}

function Hint({ text }: { text: string }) {
  const { c, rtl, z } = useTheme();
  return <Text style={[styles.hint, center(rtl), { color: c.muted, fontSize: 15 * z }]}>{text}</Text>;
}

/** Step 0: `.ob-field input`. */
function NameField({ name, onChange, onSubmit }: { name: string; onChange: (v: string) => void; onSubmit: () => void }) {
  const { c, t, rtl, z } = useTheme();
  const [focused, setFocused] = useState(false);
  const color = focused ? c.frond : c.line;
  return (
    <TextInput
      value={name}
      onChangeText={onChange}
      onSubmitEditing={onSubmit}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      placeholder={t("ob0Ph")}
      placeholderTextColor={c.muted}
      autoComplete="given-name"
      returnKeyType="next"
      accessibilityLabel={t("yourName")}
      style={[
        styles.nameInput,
        start(rtl),
        { minHeight: 64 * z, fontSize: 22 * z, color: c.ink, backgroundColor: c.paper, borderColor: color, boxShadow: `0 3px 0 ${color}` },
      ]}
    />
  );
}

/** Step 2: `.ob-other input` for another kind of farm. */
function OtherFarm({ value, onChange, ref }: { value: string; onChange: (v: string) => void; ref: React.Ref<TextInputInstance> }) {
  const { c, t, rtl, z } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      ref={ref}
      value={value}
      onChangeText={onChange}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      placeholder={t("obOtherFarmPh")}
      placeholderTextColor={c.muted}
      accessibilityLabel={t("obOtherFarm")}
      style={[
        styles.otherInput,
        start(rtl),
        {
          minHeight: 58 * z,
          fontSize: 18 * z,
          color: c.ink,
          backgroundColor: c.paper,
          borderColor: c.frond,
          boxShadow: focused ? `0 3px 0 ${c.frond}, 0 0 0 4px rgba(47,122,68,0.18)` : `0 3px 0 ${c.frond}`,
        },
      ]}
    />
  );
}

/** Step 4: tap Scan and watch a sample leaf get checked (`obDemo`). */
function Demo({ onDone }: { onDone: () => void }) {
  const { c, t, z, reduceMotion } = useTheme();
  const ob = useOb((s) => s.ob);
  const patch = useOb((s) => s.patch);
  const [w, setW] = useState(0);
  const [seen, setSeen] = useState<boolean[]>(() => Array(SPOT_COUNT).fill(ob.demo));
  const [scanning, setScanning] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const h = (w * 3) / 4;

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const run = () => {
    const o = useOb.getState().ob;
    if (o.demo || o.demoRunning || !w) return;
    patch({ demoRunning: true });
    setScanning(true);
    const D = reduceMotion ? 0 : 1500;
    const T0 = reduceMotion ? 0 : 120;
    spotFractions(w, h).forEach((f, i) =>
      timers.current.push(
        setTimeout(() => {
          setSeen((s) => s.map((v, j) => v || j === i));
          buzz(6);
        }, T0 + f * D),
      ),
    );
    timers.current.push(
      setTimeout(() => {
        setScanning(false);
        buzz([12, 40, 20]);
        patch({ demo: true, demoRunning: false });
        onDone();
      }, T0 + D + 200),
    );
  };

  return (
    <View>
      <View style={styles.demo} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        <View style={{ height: h || undefined, aspectRatio: h ? undefined : 4 / 3, backgroundColor: "#2F4A26" }}>
          <LeafPhoto rings={seen} />
          {scanning && h > 0 && <ScanLayer height={h} duration={1500} delay={120} />}
        </View>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.chip,
            keySkin(c.amberHi, c.amber, c.amberDeep, 0, false, 3),
            {
              opacity: ob.demo ? 1 : 0,
              transform: [{ scale: ob.demo ? 1 : 0.4 }],
              transitionProperty: ["transform", "opacity"],
              transitionDuration: [reduceMotion ? 0 : 460, reduceMotion ? 0 : 200],
              transitionTimingFunction: [css.pop, "ease"],
            },
          ]}
        >
          <Text style={[styles.chipText, { color: c.kInk, fontSize: 17 * z }]}>{t("ob4Res")}</Text>
        </Animated.View>
      </View>
      <Btn
        variant="amber"
        label={t("ob4Btn")}
        icon={<CamIcon size={26 * z} color={c.kInk} />}
        onPress={run}
        disabled={ob.demo}
        disabledOpacity={0.45}
        style={{ marginTop: 16 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  onboard: { flex: 1, paddingHorizontal: 20, overflow: "hidden" },
  top: { alignItems: "center", gap: 12, minHeight: 56 },
  prog: { flex: 1, height: 14, borderRadius: 7, overflow: "hidden" },
  progFill: { height: "100%", borderRadius: 7 },
  skip: { minHeight: 48, paddingHorizontal: 6, justifyContent: "center" },
  body: { flex: 1, marginHorizontal: -4 },
  bodyContent: { paddingTop: 14, paddingHorizontal: 4, paddingBottom: 12 },
  centerBody: { justifyContent: "center", paddingHorizontal: 4 },
  done: { alignItems: "center" },
  mascot: { alignItems: "flex-end", gap: 8 },
  bub: { borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingVertical: 12, paddingHorizontal: 16, marginBottom: 34 },
  bubText: { fontFamily: body[600] },
  title: { fontFamily: display[800], marginTop: 20, marginBottom: 18 },
  nameInput: { borderRadius: 20, borderWidth: 2, paddingHorizontal: 18, fontFamily: body[500] },
  grid: { flexWrap: "wrap", gap: 12 },
  cell: { width: "47.5%", flexGrow: 1 },
  list: { gap: 12 },
  otherInput: { borderRadius: 18, borderWidth: 2, paddingHorizontal: 16, fontFamily: body[400], marginBottom: 5 },
  hint: { fontFamily: body[400], marginTop: 14 },
  demo: { position: "relative", borderRadius: 26, overflow: "hidden" },
  chip: { position: "absolute", bottom: 16, alignSelf: "center", paddingVertical: 10, paddingHorizontal: 20, borderRadius: 24 },
  chipText: { fontFamily: body[700] },
  foot: { paddingTop: 12 },
  wave: { justifyContent: "center", gap: 6, marginBottom: 6 },
  buildSteps: { maxWidth: 320, width: "100%", alignSelf: "center", marginTop: 6 },
  cheer: { justifyContent: "center", marginBottom: 8 },
  doneSub: { fontFamily: body[400], maxWidth: 300 },
});
