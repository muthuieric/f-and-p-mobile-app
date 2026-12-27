import React from "react";
import {
  ActivityIndicator,
  Text,
  TouchableOpacity,
  TouchableOpacityProps,
} from "react-native";

interface ButtonProps extends TouchableOpacityProps {
  title: string;
  loading?: boolean;
  variant?: "primary" | "secondary" | "outline" | "danger";
  size?: "small" | "medium" | "large";
}

export default function Button({
  title,
  loading = false,
  variant = "primary",
  size = "large",
  disabled,
  ...props
}: ButtonProps) {
  const getButtonStyles = () => {
    const baseStyles = "rounded-xl items-center justify-center";

    // Size styles
    const sizeStyles = {
      small: "px-4 py-2",
      medium: "px-6 py-3",
      large: "h-14 px-6",
    };

    // Variant styles
    const variantStyles = {
      primary: disabled || loading ? "bg-slate-500" : "bg-blue-700",
      secondary: "bg-white border-2 border-slate-400",
      outline:
        disabled || loading
          ? "bg-white border-2 border-gray-200"
          : "bg-white border-2 border-blue-700",
      danger: disabled || loading ? "bg-slate-500" : "bg-red-700",
    };

    return `${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]}`;
  };

  const getTextStyles = () => {
    const baseStyles = "font-bold";

    const sizeStyles = {
      small: "text-sm",
      medium: "text-base",
      large: "text-base",
    };

    const variantStyles = {
      primary: "text-white",
      secondary: "text-slate-900",
      outline: disabled || loading ? "text-slate-600" : "text-blue-700",
      danger: "text-white",
    };

    return `${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]}`;
  };

  return (
    <TouchableOpacity
      className={getButtonStyles()}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || loading), busy: loading }}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === "primary" || variant === "danger" ? "#ffffff" : "#1d4ed8"}
        />
      ) : (
        <Text className={getTextStyles()}>{title}</Text>
      )}
    </TouchableOpacity>
  );
}