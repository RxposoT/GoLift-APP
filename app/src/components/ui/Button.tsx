import React, { useCallback } from "react";
import {
  Pressable,
  PressableProps,
  ActivityIndicator,
  View,
  StyleProp,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useTheme } from "../../styles/theme";
import type { Theme } from "../../styles/theme";
import { Text } from "./Text";
import { radius, spacing, opacity } from "../../styles/tokens";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "duo";
type Size = "sm" | "md" | "lg" | "xl";

type ButtonProps = Omit<PressableProps, "style"> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  /** Nome de um Ionicon, que herda a cor do texto, ou um elemento próprio. */
  icon?: keyof typeof Ionicons.glyphMap | React.ReactElement;
  haptic?: boolean;
  style?: StyleProp<ViewStyle>;
};

type VariantColors = { bg: keyof Theme; text: keyof Theme };

const PRIMARY: VariantColors = { bg: "buttonPrimary", text: "onButtonPrimary" };
const NEUTRAL: VariantColors = { bg: "backgroundTertiary", text: "text" };

const VARIANT_COLORS: Record<Variant, VariantColors> = {
  primary: PRIMARY,
  duo: PRIMARY,
  secondary: NEUTRAL,
  ghost: NEUTRAL,
  danger: { bg: "danger", text: "onButtonPrimary" },
};

const SIZE_STYLES: Record<Size, { px: number; minHeight: number; iconSize: number; fontSize: number }> = {
  sm: { px: 18, minHeight: 44, iconSize: 18, fontSize: 15 },
  md: { px: spacing.xl, minHeight: 48, iconSize: 18, fontSize: 15 },
  lg: { px: spacing.xxl, minHeight: 54, iconSize: 20, fontSize: 17 },
  xl: { px: spacing.xxl, minHeight: 60, iconSize: 24, fontSize: 19 },
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  icon,
  haptic = true,
  children,
  style,
  onPress,
  ...rest
}: ButtonProps) {
  const theme = useTheme();
  const colors = VARIANT_COLORS[variant];
  const textColor = theme[colors.text];
  const sizeStyle = SIZE_STYLES[size];
  const inactive = !!disabled || loading;

  const handlePress = useCallback<NonNullable<PressableProps["onPress"]>>(
    (e) => {
      if (haptic) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      onPress?.(e);
    },
    [haptic, onPress]
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      onPress={handlePress}
      disabled={inactive}
      style={({ pressed }) => [
        {
          backgroundColor: theme[colors.bg],
          minHeight: sizeStyle.minHeight,
          paddingHorizontal: sizeStyle.px,
          paddingVertical: spacing.sm,
          borderRadius: radius.lg,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.sm,
          opacity: disabled ? opacity.disabled : pressed ? opacity.pressed : 1,
        },
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <>
          {typeof icon === "string" ? (
            <Ionicons name={icon} size={sizeStyle.iconSize} color={textColor} />
          ) : icon ? (
            <View style={{ alignItems: "center", justifyContent: "center" }}>{icon}</View>
          ) : null}
          {typeof children === "string" ? (
            <Text style={{ color: textColor, fontWeight: "600", fontSize: sizeStyle.fontSize, textAlign: "center", flexShrink: 1 }}>
              {children}
            </Text>
          ) : (
            (children as React.ReactNode)
          )}
        </>
      )}
    </Pressable>
  );
}
