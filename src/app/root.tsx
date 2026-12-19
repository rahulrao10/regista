import { CSSProperties, useEffect } from "react";
import type { LoaderFunction, V2_MetaFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import {
  Links,
  LiveReload,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useFetcher,
  useLoaderData,
} from "@remix-run/react";
import cx from "classix";
import inter400 from "@fontsource/inter/400.css";
import inter500 from "@fontsource/inter/500.css";
import inter600 from "@fontsource/inter/600.css";
import inter700 from "@fontsource/inter/700.css";
import jetbrains400 from "@fontsource/jetbrains-mono/400.css";
import jetbrains500 from "@fontsource/jetbrains-mono/500.css";
import jetbrains600 from "@fontsource/jetbrains-mono/600.css";
import toastifyCss from "react-toastify/dist/ReactToastify.css";
import {
  Theme,
  Preference,
  ThemeProvider,
  useTheme,
} from "@app/store/theme.store";
import { getThemeSession } from "./session-storage/theme-storage.server";
import { Toast } from "./components/toast";
import { Error404 } from "./components/error-404";
import { Error500 } from "./components/error-500";
import styles from "./styles/app-compiled.css";

export const links = () => {
  return [
    { rel: "stylesheet", href: inter400 },
    { rel: "stylesheet", href: inter500 },
    { rel: "stylesheet", href: inter600 },
    { rel: "stylesheet", href: inter700 },
    { rel: "stylesheet", href: jetbrains400 },
    { rel: "stylesheet", href: jetbrains500 },
    { rel: "stylesheet", href: jetbrains600 },
    { rel: "stylesheet", href: styles },
    { rel: "stylesheet", href: toastifyCss },
    { rel: "icon", type: "image/svg+xml", href: "/images/regista.svg" },
  ];
};

export const meta: V2_MetaFunction = () => {
  return [
    { title: "Regista — Project Execution & Planning Workspace" },
    {
      name: "description",
      content:
        "AI-assisted project planning and assignment workspace with canonical issue tracking.",
    },
  ];
};

type LoaderData = {
  theme?: Theme;
  preference?: Preference;
};

export const loader: LoaderFunction = async ({ request }) => {
  const themeSession = await getThemeSession(request);
  const { theme, preference } = themeSession.getTheme();
  return json<LoaderData>({ theme, preference });
};

export default function AppWithProviders() {
  const { theme, preference } = useLoaderData<LoaderData>();
  return (
    <ThemeProvider specifiedTheme={theme} specifiedPreference={preference}>
      <App />
    </ThemeProvider>
  );
}

const App = (): JSX.Element => {
  const { theme: sessionTheme, preference: sessionPreference } =
    useLoaderData<LoaderData>();
  const { theme } = useTheme();
  const fetcher = useFetcher();

  useEffect(() => {
    if (sessionTheme && sessionPreference === Preference.SELECTED) return;
    const systemTheme = window.matchMedia("(prefers-color-scheme: dark)")
      .matches
      ? Theme.DARK
      : Theme.LIGHT;
    fetcher.submit(
      { theme: systemTheme, preference: Preference.SYSTEM },
      { action: "/action/set-theme", method: "post" }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <html lang="en" className={cx("h-full", theme || Theme.LIGHT)}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body className="h-full bg-canvas font-sans text-body text-ink antialiased">
        <Outlet />
        <ScrollRestoration />
        <Scripts />
        <LiveReload />
        <Toast theme={theme || Theme.LIGHT} />
      </body>
    </html>
  );
};

const errorComponentStyle: CSSProperties = {
  maxWidth: "520px",
  width: "85%",
  margin: "4rem auto",
  textAlign: "center",
  color: "#202C2B",
  fontFamily: "Inter, system-ui, sans-serif",
};

export function ErrorBoundary({ error }: { error: Error }) {
  console.error(error);
  return (
    <html lang="en">
      <head>
        <title>Regista — Unexpected Error</title>
      </head>
      <body style={{ backgroundColor: "#F7F7F3" }}>
        <div style={errorComponentStyle}>
          <Error500
            message="An unexpected error occurred in Regista. Return to your workspace and retry."
            href="/"
          />
        </div>
      </body>
    </html>
  );
}

export function CatchBoundary() {
  return (
    <html lang="en">
      <head>
        <title>Regista — Page Not Found</title>
        <Meta />
        <Links />
      </head>
      <body className="bg-canvas text-ink">
        <div style={errorComponentStyle}>
          <Error404
            message="The workspace or page you requested could not be found."
            href="/"
          />
        </div>
      </body>
    </html>
  );
}
