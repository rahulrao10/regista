import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";
import { useFetcher } from "@remix-run/react";

export enum Theme {
  LIGHT = "light",
  DARK = "dark",
}
export const themes: Array<Theme> = Object.values(Theme);

export enum Preference {
  SELECTED = "selected",
  SYSTEM = "system",
}
const preferences: Array<Preference> = Object.values(Preference);

export const DEFAULT_THEME: Theme = Theme.LIGHT;
const DEFAULT_PREFERENCE: Preference = Preference.SYSTEM;

type ThemeContextType = {
  theme: Theme | null;
  preference: Preference | null;
  setTheme: (theme: Theme, preference?: Preference) => void;
};

const ThemeContext = createContext<ThemeContextType | null>(null);

const prefersLightMQ = "(prefers-color-scheme: light)";
export const getSystemTheme = (): Theme =>
  window.matchMedia(prefersLightMQ).matches ? Theme.LIGHT : Theme.DARK;

export const ThemeProvider = ({
  children,
  specifiedTheme,
  specifiedPreference,
}: ThemeProviderProps) => {
  const [theme, setThemeState] = useState<Theme | null>(() => {
    if (specifiedTheme) {
      if (themes.includes(specifiedTheme)) return specifiedTheme;
      return DEFAULT_THEME;
    }
    if (typeof window !== "object") return DEFAULT_THEME;
    return getSystemTheme();
  });

  const [preference, setPreference] = useState<Preference | null>(() => {
    if (isValidPreference(specifiedPreference)) return specifiedPreference;
    return DEFAULT_PREFERENCE;
  });

  const persistTheme = useFetcher();
  const persistThemeRef = useRef(persistTheme);
  useEffect(() => {
    persistThemeRef.current = persistTheme;
  }, [persistTheme]);

  useEffect(() => {
    const mediaQuery = window.matchMedia(prefersLightMQ);
    const handleChange = () => {
      if (preference !== Preference.SYSTEM) return;
      setThemeState(mediaQuery.matches ? Theme.LIGHT : Theme.DARK);
    };
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [preference]);

  const setTheme = useCallback(
    (newTheme: Theme, newPreference: Preference = Preference.SELECTED) => {
      persistThemeRef.current.submit(
        { theme: newTheme, preference: newPreference },
        { action: "/action/set-theme", method: "post" }
      );
      setThemeState(newTheme);
      setPreference(newPreference);
    },
    []
  );

  return (
    <ThemeContext.Provider value={{ theme, preference, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

interface ThemeProviderProps {
  children: JSX.Element;
  specifiedTheme: Theme | undefined;
  specifiedPreference: Preference | undefined;
}

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (ctx === null) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
};

export const isValidTheme = (theme: unknown): theme is Theme =>
  themes.includes(theme as Theme);

export const isValidPreference = (preference: unknown): preference is Preference =>
  preferences.includes(preference as Preference);
