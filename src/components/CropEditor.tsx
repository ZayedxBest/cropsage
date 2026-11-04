import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputInstance } from "react-native";
import Animated from "react-native-reanimated";

import { buzz } from "@/lib/haptics";
import { CROPS, type Crop, useProfile } from "@/state/profile";
import { toast } from "@/state/session";
import { body, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row, start } from "@/theme/rtl";
import { CheckIcon, PlusIcon, XIcon } from "./icons";
import { keySkin } from "./ui/Button";

// @keyframes popIn / chipIn / chipOut / shake
const popIn = { from: { opacity: 0, transform: [{ scale: 0.55 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const chipIn = { from: { opacity: 0, transform: [{ scale: 0.3 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const chipOut = { from: { opacity: 1, transform: [{ scale: 1 }] }, to: { opacity: 0, transform: [{ scale: 0.4 }] } };
const shakeKf = {
  "0%": { transform: [{ translateX: 0 }] },
  "20%": { transform: [{ translateX: -6 }] },
  "40%": { transform: [{ translateX: 6 }] },
  "60%": { transform: [{ translateX: -6 }] },
  "80%": { transform: [{ translateX: 6 }] },
  "100%": { transform: [{ translateX: 0 }] },
};

/** `cropEditor()`: preset crop toggles, the farmer's own crops, and a field to add more. Used on Settings and Profile. */
export function CropEditor() {
  const { t } = useTheme();
  const crops = useProfile((s) => s.crops);
  const custom = useProfile((s) => s.customCrops);
  const toggleCrop = useProfile((s) => s.toggleCrop);
  const update = useProfile((s) => s.update);

  return (
    <View>
      <ToggleChips
        items={CROPS.map((c) => ({ key: c, label: t(`crop_${c}`), on: crops.includes(c) }))}
        onToggle={(k) => {
          toggleCrop(k as Crop);
          buzz(6);
        }}
      />
      <CustomChips list={custom} onChange={(customCrops) => update({ customCrops })} />
      <SectionLabel text={t("addOwn")} />
      <CropAdder list={custom} onChange={(customCrops) => update({ customCrops })} />
    </View>
  );
}

function SectionLabel({ text }: { text: string }) {
  const { c, rtl, z } = useTheme();
  return <Text style={[styles.ceLab, start(rtl), { color: c.muted, fontSize: 14 * z }]}>{text}</Text>;
}

/** `.crops`: wrap of toggle pills with a check mark when on. */
export function ToggleChips({ items, onToggle }: { items: { key: string; label: string; on: boolean }[]; onToggle: (key: string) => void }) {
  const { rtl } = useTheme();
  return (
    <View style={[styles.wrap, row(rtl)]}>
      {items.map((it) => (
        <TogglePill key={it.key} label={it.label} on={it.on} onPress={() => onToggle(it.key)} />
      ))}
    </View>
  );
}

function TogglePill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { c, rtl, z, reduceMotion } = useTheme();
  const [pressed, setPressed] = useState(false);
  const m = reduceMotion ? 0 : 1;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={styles.pillHit}
    >
      <Animated.View
        style={[
          styles.pill,
          row(rtl),
          { minHeight: 44 * z, backgroundColor: c.paper, borderColor: c.line },
          on && { ...keySkin(c.frondHi, c.frond, c.frondDeep, 0, false, 2), borderColor: c.frond },
          {
            transform: [{ scale: pressed ? 0.95 : 1 }],
            transitionProperty: ["transform", "backgroundColor", "borderColor"],
            transitionDuration: [160 * m, 200 * m, 200 * m],
            transitionTimingFunction: [css.ease, "ease-out", "ease-out"],
          },
        ]}
      >
        {on && (
          <Animated.View style={reduceMotion ? undefined : { animationName: popIn, animationDuration: "320ms", animationTimingFunction: css.pop }}>
            <CheckIcon size={16 * z} color={c.kWhite} w={3} />
          </Animated.View>
        )}
        <Text
          style={[styles.pillText, { fontSize: 16 * z, color: on ? c.kWhite : c.ink, fontFamily: on ? body[600] : body[500] }]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** `.custom-chips`: the farmer's own crops as green chips with a remove button. */
export function CustomChips({ list, onChange }: { list: string[]; onChange: (next: string[]) => void }) {
  const { rtl } = useTheme();
  // Chips added in this session get the chipIn animation; removed ones play chipOut first.
  const [fresh, setFresh] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [prevLen, setPrevLen] = useState(list.length);
  if (list.length !== prevLen) {
    setFresh(list.length > prevLen ? list[list.length - 1] : null);
    setPrevLen(list.length);
  }
  if (!list.length) return null;
  return (
    <View style={[styles.wrap, row(rtl), styles.customWrap]}>
      {list.map((name, i) => (
        <CustomChip
          key={`${name}-${i}`}
          name={name}
          isNew={fresh === name && i === list.length - 1}
          leaving={leaving === i}
          onRemove={(reduce) => {
            buzz(5);
            const done = () => {
              setLeaving(null);
              onChange(list.filter((_, j) => j !== i));
            };
            if (reduce) done();
            else {
              setLeaving(i);
              setTimeout(done, 200);
            }
          }}
        />
      ))}
    </View>
  );
}

function CustomChip({ name, isNew, leaving, onRemove }: { name: string; isNew: boolean; leaving: boolean; onRemove: (reduce: boolean) => void }) {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  return (
    <Animated.View
      style={[
        styles.cchip,
        row(rtl),
        rtl ? { paddingLeft: 5, paddingRight: 14 } : { paddingLeft: 14, paddingRight: 5 },
        { minHeight: 42 * z },
        keySkin(c.frondHi, c.frond, c.frondDeep, 0, false, 2),
        !reduceMotion && leaving && { animationName: chipOut, animationDuration: "200ms", animationTimingFunction: "ease-in", animationFillMode: "forwards" },
        !reduceMotion && !leaving && isNew && { animationName: chipIn, animationDuration: "440ms", animationTimingFunction: css.pop },
      ]}
    >
      <Text style={[styles.cchipText, { fontSize: 16 * z }]} numberOfLines={1}>
        {name}
      </Text>
      <Pressable
        onPress={() => onRemove(reduceMotion)}
        style={styles.cchipX}
        accessibilityRole="button"
        accessibilityLabel={t("removeX").replace("{x}", name)}
      >
        <XIcon size={14} color="#fff" />
      </Pressable>
    </Animated.View>
  );
}

export type CropAdderHandle = { focus: () => void; blur: () => void };

type AdderProps = {
  list: string[];
  onChange: (next: string[]) => void;
  /** Called with the new crop after it is added (onboarding reacts to it). */
  onAdded?: (name: string) => void;
  /** Hidden from screen readers and focus (the closed "Other" box). */
  hidden?: boolean;
};

/** `.crop-add`: text field + Add key. Shakes on empty, duplicate or too many (12). */
export const CropAdder = forwardRef<CropAdderHandle, AdderProps>(function CropAdder({ list, onChange, onAdded, hidden }, ref) {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const [shake, setShake] = useState(0);
  const [pressed, setPressed] = useState(false);
  const input = useRef<TextInputInstance>(null);
  useImperativeHandle(ref, () => ({ focus: () => input.current?.focus(), blur: () => input.current?.blur() }));

  const doShake = () => {
    setShake((n) => n + 1);
    buzz([6, 30, 6]);
  };

  const add = () => {
    const v = value.trim().replace(/\s+/g, " ");
    if (!v) {
      doShake();
      input.current?.focus();
      return;
    }
    const low = v.toLowerCase();
    const presetNames = CROPS.map((k) => t(`crop_${k}`).toLowerCase());
    if (list.some((x) => x.toLowerCase() === low) || presetNames.includes(low)) {
      doShake();
      toast(t("dupCrop"));
      return;
    }
    if (list.length >= 12) {
      doShake();
      return;
    }
    onChange([...list, v]);
    setValue("");
    input.current?.focus();
    buzz(10);
    onAdded?.(v);
  };

  const shaking = shake > 0;
  const borderColor = shaking ? c.brick : focused ? c.frond : c.line;
  const m = reduceMotion ? 0 : 1;

  return (
    <View
      style={[styles.add, row(rtl)]}
      importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
      accessibilityElementsHidden={hidden}
    >
      <Animated.View
        key={shake}
        style={[
          styles.inputWrap,
          shaking && !reduceMotion
            ? { animationName: shakeKf, animationDuration: "360ms", animationTimingFunction: css.shake }
            : undefined,
        ]}
      >
        <TextInput
          ref={input}
          value={value}
          onChangeText={(s) => {
            setValue(s);
            if (shaking) setShake(0);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={add}
          submitBehavior="submit"
          returnKeyType="done"
          maxLength={30}
          placeholder={t("addPh")}
          placeholderTextColor={c.muted}
          accessibilityLabel={t("obOtherCrop")}
          editable={!hidden}
          style={[
            styles.input,
            start(rtl),
            {
              minHeight: 56 * z,
              fontSize: 17 * z,
              color: c.ink,
              backgroundColor: c.paper,
              borderColor,
              boxShadow: `0 3px 0 ${shaking ? c.line : focused ? c.frond : c.line}`,
            },
          ]}
        />
      </Animated.View>
      <Pressable
        onPress={add}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        accessibilityRole="button"
        disabled={hidden}
      >
        <Animated.View
          style={[
            styles.addBtn,
            row(rtl),
            { minHeight: 56 * z },
            keySkin(c.frondHi, c.frond, c.frondDeep, 0.22, pressed),
            {
              transform: [{ translateY: pressed ? 3 : 0 }],
              transitionProperty: "transform",
              transitionDuration: 140 * m,
              transitionTimingFunction: css.ease,
            },
          ]}
        >
          <PlusIcon size={18 * z} color="#fff" />
          <Text style={[styles.addText, { fontSize: 16 * z }]}>{t("addBtn")}</Text>
        </Animated.View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { flexWrap: "wrap", gap: 8, maxWidth: "100%" },
  customWrap: { marginTop: 12 },
  pillHit: { maxWidth: "100%" },
  pill: { borderWidth: 2, borderRadius: 22, paddingHorizontal: 16, alignItems: "center", gap: 6 },
  pillText: { flexShrink: 1 },
  cchip: { alignItems: "center", gap: 6, borderRadius: 22 },
  cchipText: { color: "#fff", fontFamily: body[600], maxWidth: 180 },
  cchipX: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  ceLab: { fontFamily: body[600], marginTop: 16, marginBottom: 8, marginHorizontal: 4 },
  add: { gap: 8, alignItems: "stretch" },
  inputWrap: { flex: 1, minWidth: 0 },
  input: { borderRadius: 18, borderWidth: 2, paddingHorizontal: 16, fontFamily: body[400] },
  addBtn: { alignItems: "center", gap: 6, borderRadius: 18, paddingHorizontal: 18 },
  addText: { color: "#fff", fontFamily: body[700] },
});
