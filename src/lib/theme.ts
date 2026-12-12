import { useEffect, useState } from "react";

export type Theme = "light" | "dark";
const KEY = "proof-theme";
const light = matchMedia("(prefers-color-scheme: light)");

// The owner's choice wins; with none saved, follow the phone's setting.
const current = (): Theme => (localStorage.getItem(KEY) as Theme | null) ?? (light.matches ? "light" : "dark");

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  const bar = theme === "light" ? "#F4F4F1" : "#17100C";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bar);
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(current);
  useEffect(() => {
    const follow = () => setTheme(current());
    light.addEventListener("change", follow);
    return () => light.removeEventListener("change", follow);
  }, []);
  useEffect(() => apply(theme), [theme]);
  const toggle = () => {
    const next = theme === "light" ? "dark" : "light";
    localStorage.setItem(KEY, next);
    setTheme(next);
  };
  return { theme, toggle };
}
