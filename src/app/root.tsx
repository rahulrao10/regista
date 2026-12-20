import { useEffect } from "react";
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
import spaceGrotesk400 from "@fontsource/space-grotesk/400.css";
import spaceGrotesk500 from "@fontsource/space-grotesk/500.css";
import spaceGrotesk600 from "@fontsource/space-grotesk/600.css";
import spaceGrotesk700 from "@fontsource/space-grotesk/700.css";
import jetbrains400 from "@fontsource/jetbrains-mono/400.css";
import jetbrains500 from "@fontsource/jetbrains-mono/500.css";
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
    { rel: "stylesheet", href: spaceGrotesk400 },
    { rel: "stylesheet", href: spaceGrotesk500 },
    { rel: "stylesheet", href: spaceGrotesk600 },
    { rel: "stylesheet", href: spaceGrotesk700 },
    { rel: "stylesheet", href: jetbrains400 },
    { rel: "stylesheet", href: jetbrains500 },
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

export function ErrorBoundary({ error }: { error: Error }) {
  console.error(error);
  return (
    <html lang="en" className="h-full light">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>Regista — Unexpected Error</title>
        <Meta />
        <Links />
      </head>
      <body className="flex min-h-full items-center justify-center bg-canvas p-6 font-sans text-body text-ink antialiased">
        <div className="w-full max-w-lg">
          <Error500
            message="An unexpected error occurred in Regista. Return to your workspace and retry."
            href="/"
          />
        </div>
        <Scripts />
      </body>
    </html>
  );
}

export function CatchBoundary() {
  return (
    <html lang="en" className="h-full light">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>Regista — Page Not Found</title>
        <Meta />
        <Links />
      </head>
      <body className="flex min-h-full items-center justify-center bg-canvas p-6 font-sans text-body text-ink antialiased">
        <div className="w-full max-w-lg">
          <Error404
            message="The workspace or page you requested could not be found."
            href="/"
          />
        </div>
        <Scripts />
      </body>
    </html>
  );
}
